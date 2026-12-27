// Signing in with Google straight to Firebase (spec §3.5), in a build of the app. Expo Go uses
// AccountProvider (account.tsx) instead; both offer the same AccountApi.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { errorCode, type CloudUser, type FirebaseServices } from "@/firebase/types";
import { AccountContext, type AccountApi } from "@/store/account";
import { clearLocalPart } from "@/store/cloudNotes";
import { useStatus } from "@/store/status";

interface Props {
  readonly children: ReactNode;
  readonly firebase: FirebaseServices;
  /** Deletes recordings made while signed in. */
  readonly deleteAccountFiles: () => void;
}

function signInProblem(error: unknown): string {
  const code = errorCode(error);
  // Google's code 10: this build's signing fingerprint isn't registered in the Firebase project.
  if (code === "10" || code === "DEVELOPER_ERROR") return "this build isn't registered with Firebase yet (README, Android build)";
  if (code === "network-request-failed" || code === "7") return "check the connection";
  return error instanceof Error && error.message ? error.message : code;
}

export function FirebaseAccountProvider({ children, firebase, deleteAccountFiles }: Props) {
  const { show } = useStatus();
  const [user, setUser] = useState<CloudUser | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  /** Signing out: hide the account's notes before its copy goes. */
  const [leaving, setLeaving] = useState(false);
  const signedIn = useRef(false);
  const leavingRef = useRef(false);

  useEffect(
    () =>
      firebase.onUser((next) => {
        if (!next && signedIn.current && !leavingRef.current) {
          show({ message: "your sign-in has ended · sign in again to see your notes" }, 8000);
        }
        signedIn.current = next !== null;
        setUser((now) => (now && next && now.uid === next.uid && now.email === next.email ? now : next));
      }),
    [firebase, show],
  );

  const signIn = useCallback(async () => {
    setBusy(true);
    try {
      await firebase.signIn();
    } catch (error) {
      show({ message: `sign-in didn't finish · ${signInProblem(error)}` }, 8000);
    } finally {
      setBusy(false);
    }
  }, [firebase, show]);

  const uid = user?.uid;
  const signOut = useCallback(async () => {
    if (!uid) return;
    leavingRef.current = true;
    setLeaving(true);
    try {
      // Let the notes screen stop listening first: Firestore can't clear a copy that is in use.
      await new Promise((resolve) => setTimeout(resolve, 0));
      await clearLocalPart(uid);
      deleteAccountFiles();
      await firebase.clearCopy().catch(() => {
        show({ message: "signed out · this phone's copy of your notes couldn't be deleted" }, 8000);
      });
      await firebase.signOut();
    } finally {
      leavingRef.current = false;
      setLeaving(false);
    }
  }, [uid, firebase, deleteAccountFiles, show]);

  const cloud = useMemo(() => (uid && !leaving ? { uid, notes: firebase.notes(uid) } : null), [uid, leaving, firebase]);

  const api = useMemo<AccountApi>(
    () => ({
      state: user === undefined ? "loading" : cloud ? "signedIn" : "signedOut",
      serverHost: firebase.projectId,
      email: user?.email ?? null,
      busy,
      backend: null,
      cloud,
      signIn,
      signOut,
      markEnded: () => {},
    }),
    [user, cloud, firebase, busy, signIn, signOut],
  );
  return <AccountContext.Provider value={api}>{children}</AccountContext.Provider>;
}
