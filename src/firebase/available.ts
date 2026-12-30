// Which way the app reaches your account (spec §3.5): Firebase directly in a build of the app, or the
// notedude server in Expo Go and the web preview, which can't run Firebase's native code.
import Constants, { ExecutionEnvironment } from "expo-constants";
import { Platform } from "react-native";

import type { FirebaseServices } from "./types";

export function loadFirebase(): FirebaseServices | null {
  if (Platform.OS === "web" || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return null;
  // Loaded here and not at the top: importing it fails where the native code is missing.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require("./native") as typeof import("./native")).nativeFirebase();
}
