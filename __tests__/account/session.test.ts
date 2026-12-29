import { SignedOutError } from "@/account/mcpClient";
import { SignInError, base64url } from "@/account/oauth";
import {
  CLIENT_KEY, SESSION_KEY, SessionTokens, SignInCancelled, loadSession, signIn, signOut, type Session,
} from "@/account/session";

import { DISCOVERY, SERVER, fakeFetch, memoryStore, type Call } from "../../jest/fakeServer";

const REDIRECT = "exp://192.168.1.5:8081/--/oauth";
const sha256 = async (s: string) => new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
let byte = 0;
const randomBytes = (n: number) => Uint8Array.from({ length: n }, () => byte++ % 256);

function server(extra: (c: Call) => { status?: number; json: unknown } | undefined = () => undefined) {
  return fakeFetch((c) => {
    if (c.url.endsWith("/.well-known/oauth-authorization-server")) return { json: DISCOVERY };
    if (c.url === DISCOVERY.registration_endpoint) return { status: 201, json: { client_id: "client-1" } };
    const custom = extra(c);
    if (custom) return custom;
    if (c.url === DISCOVERY.token_endpoint) {
      return { json: { access_token: "at-1", refresh_token: "rt-1", expires_in: 3600, token_type: "Bearer" } };
    }
    if (c.url === DISCOVERY.revocation_endpoint) return { json: {} };
    return undefined;
  });
}

/** A sign-in sheet that comes back with the code and whatever state the app sent. */
const approve = jest.fn(async (url: string, redirect: string) => {
  const state = new URL(url).searchParams.get("state");
  return { type: "success" as const, url: `${redirect}?code=code-1&state=${state}` };
});

const deps = (fetchFn: ReturnType<typeof server>["fetchFn"], store = memoryStore(), open = approve) => ({
  server: SERVER, redirectUri: REDIRECT, fetchFn, open, store, randomBytes, sha256, now: () => 1_000_000,
});

beforeEach(() => approve.mockClear());

describe("signing in (spec §3.5)", () => {
  it("opens the server's sign-in page with PKCE and keeps the sign-in in the secret store", async () => {
    const { fetchFn, calls } = server();
    const store = memoryStore();
    const session = await signIn(deps(fetchFn, store));

    const opened = new URL(approve.mock.calls[0]![0]);
    expect(approve.mock.calls[0]![1]).toBe(REDIRECT);
    expect(opened.origin + opened.pathname).toBe(DISCOVERY.authorization_endpoint);
    expect(opened.searchParams.get("client_id")).toBe("client-1");
    expect(opened.searchParams.get("redirect_uri")).toBe(REDIRECT);

    const exchange = new URLSearchParams(calls.find((c) => c.url === DISCOVERY.token_endpoint)!.body);
    const verifier = exchange.get("code_verifier")!;
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(opened.searchParams.get("code_challenge")).toBe(base64url(await sha256(verifier)));
    expect(exchange.get("code")).toBe("code-1");

    expect(session.tokens).toEqual({ accessToken: "at-1", refreshToken: "rt-1", expiresAt: 1_000_000 + 3_600_000 });
    expect(JSON.parse(store.data.get(SESSION_KEY)!)).toEqual(session);
  });

  it("registers the app once per server and return address", async () => {
    const { fetchFn, calls } = server();
    const store = memoryStore();
    await signIn(deps(fetchFn, store));
    await signIn(deps(fetchFn, store));
    expect(calls.filter((c) => c.url === DISCOVERY.registration_endpoint)).toHaveLength(1);
    expect(JSON.parse(store.data.get(CLIENT_KEY)!).clientId).toBe("client-1");
  });

  it("saves nothing when the person closes the sheet", async () => {
    const { fetchFn } = server();
    const store = memoryStore();
    const cancel = jest.fn(async () => ({ type: "cancel" as const }));
    await expect(signIn(deps(fetchFn, store, cancel as never))).rejects.toBeInstanceOf(SignInCancelled);
    expect(store.data.has(SESSION_KEY)).toBe(false);
  });

  it("refuses an answer with another state", async () => {
    const { fetchFn } = server();
    const store = memoryStore();
    const forged = jest.fn(async (_url: string, redirect: string) => ({ type: "success" as const, url: `${redirect}?code=x&state=forged` }));
    await expect(signIn(deps(fetchFn, store, forged))).rejects.toBeInstanceOf(SignInError);
    expect(store.data.has(SESSION_KEY)).toBe(false);
  });

  it("forgets a client the server no longer knows, so the next try registers again", async () => {
    const { fetchFn } = server((c) =>
      c.url === DISCOVERY.token_endpoint ? { status: 401, json: { error: "invalid_client", error_description: "Unknown client." } } : undefined,
    );
    const store = memoryStore();
    await expect(signIn(deps(fetchFn, store))).rejects.toBeInstanceOf(SignInError);
    expect(store.data.has(CLIENT_KEY)).toBe(false);
  });
});

const saved: Session = {
  server: SERVER,
  clientId: "client-1",
  redirectUri: REDIRECT,
  tokenEndpoint: DISCOVERY.token_endpoint,
  revocationEndpoint: DISCOVERY.revocation_endpoint,
  tokens: { accessToken: "at-old", refreshToken: "rt-old", expiresAt: 2_000_000 },
};

describe("keeping the sign-in", () => {
  it("reads the saved sign-in, and ignores a damaged one", async () => {
    expect(await loadSession(memoryStore({ [SESSION_KEY]: JSON.stringify(saved) }))).toEqual(saved);
    expect(await loadSession(memoryStore({ [SESSION_KEY]: "{not json" }))).toBeNull();
    expect(await loadSession(memoryStore({ [SESSION_KEY]: JSON.stringify({ server: SERVER }) }))).toBeNull();
    expect(await loadSession(memoryStore())).toBeNull();
  });

  it("uses the access token until a minute before it runs out, then renews and saves it", async () => {
    const { fetchFn, calls } = server((c) =>
      c.url === DISCOVERY.token_endpoint ? { json: { access_token: "at-new", refresh_token: "rt-new", expires_in: 3600 } } : undefined,
    );
    const store = memoryStore();
    let now = 1_000_000;
    const tokens = new SessionTokens(saved, { fetchFn, store, now: () => now });
    expect(await tokens.access()).toBe("at-old");
    now = 2_000_000 - 30_000;
    expect(await tokens.access()).toBe("at-new");
    expect(new URLSearchParams(calls[0]!.body).get("refresh_token")).toBe("rt-old");
    expect(JSON.parse(store.data.get(SESSION_KEY)!).tokens.refreshToken).toBe("rt-new");
  });

  it("asks for one renewal when several requests need it at once", async () => {
    const { fetchFn, calls } = server((c) =>
      c.url === DISCOVERY.token_endpoint ? { json: { access_token: "at-new", refresh_token: "rt-new", expires_in: 3600 } } : undefined,
    );
    const tokens = new SessionTokens(saved, { fetchFn, store: memoryStore(), now: () => 1_000_000 });
    await Promise.all([tokens.refresh(), tokens.refresh(), tokens.refresh()]);
    expect(calls).toHaveLength(1);
  });

  it("says the sign-in has ended when the server refuses the renewal", async () => {
    const { fetchFn } = server((c) =>
      c.url === DISCOVERY.token_endpoint ? { status: 400, json: { error: "invalid_grant" } } : undefined,
    );
    const tokens = new SessionTokens(saved, { fetchFn, store: memoryStore(), now: () => 1_000_000 });
    await expect(tokens.refresh()).rejects.toBeInstanceOf(SignedOutError);
  });

  it("tries a renewal whose answer got lost again with the token it still has", async () => {
    let lost = true;
    const { fetchFn, calls } = server((c) => {
      if (c.url !== DISCOVERY.token_endpoint) return undefined;
      if (lost) {
        lost = false;
        return { status: 502, json: {} };
      }
      return { json: { access_token: "at-new", refresh_token: "rt-new", expires_in: 14_400 } };
    });
    const store = memoryStore();
    const tokens = new SessionTokens(saved, { fetchFn, store, now: () => 1_000_000 });
    await expect(tokens.refresh()).rejects.not.toBeInstanceOf(SignedOutError);
    expect(await tokens.refresh()).toBe("at-new");
    expect(calls.map((c) => new URLSearchParams(c.body).get("refresh_token"))).toEqual(["rt-old", "rt-old"]);
    // The server's own lifetime (4 hours here) decides when to renew next.
    expect(JSON.parse(store.data.get(SESSION_KEY)!).tokens.expiresAt).toBe(1_000_000 + 14_400_000);
  });

  it("doesn't end the sign-in when the server is only busy", async () => {
    const { fetchFn } = server((c) => (c.url === DISCOVERY.token_endpoint ? { status: 503, json: {} } : undefined));
    const tokens = new SessionTokens(saved, { fetchFn, store: memoryStore(), now: () => 1_000_000 });
    const error = await tokens.refresh().catch((e: unknown) => e);
    expect(error).not.toBeInstanceOf(SignedOutError);
    expect(error).toBeInstanceOf(Error);
  });
});

describe("signing out (spec §3.5)", () => {
  it("ends the sign-in on the server and forgets it on the phone", async () => {
    const { fetchFn, calls } = server();
    const store = memoryStore({ [SESSION_KEY]: JSON.stringify(saved) });
    await signOut(saved, { fetchFn, store });
    const revoke = calls.find((c) => c.url === DISCOVERY.revocation_endpoint)!;
    expect(new URLSearchParams(revoke.body).get("token")).toBe("rt-old");
    expect(store.data.has(SESSION_KEY)).toBe(false);
  });

  it("forgets the sign-in even offline", async () => {
    const store = memoryStore({ [SESSION_KEY]: JSON.stringify(saved) });
    const offline = jest.fn(async () => {
      throw new TypeError("Network request failed");
    });
    await signOut(saved, { fetchFn: offline, store });
    expect(store.data.has(SESSION_KEY)).toBe(false);
  });
});
