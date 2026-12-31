// The signed-in account's notes on the phone (spec §3.5, §5.1): a copy kept in AsyncStorage, read
// again from the account on start and on request, with an outbox of notes still to be sent.
// Nothing from the sample store ever comes here.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState } from "react-native";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { ConflictError, NotFoundError, SignedOutError, ToolError } from "@/account/mcpClient";
import { afterSend, forget, markCreated, markDeleted, markEdited, mergeServerNotes, phoneCopy, readyToCreate, type Op } from "@/account/sync";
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
  deleteNote(remoteId: string, expectedUpdatedAt: number): Promise<void>;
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
  /** The account, or null while the sign-in has ended: the phone's copy shows and changes wait. */
  readonly backend: NotesBackend | null;
  /** Called when the account no longer accepts the sign-in. */
  readonly onSignedOut: () => void;
  /** Wait after a change before sending, so typing sends one update (default 1.5 s). */
  readonly sendDelayMs?: number;
  /** Waits before trying again after the account couldn't be reached. */
  readonly retryMs?: readonly number[];
}

export function AccountNotesProvider({ children, backend, onSignedOut, sendDelayMs = 1500, retryMs = RETRY_MS }: Props) {
  const { show } = useStatus();
  const [notes, setNotes] = useState<Note[]>([]);
  const [ops, setOps] = useState<Op[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [mismatch, setMismatch] = useState(false);
  // The sign-in whose notes matched the phone's copy. Nothing is sent before that check (spec §5.1).
  const [verified, setVerified] = useState<NotesBackend | null>(null);
  const [retry, setRetry] = useState(0);
  const [readFailures, setReadFailures] = useState(0);
  const notesRef = useRef(notes);
  const opsRef = useRef(ops);
  useLayoutEffect(() => {
    notesRef.current = notes;
    opsRef.current = ops;
  }, [notes, ops]);
  const [copyRead, setCopyRead] = useState(false);
  const sending = useRef(false);
  const lastRead = useRef(0);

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
    if (!backend) return;
    lastRead.current = Date.now();
    try {
      const server = await backend.listAllNotes();
      if (!sameAccount(notesRef.current, server)) {
        setVerified(null);
        setMismatch(true);
        show({ message: "this is a different account · sign out to clear the phone's copy" }, 8000);
        return;
      }
      setMismatch(false);
      setReadFailures(0);
      setVerified(backend);
      const deleted = new Set(opsRef.current.flatMap((o) => (o.kind === "delete" ? [o.remoteId] : [])));
      setNotes(mergeServerNotes(notesRef.current, server, new Set(opsRef.current.map((o) => o.id)), deleted));
    } catch (error) {
      if (!fail(error)) {
        setReadFailures((n) => n + 1);
        show({ message: "couldn't reach your account · showing the phone's copy" });
      }
    } finally {
      setLoaded(true);
    }
  }, [backend, fail, show]);

  // Read the phone's copy once.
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
        if (alive) setCopyRead(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Then read the account, again whenever the sign-in changes, and on coming back to the app.
  useEffect(() => {
    if (!copyRead || !backend) return;
    const first = setTimeout(() => void refresh(), 0);
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active" && Date.now() - lastRead.current > 30_000) void refresh();
    });
    return () => {
      clearTimeout(first);
      sub.remove();
    };
  }, [copyRead, backend, refresh]);

  // Couldn't read the account: try again a little later, so waiting changes go out once it answers.
  useEffect(() => {
    if (!backend || readFailures === 0) return;
    const t = setTimeout(() => void refresh(), retryMs[Math.min(readFailures, retryMs.length) - 1]);
    return () => clearTimeout(t);
  }, [backend, readFailures, retryMs, refresh]);

  // Keep the copy.
  useEffect(() => {
    if (!copyRead) return;
    AsyncStorage.multiSet([
      [ACCOUNT_NOTES_KEY, JSON.stringify(notes)],
      [ACCOUNT_OUTBOX_KEY, JSON.stringify(ops)],
    ]).catch(() => {
      // Storage full: the changes stay in memory and in the outbox for this session.
    });
  }, [notes, ops, copyRead]);

  const patch = (id: string, change: (n: Note) => Note) =>
    setNotes((list) => list.map((n) => (n.id === id ? change(n) : n)));

  const flush = useCallback(async () => {
    if (!backend || sending.current) return;
    sending.current = true;
    try {
      for (const op of [...opsRef.current]) {
        if (op.kind === "delete") {
          // Undone, or changed by an edit that was on its way: go by the outbox as it is now.
          const due = opsRef.current.find((o) => o.id === op.id);
          if (due?.kind !== "delete" || due.after > Date.now()) continue;
          try {
            await backend.deleteNote(due.remoteId, due.remoteUpdatedAt);
          } catch (error) {
            if (error instanceof NotFoundError) {
              // Already deleted elsewhere: what was asked for.
            } else if (error instanceof ToolError) {
              opsRef.current = forget(opsRef.current, op.id);
              setOps(opsRef.current);
              show({
                message: error instanceof ConflictError ? "changed elsewhere meanwhile · the note is kept" : "your account refused to delete · the note is kept",
              }, 8000);
              // Puts the note back as the account has it.
              await refresh();
              continue;
            } else {
              if (!fail(error)) setRetry((r) => r + 1);
              return;
            }
          }
          opsRef.current = forget(opsRef.current, op.id);
          setOps(opsRef.current);
          continue;
        }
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
          opsRef.current = afterSend(opsRef.current, op.id, changed, saved.remoteUpdatedAt);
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
  }, [backend, fail, refresh, show]);

  // Send waiting notes a moment after the last change, and retry after a failure.
  useEffect(() => {
    if (!backend || verified !== backend || ops.length === 0) return;
    const wait = retry === 0 ? sendDelayMs : retryMs[Math.min(retry, retryMs.length) - 1]!;
    const timers = [setTimeout(() => void flush(), wait)];
    // A delete waits out its undo time, however soon the rest goes.
    const due = ops.flatMap((o) => (o.kind === "delete" ? [o.after] : []));
    if (due.length > 0) timers.push(setTimeout(() => void flush(), Math.max(wait, Math.min(...due) - Date.now() + 10)));
    return () => timers.forEach(clearTimeout);
  }, [backend, verified, ops, retry, sendDelayMs, retryMs, flush]);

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
    const gone = opsRef.current.find((o) => o.id === note.id);
    if (gone?.kind === "delete") {
      const again: Note = { ...note, remoteUpdatedAt: gone.remoteUpdatedAt };
      notesRef.current = [again, ...notesRef.current.filter((n) => n.id !== note.id)];
      setNotes(notesRef.current);
      opsRef.current = gone.edited ? markEdited(forget(opsRef.current, note.id), note.id) : forget(opsRef.current, note.id);
      setOps(opsRef.current);
      return;
    }
    // The change being undone may have been sent already: keep the version the account has now, or the
    // undo would look like an edit made elsewhere and end up as a phone copy.
    const back = (n: Note): Note => ({ ...note, remoteId: n.remoteId, remoteUpdatedAt: n.remoteUpdatedAt });
    setNotes((list) => (list.some((n) => n.id === note.id) ? list.map((n) => (n.id === note.id ? back(n) : n)) : [note, ...list]));
    setOps((o) => (note.remoteId ? markEdited(o, note.id) : markCreated(o, note.id)));
  }, []);

  const canDelete = useCallback(() => true, []);

  const pendingFiles = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const deleteNote = useCallback((id: string, options?: { fileGraceMs?: number }) => {
    const note = notesRef.current.find((n) => n.id === id);
    if (!note) return;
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
    const { remoteId } = note;
    opsRef.current = remoteId ? markDeleted(opsRef.current, { ...note, remoteId }, Date.now() + grace) : forget(opsRef.current, id);
    setOps(opsRef.current);
  }, []);

  // Without a sign-in, the phone's copy is all there is to show.
  const shown = loaded || (copyRead && !backend);
  const api = useMemo<NotesApi>(
    () => ({
      space: "account",
      recordingsFolder: ACCOUNT_RECORDINGS,
      notes,
      loaded: shown,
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
    [notes, shown, ops.length, mismatch, canDelete, refresh, getNote, createNote, updateNote, restoreNote, deleteNote],
  );
  return <NotesContext.Provider value={api}>{children}</NotesContext.Provider>;
}
