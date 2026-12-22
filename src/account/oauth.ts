// Signing in through the notedude server's OAuth: discovery, dynamic client registration, PKCE (S256),
// code exchange and refresh (spec §3.5). Expo Go can't run Google's own sign-in, so the server's
// sign-in page does the Google part.

export type FetchFn = (
  url: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string },
) => Promise<Response>;

export interface Endpoints {
  readonly authorization: string;
  readonly token: string;
  readonly registration: string;
  /** RFC 7009 revocation, used on sign-out when the server offers it. */
  readonly revocation?: string;
}

export interface Tokens {
  readonly accessToken: string;
  readonly refreshToken: string;
  /** When the access token expires, in ms since the epoch. */
  readonly expiresAt: number;
}

/** A sign-in that didn't finish, with a message for the person. */
export class SignInError extends Error {
  /** The HTTP status of a refused request; absent when the problem was on the phone. */
  readonly status: number | undefined;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "SignInError";
    this.status = status;
  }
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  let body: Record<string, unknown> = {};
  try {
    body = (await response.json()) as Record<string, unknown>;
  } catch {
    // Not JSON: fall through with an empty body.
  }
  if (!response.ok) {
    const why = typeof body.error_description === "string" ? body.error_description : `The server said ${response.status}.`;
    throw new SignInError(why, response.status);
  }
  return body;
}

const text = (value: unknown, name: string): string => {
  if (typeof value !== "string" || value === "") throw new SignInError(`The server's answer has no ${name}.`);
  return value;
};

export async function discover(server: string, fetchFn: FetchFn): Promise<Endpoints> {
  const body = await readJson(await fetchFn(`${server}/.well-known/oauth-authorization-server`));
  const endpoints: Endpoints = {
    authorization: text(body.authorization_endpoint, "sign-in address"),
    token: text(body.token_endpoint, "token address"),
    registration: text(body.registration_endpoint, "registration address"),
  };
  return typeof body.revocation_endpoint === "string" && body.revocation_endpoint !== ""
    ? { ...endpoints, revocation: body.revocation_endpoint }
    : endpoints;
}

/** Registers the app as a public client for `redirectUri` and returns its client id. */
export async function registerClient(endpoints: Endpoints, redirectUri: string, fetchFn: FetchFn): Promise<string> {
  const body = await readJson(
    await fetchFn(endpoints.registration, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_name: "notedude for iPhone and Android",
        redirect_uris: [redirectUri],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      }),
    }),
  );
  return text(body.client_id, "client id");
}

export function authorizeUrl(input: {
  endpoint: string;
  clientId: string;
  redirectUri: string;
  challenge: string;
  state: string;
}): string {
  const url = new URL(input.endpoint);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("code_challenge", input.challenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("state", input.state);
  return url.toString();
}

/** The code from the address the sign-in page sent the person back to. */
export function readCallback(returned: string, state: string): string {
  const query = returned.includes("?") ? returned.slice(returned.indexOf("?") + 1).split("#")[0] : "";
  const params = new URLSearchParams(query);
  if (params.get("state") !== state) throw new SignInError("The sign-in answer didn't match. Please try again.");
  const error = params.get("error");
  if (error === "access_denied") throw new SignInError("You cancelled the sign-in.");
  if (error) throw new SignInError(params.get("error_description") ?? "The sign-in didn't finish.");
  const code = params.get("code");
  if (!code) throw new SignInError("The sign-in answer had no code.");
  return code;
}

async function tokenRequest(endpoint: string, form: Record<string, string>, fetchFn: FetchFn, now: number): Promise<Tokens> {
  const body = await readJson(
    await fetchFn(endpoint, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(form).toString(),
    }),
  );
  const expiresIn = typeof body.expires_in === "number" ? body.expires_in : 3600;
  return {
    accessToken: text(body.access_token, "access token"),
    refreshToken: text(body.refresh_token, "refresh token"),
    expiresAt: now + expiresIn * 1000,
  };
}

export function exchangeCode(
  tokenEndpoint: string,
  input: { clientId: string; code: string; redirectUri: string; verifier: string },
  fetchFn: FetchFn,
  now: number,
): Promise<Tokens> {
  return tokenRequest(
    tokenEndpoint,
    {
      grant_type: "authorization_code",
      client_id: input.clientId,
      code: input.code,
      redirect_uri: input.redirectUri,
      code_verifier: input.verifier,
    },
    fetchFn,
    now,
  );
}

export function refreshTokens(
  tokenEndpoint: string,
  input: { clientId: string; refreshToken: string },
  fetchFn: FetchFn,
  now: number,
): Promise<Tokens> {
  return tokenRequest(
    tokenEndpoint,
    { grant_type: "refresh_token", client_id: input.clientId, refresh_token: input.refreshToken },
    fetchFn,
    now,
  );
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** base64url without padding (RFC 4648 §5), for PKCE verifiers and challenges. */
export function base64url(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]!;
    if (i + 1 < bytes.length) out += B64[(n >> 6) & 63]!;
    if (i + 2 < bytes.length) out += B64[n & 63]!;
  }
  return out;
}

/** Asks the server to end the sign-in (RFC 7009). Best effort: sign-out goes on whatever it answers. */
export async function revokeToken(endpoint: string, input: { clientId: string; token: string }, fetchFn: FetchFn): Promise<void> {
  try {
    await fetchFn(endpoint, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: input.token, client_id: input.clientId }).toString(),
    });
  } catch {
    // Offline: the phone forgets the sign-in anyway; the token runs out on its own.
  }
}
