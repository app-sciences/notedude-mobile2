// Where the sign-in page sends the person back (spec §3.5, §6.1).
import {
  APP_REDIRECT,
  EXPO_GO_PUBLISHED_REDIRECT,
  returnAddress,
} from "@/account/returnAddress";

// The notedude server's rule for Expo Go addresses (notedude_mcp src/oauth/redirect-uri.ts):
// scheme exp:, a host, a path that starts with /--/, no fragment, no credentials.
function serverAcceptsExpoGo(value: string): boolean {
  const url = new URL(value);
  return (
    url.protocol === "exp:" &&
    url.host !== "" &&
    url.pathname.startsWith("/--/") &&
    url.hash === "" &&
    url.username === "" &&
    url.password === ""
  );
}

describe("returnAddress", () => {
  it("uses the page's own origin in the web preview", () => {
    expect(returnAddress({ kind: "web", origin: "http://localhost:8081" })).toBe(
      "http://localhost:8081/oauth",
    );
  });

  it("uses the development server's link in Expo Go run from a computer", () => {
    expect(
      returnAddress({ kind: "expoGo", devServerLink: "exp://192.168.1.20:8081/--/oauth" }),
    ).toBe("exp://192.168.1.20:8081/--/oauth");
  });

  it("uses the fixed address in Expo Go for a published update", () => {
    expect(returnAddress({ kind: "expoGo", devServerLink: null })).toBe(EXPO_GO_PUBLISHED_REDIRECT);
  });

  it("uses the app's own scheme in a build", () => {
    expect(returnAddress({ kind: "build" })).toBe(APP_REDIRECT);
  });

  it("gives a published update an address the server accepts", () => {
    expect(EXPO_GO_PUBLISHED_REDIRECT).toBe("exp://u.expo.dev/--/oauth");
    expect(serverAcceptsExpoGo(EXPO_GO_PUBLISHED_REDIRECT)).toBe(true);
  });

  it("never uses Expo's per-update link, which the server refuses", () => {
    // What Expo Go's createURL gives for a published update (expo/expo#24114): the path does not
    // start with /--/, so the server would refuse the sign-in.
    expect(serverAcceptsExpoGo("exp://u.expo.dev/0b1c/group/9f2e/--/oauth")).toBe(false);
    expect(returnAddress({ kind: "expoGo", devServerLink: null })).not.toContain("group");
  });
});
