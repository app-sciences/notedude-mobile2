// The signed-in account's notes on the phone (spec §3.5, §5.1): a copy kept in AsyncStorage, read
// again from the account on start and on request, with an outbox of notes still to be sent.
// Nothing from the sample store ever comes here.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { ConflictError, NotFoundError, SignedOutError } from "@/account/mcpClient";
import { afterSend, forget, markCreated, markEdited, mergeServerNotes, phoneCopy, readyToCreate, type Op } from "@/account/sync";
import { newId } from "@/domain/notes";
import type { Note, Recording } from "@/domain/types";
import { useStatus } from "@/store/status";

import { NotesContext, deleteRecordingFile, type NotesApi } from "./notes";

export const ACCOUNT_NOTES_KEY = "notedude:account:notes:v1";
export const ACCOUNT_OUTBOX_KEY = "notedude:account:outbox:v1";

/** What the store needs from the account (the server client, or a fake in tests). */
export interface NotesBackend {
  listAllNotes(): Promise<Note[]>;
  createNote(content: string): Promise<Note>;
  updateNote(remoteId: string, content: string, expectedUpdatedAt: number): Promise<Note>;
  getNote(remoteId: string): Promise<Note>;
}

const RETRY_MS = [5_000, 15_000, 60_000];
/** Recordings made while signed in, under Documents (spec §5.1); sign-out deletes the folder. */
export const ACCOUNT_RECORDINGS: readonly string[] = ["account", "recordings"];

/** Whether the account's notes are the ones the phone's copy came from. */
export function sameAccount(copy: readonly Note[], server: readonly Note[]): boolean {
  const known = copy.filter((n) => n.remoteId).map((n) => n.remoteId!);
  if (known.length === 0) return true;
  const ids = new Set(server.map((n) => n.remoteId ?? n.id));
  return known.some((id) => ids.has(id));
}

/** Deletes the phone's copy of the account and its outbox (sign-out). */
export async function clearAccountCopy(): Promise<void> {
  await AsyncStorage.multiRemove([ACCOUNT_NOTES_KEY, ACCOUNT_OUTBOX_KEY]);
}

interface Props {
  readonly children: ReactNode;
  readonly backend: NotesBackend;
  /** Called when the account no longer accepts the sign-in. */
  readonly onSignedOut: () => void;
  /** Wait after a change before sending, so typing sends one update (default 1.5 s). */
  readonly sendDelayMs?: number;
}

export function AccountNotesProvider({ children, backend, onSignedOut, sendDelayMs = 1500 }: Props) {
  const { show } = useStatus();
  const [notes, setNotes] = useState<Note[]>([]);
  const [ops, setOps] = useState<Op[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [mismatch, setMismatch] = useState(false);
  const [retry, setRetry] = useState(0);
  const notesRef = useRef(notes);
  const opsRef = useRef(ops);
  useLayoutEffect(() => {
    notesRef.current = notes;
    opsRef.current = ops;
  }, [notes, ops]);
  const copyRead = useRef(false);
  const sending = useRef(false);

  const fail = useCallback(
    (error: unknown) => {
      if (error instanceof SignedOutError) {
        onSignedOut();
        return true;
      }
      return false;
    },
    [onSignedOut],
  );

  const refresh = useCallback(async () => {
    try {
      const server = await backend.listAllNotes();
      if (!sameAccount(notesRef.current, server)) {
        setMismatch(true);
        show({ message: "this is a different account · sign out to clear the phone's copy" }, 8000);
        return;
      }
      setMismatch(false);
      setNotes(mergeServerNotes(notesRef.current, server, new Set(opsRef.current.map((o) => o.id))));
    } catch (error) {
      if (!fail(error)) show({ message: "couldn't reach your account · showing the phone's copy" });
    } finally {
      setLoaded(true);
    }
  }, [backend, fail, show]);

  // Read the phone's copy, then the account.
  useEffect(() => {
    let alive = true;
    AsyncStorage.multiGet([ACCOUNT_NOTES_KEY, ACCOUNT_OUTBOX_KEY])
      .then(([[, rawNotes], [, rawOps]]) => {
        if (!alive) return;
        const copy = rawNotes ? (JSON.parse(rawNotes) as Note[]) : [];
        const outbox = rawOps ? (JSON.parse(rawOps) as Op[]) : [];
        notesRef.current = copy;
        opsRef.current = outbox;
        setNotes(copy);
        setOps(outbox);
        if (copy.length > 0) setLoaded(true);
      })
      .catch(() => {
        // An unreadable copy: start from the account.
      })
      .finally(() => {
        copyRead.current = true;
        if (alive) void refresh();
      });
    return () => {
      alive = false;
    };
  }, [refresh]);

  // Keep the copy.
  useEffect(() => {
    if (!copyRead.current) return;
    AsyncStorage.multiSet([
      [ACCOUNT_NOTES_KEY, JSON.stringify(notes)],
      [ACCOUNT_OUTBOX_KEY, JSON.stringify(ops)],
    ]).catch(() => {
      // Storage full: the changes stay in memory and in the outbox for this session.
    });
  }, [notes, ops]);

  const patch = (id: string, change: (n: Note) => Note) =>
    setNotes((list) => list.map((n) => (n.id === id ? change(n) : n)));

  const flush = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      for (const op of [...opsRef.current]) {
        const note = notesRef.current.find((n) => n.id === op.id);
        if (!note) {
          setOps((o) => forget(o, op.id));
          continue;
        }
        const content = note.content;
        const creating = op.kind === "create" || !note.remoteId;
        // A new note waits for words; an account note is never emptied (the server refuses blank text).
        if (creating ? !readyToCreate(content) : content.trim() === "") continue;
        try {
          const saved =
            creating
              ? await backend.createNote(content)
              : await backend.updateNote(note.remoteId!, content, note.remoteUpdatedAt ?? note.updatedAt);
          patch(op.id, (n) => ({ ...n, remoteId: saved.remoteId, remoteUpdatedAt: saved.remoteUpdatedAt }));
          const changed = notesRef.current.find((n) => n.id === op.id)?.content !== content;
          opsRef.current = afterSend(opsRef.current, op.id, changed);
          setOps(opsRef.current);
        } catch (error) {
          if (error instanceof ConflictError && note.remoteId) {
            const fresh = await backend.getNote(note.remoteId);
            const copyId = `local-${newId()}`;
            const now = Date.now();
            setNotes((list) => [
              { id: copyId, content: phoneCopy(content), createdAt: now, updatedAt: now, pinned: false },
              ...list.map((n) => (n.id === note.id ? { ...fresh, id: note.id, ...(n.recording ? { recording: n.recording } : {}) } : n)),
            ]);
            opsRef.current = markCreated(forget(opsRef.current, note.id), copyId);
            setOps(opsRef.current);
            show({ message: "changed elsewhere meanwhile · your version is kept as a phone copy" }, 8000);
            continue;
          }
          if (error instanceof NotFoundError) {
            // Deleted elsewhere: keep the phone's text as a new note rather than lose it.
            patch(op.id, (n) => ({ ...n, remoteId: undefined, remoteUpdatedAt: undefined }));
            opsRef.current = opsRef.current.map((o) => (o.id === op.id ? { kind: "create", id: op.id } : o));
            setOps(opsRef.current);
            continue;
          }
          if (!fail(error)) setRetry((r) => r + 1);
          return;
        }
      }
      setRetry(0);
    } finally {
      sending.current = false;
    }
  }, [backend, fail, show]);

  // Send waiting notes a moment after the last change, and retry after a failure.
  useEffect(() => {
    if (!loaded || mismatch || ops.length === 0) return;
    const wait = retry === 0 ? sendDelayMs : RETRY_MS[Math.min(retry, RETRY_MS.length) - 1]!;
    const timer = setTimeout(() => void flush(), wait);
    return () => clearTimeout(timer);
  }, [ops, loaded, mismatch, retry, sendDelayMs, flush]);

  const getNote = useCallback((id: string) => notesRef.current.find((n) => n.id === id), []);

  const createNote = useCallback((content: string, recording?: Recording) => {
    const now = Date.now();
    const note: Note = { id: `local-${newId()}`, content, createdAt: now, updatedAt: now, pinned: false, recording };
    notesRef.current = [note, ...notesRef.current];
    setNotes(notesRef.current);
    setOps((o) => markCreated(o, note.id));
    return note.id;
  }, []);

  const updateNote = useCallback((id: string, content: string) => {
    const note = notesRef.current.find((n) => n.id === id);
    if (!note || note.content === content) return;
    notesRef.current = notesRef.current.map((n) => (n.id === id ? { ...n, content, updatedAt: Date.now() } : n));
    setNotes(notesRef.current);
    setOps((o) => markEdited(o, id));
  }, []);

  const restoreNote = useCallback((note: Note) => {
    const pending = pendingFiles.current.get(note.id);
    if (pending) {
      clearTimeout(pending);
      pendingFiles.current.delete(note.id);
    }
    setNotes((list) => (list.some((n) => n.id === note.id) ? list.map((n) => (n.id === note.id ? note : n)) : [note, ...list]));
    setOps((o) => (note.remoteId ? markEdited(o, note.id) : markCreated(o, note.id)));
  }, []);

  const canDelete = useCallback((id: string) => !notesRef.current.find((n) => n.id === id)?.remoteId, []);

  const pendingFiles = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const deleteNote = useCallback((id: string, options?: { fileGraceMs?: number }) => {
    const note = notesRef.current.find((n) => n.id === id);
    // A note in the account stays (archive it instead); only a note that never left the phone goes.
    if (!note || note.remoteId) return;
    const grace = options?.fileGraceMs ?? 0;
    if (grace > 0 && note.recording) {
      pendingFiles.current.set(
        id,
        setTimeout(() => {
          pendingFiles.current.delete(id);
          deleteRecordingFile(note);
        }, grace),
      );
    } else {
      deleteRecordingFile(note);
    }
    notesRef.current = notesRef.current.filter((n) => n.id !== id);
    setNotes(notesRef.current);
    setOps((o) => forget(o, id));
  }, []);

  const api = useMemo<NotesApi>(
    () => ({
      space: "account",
      recordingsFolder: ACCOUNT_RECORDINGS,
      notes,
      loaded,
      pending: ops.length,
      accountMismatch: mismatch,
      canDelete,
      refresh,
      getNote,
      createNote,
      updateNote,
      restoreNote,
      deleteNote,
    }),
    [notes, loaded, ops.length, mismatch, canDelete, refresh, getNote, createNote, updateNote, restoreNote, deleteNote],
  );
  return <NotesContext.Provider value={api}>{children}</NotesContext.Provider>;
}
