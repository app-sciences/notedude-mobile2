import {
  SignInError, authorizeUrl, base64url, discover, exchangeCode, readCallback, refreshTokens, registerClient,
} from "@/account/oauth";

import { DISCOVERY, SERVER, fakeFetch } from "../../jest/fakeServer";

const REDIRECT = "exp://192.168.1.5:8081/--/oauth";

describe("signing in through the notedude server (spec §3.5)", () => {
  it("finds the server's sign-in addresses", async () => {
    const { fetchFn, calls } = fakeFetch((c) =>
      c.url === `${SERVER}/.well-known/oauth-authorization-server` ? { json: DISCOVERY } : undefined,
    );
    expect(await discover(SERVER, fetchFn)).toEqual({
      authorization: `${SERVER}/oauth/authorize`,
      token: `${SERVER}/oauth/token`,
      registration: `${SERVER}/oauth/register`,
      revocation: `${SERVER}/oauth/revoke`,
    });
    expect(calls).toHaveLength(1);
  });

  it("registers the app with its return address, as a public client", async () => {
    const { fetchFn, calls } = fakeFetch((c) =>
      c.url === DISCOVERY.registration_endpoint ? { status: 201, json: { client_id: "client-1" } } : undefined,
    );
    const id = await registerClient({ registration: DISCOVERY.registration_endpoint } as never, REDIRECT, fetchFn);
    expect(id).toBe("client-1");
    expect(calls[0]!.method).toBe("POST");
    expect(JSON.parse(calls[0]!.body)).toEqual({
      client_name: "notedude for iPhone and Android",
      redirect_uris: [REDIRECT],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    });
  });

  it("builds the sign-in address with PKCE S256 and a state", () => {
    const url = new URL(
      authorizeUrl({
        endpoint: DISCOVERY.authorization_endpoint,
        clientId: "client-1",
        redirectUri: REDIRECT,
        challenge: "chal",
        state: "st",
      }),
    );
    expect(url.origin + url.pathname).toBe(DISCOVERY.authorization_endpoint);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: "code",
      client_id: "client-1",
      redirect_uri: REDIRECT,
      code_challenge: "chal",
      code_challenge_method: "S256",
      state: "st",
    });
  });

  it("reads the code from the return address, checking the state", () => {
    expect(readCallback(`${REDIRECT}?code=abc&state=st`, "st")).toBe("abc");
    expect(() => readCallback(`${REDIRECT}?code=abc&state=other`, "st")).toThrow(SignInError);
    expect(() => readCallback(`${REDIRECT}?error=access_denied&state=st`, "st")).toThrow("You cancelled the sign-in.");
    expect(() => readCallback(`${REDIRECT}?state=st`, "st")).toThrow(SignInError);
  });

  it("exchanges the code with the verifier, form-encoded, and keeps when the token expires", async () => {
    const { fetchFn, calls } = fakeFetch((c) =>
      c.url === DISCOVERY.token_endpoint
        ? { json: { access_token: "at", refresh_token: "rt", token_type: "Bearer", expires_in: 3600 } }
        : undefined,
    );
    const tokens = await exchangeCode(
      DISCOVERY.token_endpoint,
      { clientId: "client-1", code: "abc", redirectUri: REDIRECT, verifier: "ver" },
      fetchFn,
      1_000,
    );
    expect(tokens).toEqual({ accessToken: "at", refreshToken: "rt", expiresAt: 1_000 + 3_600_000 });
    expect(calls[0]!.headers["content-type"]).toBe("application/x-www-form-urlencoded");
    expect(Object.fromEntries(new URLSearchParams(calls[0]!.body))).toEqual({
      grant_type: "authorization_code",
      client_id: "client-1",
      code: "abc",
      redirect_uri: REDIRECT,
      code_verifier: "ver",
    });
  });

  it("refreshes with the refresh token", async () => {
    const { fetchFn, calls } = fakeFetch(() => ({
      json: { access_token: "at2", refresh_token: "rt2", token_type: "Bearer", expires_in: 60 },
    }));
    expect(await refreshTokens(DISCOVERY.token_endpoint, { clientId: "client-1", refreshToken: "rt" }, fetchFn, 0)).toEqual({
      accessToken: "at2",
      refreshToken: "rt2",
      expiresAt: 60_000,
    });
    expect(Object.fromEntries(new URLSearchParams(calls[0]!.body))).toEqual({
      grant_type: "refresh_token",
      client_id: "client-1",
      refresh_token: "rt",
    });
  });

  it("says why when the server refuses", async () => {
    const { fetchFn } = fakeFetch(() => ({ status: 400, json: { error: "invalid_grant", error_description: "Code expired." } }));
    await expect(
      exchangeCode(DISCOVERY.token_endpoint, { clientId: "c", code: "x", redirectUri: REDIRECT, verifier: "v" }, fetchFn, 0),
    ).rejects.toThrow("Code expired.");
  });

  it("encodes bytes as base64url without padding", () => {
    expect(base64url(new Uint8Array([251, 255, 191]))).toBe("-_-_");
    expect(base64url(new Uint8Array([1]))).toBe("AQ");
  });
});
