// Where the notedude sign-in page sends the person back (spec §3.5, §6.1). Pure, so it is tested
// without the phone; platform.ts tells it where the app is running.

/** The phone app's own return address (RFC 8252 private-use scheme, one slash: the server requires it). */
export const APP_REDIRECT = "app.notedude.mobile:/oauth";

/**
 * Expo Go running a published update. Expo's own link for the app changes with every update and has a
 * form the server refuses, so the app uses this fixed address instead. The iPhone sign-in sheet hands
 * any `exp:` address straight back to the app that opened it, so this address never opens anything.
 */
export const EXPO_GO_PUBLISHED_REDIRECT = "exp://u.expo.dev/--/oauth";

export type RunsIn =
  | { kind: "web"; origin: string }
  /** devServerLink: the development server's link to /oauth, or null for a published update. */
  | { kind: "expoGo"; devServerLink: string | null }
  | { kind: "build" };

export function returnAddress(where: RunsIn): string {
  switch (where.kind) {
    case "web":
      return `${where.origin}/oauth`;
    case "expoGo":
      return where.devServerLink ?? EXPO_GO_PUBLISHED_REDIRECT;
    case "build":
      return APP_REDIRECT;
  }
}
