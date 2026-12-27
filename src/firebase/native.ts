// Firebase through React Native Firebase and Google's own sign-in. Both are native code that Expo Go
// doesn't have, so only load this file in a build (see available.ts).
import { getApp } from "@react-native-firebase/app";
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithCredential,
  signOut as firebaseSignOut,
} from "@react-native-firebase/auth";
import {
  clearPersistence,
  collection,
  doc,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
  terminate,
  updateDoc,
} from "@react-native-firebase/firestore";
import { GoogleSignin } from "@react-native-google-signin/google-signin";

import { editedFields, newNoteDoc, readNoteDoc } from "./noteDoc";
import type { CloudNotes, FirebaseServices } from "./types";

/**
 * The web OAuth client of the Firebase project `notedude-mcp`: Firebase accepts Google sign-ins made
 * for it. A public identifier, not a secret. It must belong to the project in google-services.json.
 */
const WEB_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
  "282004568508-s760qb2jjs45u5l3l761nmo08j8kiasn.apps.googleusercontent.com";

function notes(uid: string): CloudNotes {
  // Looked up on each use: clearCopy ends the Firestore instance, and the next use starts a new one.
  const all = () => collection(getFirestore(), "users", uid, "notes");
  return {
    subscribe: (onNotes, onError) =>
      onSnapshot(
        all(),
        { includeMetadataChanges: true },
        (snapshot) =>
          onNotes({
            fromCache: snapshot.metadata.fromCache,
            // "estimate": a change not yet confirmed has no server time; use the phone's clock.
            notes: snapshot.docs.map((d) =>
              readNoteDoc(d.id, d.data({ serverTimestamps: "estimate" }), d.metadata.hasPendingWrites),
            ),
          }),
        onError,
      ),
    create: (note) => setDoc(doc(all(), note.id), newNoteDoc(note, serverTimestamp())),
    update: (id, content) => updateDoc(doc(all(), id), editedFields(content, serverTimestamp())),
  };
}

export function nativeFirebase(): FirebaseServices {
  GoogleSignin.configure({ webClientId: WEB_CLIENT_ID });
  return {
    projectId: getApp().options.projectId ?? "",
    onUser: (callback) =>
      onAuthStateChanged(getAuth(), (user) => callback(user ? { uid: user.uid, email: user.email } : null)),
    signIn: async () => {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const response = await GoogleSignin.signIn();
      if (response.type !== "success") return false;
      const { idToken } = response.data;
      if (!idToken) throw new Error("Google didn't return a sign-in token.");
      await signInWithCredential(getAuth(), GoogleAuthProvider.credential(idToken));
      return true;
    },
    signOut: async () => {
      await firebaseSignOut(getAuth());
      // Also forget the Google account, so the next sign-in asks which one to use.
      await GoogleSignin.signOut().catch(() => {});
    },
    clearCopy: async () => {
      const db = getFirestore();
      await terminate(db);
      await clearPersistence(db);
    },
    notes,
  };
}
