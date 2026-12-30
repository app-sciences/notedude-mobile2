// What the app needs from Firebase (spec §3.5, §5.2). native.ts provides it with React Native Firebase;
// tests provide a fake, so no test ever reaches a Firebase project.
import type { Note } from "@/domain/types";

/** One note as Firestore has it on this phone, including changes that still have to be sent. */
export interface CloudNote extends Note {
  /** Carries a change the server hasn't confirmed yet. */
  readonly waiting: boolean;
}

export interface CloudSnapshot {
  readonly notes: readonly CloudNote[];
  /** Read from the phone's cache; the server hasn't answered yet. */
  readonly fromCache: boolean;
}

/**
 * One account's notes. Writes show up in the next snapshot at once, also offline. Their promises
 * settle only when the server answers, which can be days later; a refused write rejects.
 */
export interface CloudNotes {
  subscribe(onNotes: (snapshot: CloudSnapshot) => void, onError: (error: unknown) => void): () => void;
  create(note: { id: string; content: string; createdAt: number }): Promise<void>;
  update(id: string, content: string): Promise<void>;
}

export interface CloudUser {
  readonly uid: string;
  readonly email: string | null;
}

export interface FirebaseServices {
  /** The Firebase project, for the Account sheet. */
  readonly projectId: string;
  /** Calls back with the current user (or null) and again whenever that changes. */
  onUser(callback: (user: CloudUser | null) => void): () => void;
  /** Google's own sign-in. Resolves false when the person closed it. */
  signIn(): Promise<boolean>;
  signOut(): Promise<void>;
  /** Deletes Firestore's copy of the account on this phone, with any change not yet sent. */
  clearCopy(): Promise<void>;
  notes(uid: string): CloudNotes;
}

/** Firebase's error code without its product prefix: `permission-denied`, `not-found`, or `unknown`. */
export function errorCode(error: unknown): string {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  return typeof code === "string" && code !== "" ? code.slice(code.lastIndexOf("/") + 1) : "unknown";
}
