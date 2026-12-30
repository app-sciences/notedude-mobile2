// Who is signed in (spec §3.5): nobody (sample notes), your notedude account, or an account whose
// sign-in has ended (the phone's copy shows until you sign in again or sign out). AccountProvider signs
// in through the notedude server, for Expo Go; a build uses FirebaseAccountProvider instead.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { McpClient } from "@/account/mcpClient";
import { SignInError, type FetchFn } from "@/account/oauth";
import {
  SessionTokens,
  SignInCancelled,
  loadSession,
  signIn as startSignIn,
  signOut as endSession,
  SESSION_KEY,
  type OpenSheet,
  type SecretStore,
  type Session,
} from "@/account/session";
import type { CloudNotes } from "@/firebase/types";
import { ACCOUNT_NOTES_KEY, clearAccountCopy, type NotesBackend } from "@/store/accountNotes";
import { useStatus } from "@/store/status";

export type AccountState = "loading" | "signedOut" | "signedIn" | "ended";

export interface AccountDeps {
  readonly server: string;
  readonly redirectUri: () => string;
  readonly fetchFn: FetchFn;
  readonly open: OpenSheet;
  readonly store: SecretStore;
  readonly randomBytes: (count: number) => Uint8Array;
  readonly sha256: (text: string) => Promise<Uint8Array>;
  readonly now: () => number;
  /** Deletes recordings made while signed in. */
  readonly deleteAccountFiles: () => void;
}

export interface AccountApi {
  readonly state: AccountState;
  /** The server's host, shown in the Account sheet. */
  readonly serverHost: string;
  /** The account's email, when the app knows it. */
  readonly email: string | null;
  /** The sign-in sheet is open. */
  readonly busy: boolean;
  /** The account's notes through the notedude server, while signed in that way. */
  readonly backend: NotesBackend | null;
  /** The account's notes straight from Firebase, while signed in that way. */
  readonly cloud: { readonly uid: string; readonly notes: CloudNotes } | null;
  signIn(): Promise<void>;
  /** Forgets the sign-in, the phone's copy of the account and its recordings. Ask first if changes wait. */
  signOut(): Promise<void>;
  /** The account refused the sign-in: keep the phone's copy, ask to sign in again. */
  markEnded(): void;
}

export const AccountContext = createContext<AccountApi | null>(null);

function hostOf(server: string): string {
  try {
    return new URL(server).host;
  } catch {
    return server;
  }
}

export function AccountProvider({ children, deps }: { children: ReactNode; deps: AccountDeps }) {
  const { show } = useStatus();
  const [state, setState] = useState<AccountState>("loading");
  const [session, setSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    const d = deps;
    Promise.all([loadSession(d.store), AsyncStorage.getItem(ACCOUNT_NOTES_KEY)])
      .then(([saved, copy]) => {
        if (!alive) return;
        setSession(saved);
        // A copy without a sign-in: the sign-in ended earlier; its changes may still wait.
        setState(saved ? "signedIn" : copy !== null ? "ended" : "signedOut");
      })
      .catch(() => {
        if (alive) setState("signedOut");
      });
    return () => {
      alive = false;
    };
  }, [deps]);

  const backend = useMemo(() => {
    if (state !== "signedIn" || !session) return null;
    const d = deps;
    const tokens = new SessionTokens(session, { fetchFn: d.fetchFn, store: d.store, now: d.now });
    return new McpClient({ server: session.server, tokens, fetchFn: d.fetchFn });
  }, [state, session, deps]);

  const signIn = useCallback(async () => {
    const d = deps;
    if (!d.server) {
      show({ message: "no notedude server is set for this build" });
      return;
    }
    setBusy(true);
    try {
      const next = await startSignIn({
        server: d.server,
        redirectUri: d.redirectUri(),
        fetchFn: d.fetchFn,
        open: d.open,
        store: d.store,
        randomBytes: d.randomBytes,
        sha256: d.sha256,
        now: d.now,
      });
      setSession(next);
      setState("signedIn");
    } catch (error) {
      if (error instanceof SignInCancelled) return;
      const message = error instanceof SignInError ? error.message : "couldn't reach notedude · check the connection";
      show({ message: `sign-in didn't finish · ${message}` }, 8000);
    } finally {
      setBusy(false);
    }
  }, [deps, show]);

  const signOut = useCallback(async () => {
    const d = deps;
    // Renewals save new tokens in the secret store; end the newest sign-in, not the one we started with.
    const latest = (await loadSession(d.store)) ?? session;
    if (latest) await endSession(latest, { fetchFn: d.fetchFn, store: d.store });
    else await d.store.remove(SESSION_KEY);
    await clearAccountCopy();
    d.deleteAccountFiles();
    setSession(null);
    setState("signedOut");
  }, [session, deps]);

  const markEnded = useCallback(() => {
    void deps.store.remove(SESSION_KEY);
    setSession(null);
    setState("ended");
    show({ message: "your sign-in has ended · sign in again to send your changes" }, 8000);
  }, [deps, show]);

  const api = useMemo<AccountApi>(
    () => ({ state, serverHost: hostOf(deps.server), email: null, busy, backend, cloud: null, signIn, signOut, markEnded }),
    [state, deps.server, busy, backend, signIn, signOut, markEnded],
  );
  return <AccountContext.Provider value={api}>{children}</AccountContext.Provider>;
}

export function useAccount(): AccountApi {
  const api = useContext(AccountContext);
  if (!api) throw new Error("useAccount must be used inside AccountProvider");
  return api;
}
