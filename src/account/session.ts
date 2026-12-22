// The sign-in itself (spec §3.5, §7): opening the server's sign-in page, keeping the tokens in the
// phone's secret store (Keychain on iPhone), renewing them, and forgetting them on sign-out.
// Everything the platform provides (browser sheet, secret store, random bytes, SHA-256) is passed in,
// so tests run against a fake server.
import { SignedOutError, type TokenSource } from "./mcpClient";
import {
  SignInError,
  authorizeUrl,
  base64url,
  discover,
  exchangeCode,
  readCallback,
  refreshTokens,
  registerClient,
  revokeToken,
  type Endpoints,
  type FetchFn,
  type Tokens,
} from "./oauth";

export const SESSION_KEY = "notedude.session.v1";
export const CLIENT_KEY = "notedude.client.v1";

export interface SecretStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export type SheetResult = { type: "success"; url: string } | { type: "cancel" | "dismiss" | "locked" | "opened" };
/** Opens the sign-in page in the system's sign-in sheet and resolves when it comes back. */
export type OpenSheet = (url: string, redirectUri: string) => Promise<SheetResult>;

export interface Session {
  readonly server: string;
  readonly clientId: string;
  readonly redirectUri: string;
  readonly tokenEndpoint: string;
  readonly revocationEndpoint?: string;
  readonly tokens: Tokens;
}

/** The person closed the sign-in sheet: not an error to show. */
export class SignInCancelled extends Error {
  constructor() {
    super("Sign-in cancelled.");
    this.name = "SignInCancelled";
  }
}

interface SavedClient {
  readonly server: string;
  readonly redirectUri: string;
  readonly clientId: string;
  readonly endpoints: Endpoints;
}

export interface SignInDeps {
  readonly server: string;
  readonly redirectUri: string;
  readonly fetchFn: FetchFn;
  readonly open: OpenSheet;
  readonly store: SecretStore;
  readonly randomBytes: (count: number) => Uint8Array;
  readonly sha256: (text: string) => Promise<Uint8Array>;
  readonly now: () => number;
}

function parse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function clientFor(d: SignInDeps): Promise<SavedClient> {
  const saved = parse<SavedClient>(await d.store.get(CLIENT_KEY));
  if (saved && saved.server === d.server && saved.redirectUri === d.redirectUri && saved.clientId) return saved;
  const endpoints = await discover(d.server, d.fetchFn);
  const clientId = await registerClient(endpoints, d.redirectUri, d.fetchFn);
  const client: SavedClient = { server: d.server, redirectUri: d.redirectUri, clientId, endpoints };
  await d.store.set(CLIENT_KEY, JSON.stringify(client));
  return client;
}

/** Signs in through the server's page and saves the sign-in. Throws SignInCancelled or SignInError. */
export async function signIn(d: SignInDeps): Promise<Session> {
  const client = await clientFor(d);
  const verifier = base64url(d.randomBytes(32));
  const challenge = base64url(await d.sha256(verifier));
  const state = base64url(d.randomBytes(16));
  const url = authorizeUrl({
    endpoint: client.endpoints.authorization,
    clientId: client.clientId,
    redirectUri: d.redirectUri,
    challenge,
    state,
  });
  const result = await d.open(url, d.redirectUri);
  if (result.type !== "success") throw new SignInCancelled();
  const code = readCallback(result.url, state);
  let tokens: Tokens;
  try {
    tokens = await exchangeCode(
      client.endpoints.token,
      { clientId: client.clientId, code, redirectUri: d.redirectUri, verifier },
      d.fetchFn,
      d.now(),
    );
  } catch (error) {
    // The server no longer knows this app's registration: register again next time.
    if (error instanceof SignInError && error.status === 401) await d.store.remove(CLIENT_KEY);
    throw error;
  }
  const session: Session = {
    server: d.server,
    clientId: client.clientId,
    redirectUri: d.redirectUri,
    tokenEndpoint: client.endpoints.token,
    ...(client.endpoints.revocation ? { revocationEndpoint: client.endpoints.revocation } : {}),
    tokens,
  };
  await d.store.set(SESSION_KEY, JSON.stringify(session));
  return session;
}

/** The saved sign-in, or null when there is none or it can't be read. */
export async function loadSession(store: SecretStore): Promise<Session | null> {
  const s = parse<Session>(await store.get(SESSION_KEY));
  if (!s || typeof s.server !== "string" || typeof s.clientId !== "string" || typeof s.tokenEndpoint !== "string") return null;
  const t = s.tokens;
  if (!t || typeof t.accessToken !== "string" || typeof t.refreshToken !== "string" || typeof t.expiresAt !== "number") return null;
  return s;
}

/** Renew a minute early, so a request doesn't start with a token about to run out. */
const EARLY_MS = 60_000;

/** Hands the server client a valid access token, renewing it when needed (one renewal at a time). */
export class SessionTokens implements TokenSource {
  #session: Session;
  readonly #deps: { fetchFn: FetchFn; store: SecretStore; now: () => number };
  #renewing: Promise<string> | null = null;

  constructor(session: Session, deps: { fetchFn: FetchFn; store: SecretStore; now: () => number }) {
    this.#session = session;
    this.#deps = deps;
  }

  get session(): Session {
    return this.#session;
  }

  async access(): Promise<string> {
    if (this.#session.tokens.expiresAt - EARLY_MS > this.#deps.now()) return this.#session.tokens.accessToken;
    return this.refresh();
  }

  refresh(): Promise<string> {
    this.#renewing ??= this.#renew().finally(() => {
      this.#renewing = null;
    });
    return this.#renewing;
  }

  async #renew(): Promise<string> {
    const s = this.#session;
    let tokens: Tokens;
    try {
      tokens = await refreshTokens(s.tokenEndpoint, { clientId: s.clientId, refreshToken: s.tokens.refreshToken }, this.#deps.fetchFn, this.#deps.now());
    } catch (error) {
      // 400 invalid_grant / 401 invalid_client: the sign-in is over. Anything else may pass.
      if (error instanceof SignInError && (error.status === 400 || error.status === 401)) throw new SignedOutError();
      throw error;
    }
    this.#session = { ...s, tokens };
    await this.#deps.store.set(SESSION_KEY, JSON.stringify(this.#session));
    return tokens.accessToken;
  }
}

/** Ends the sign-in on the server (best effort) and forgets it on the phone. */
export async function signOut(session: Session, deps: { fetchFn: FetchFn; store: SecretStore }): Promise<void> {
  if (session.revocationEndpoint) {
    await revokeToken(session.revocationEndpoint, { clientId: session.clientId, token: session.tokens.refreshToken }, deps.fetchFn);
  }
  await deps.store.remove(SESSION_KEY);
}
