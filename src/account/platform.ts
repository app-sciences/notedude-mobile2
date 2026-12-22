// What the phone provides for signing in: the system's sign-in sheet, the Keychain, random bytes and
// SHA-256, and the address the sign-in page sends the person back to. Tests pass fakes instead.
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Crypto from "expo-crypto";
import { Directory, Paths } from "expo-file-system";
import * as Linking from "expo-linking";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";

import type { AccountDeps } from "@/store/account";

import type { FetchFn } from "./oauth";
import type { OpenSheet, SecretStore } from "./session";

/** The phone app's own return address (RFC 8252 private-use scheme, one slash: the server requires it). */
export const APP_REDIRECT = "app.notedude.mobile:/oauth";

/** The notedude server: EXPO_PUBLIC_NOTEDUDE_SERVER (for the test server), else app.json's extra. */
export function serverAddress(): string {
  const fromEnv = process.env.EXPO_PUBLIC_NOTEDUDE_SERVER;
  const extra = Constants.expoConfig?.extra as { notedudeServer?: unknown } | undefined;
  const fromConfig = typeof extra?.notedudeServer === "string" ? extra.notedudeServer : "";
  return (fromEnv || fromConfig).replace(/\/+$/, "");
}

/** Where the sign-in page sends the person back: Expo Go's own link while testing, else the app's scheme. */
export function redirectAddress(): string {
  if (Platform.OS === "web") return `${window.location.origin}/oauth`;
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return Linking.createURL("oauth");
  return APP_REDIRECT;
}

/** The Keychain (iPhone) or Keystore (Android). The web preview, used only for screenshots, keeps it in the page. */
export const secretStore: SecretStore =
  Platform.OS === "web"
    ? {
        get: async (key) => window.localStorage.getItem(key),
        set: async (key, value) => window.localStorage.setItem(key, value),
        remove: async (key) => window.localStorage.removeItem(key),
      }
    : {
        get: (key) => SecureStore.getItemAsync(key),
        set: (key, value) => SecureStore.setItemAsync(key, value),
        remove: (key) => SecureStore.deleteItemAsync(key),
      };

export const openSheet: OpenSheet = async (url, redirect) => {
  const result = await WebBrowser.openAuthSessionAsync(url, redirect);
  return result.type === "success" ? { type: "success", url: result.url } : { type: result.type };
};

export const randomBytes = (count: number): Uint8Array => Crypto.getRandomBytes(count);

/** SHA-256 of an ASCII string (PKCE verifiers are ASCII). */
export async function sha256(text: string): Promise<Uint8Array> {
  const bytes = Uint8Array.from(text, (ch) => ch.charCodeAt(0));
  return new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes));
}

export const platformFetch: FetchFn = (url, init) => fetch(url, init);

/** Deletes the recordings made while signed in (sign-out, spec §5.1). */
export function deleteAccountFiles(): void {
  if (Platform.OS === "web") return;
  try {
    const dir = new Directory(Paths.document, "account");
    if (dir.exists) dir.delete();
  } catch {
    // Nothing there, or already gone.
  }
}

/** Everything the account needs from this phone. */
export const platformDeps: AccountDeps = {
  server: serverAddress(),
  redirectUri: redirectAddress,
  fetchFn: platformFetch,
  open: openSheet,
  store: secretStore,
  randomBytes,
  sha256,
  now: () => Date.now(),
  deleteAccountFiles,
};
