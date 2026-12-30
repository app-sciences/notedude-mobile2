// The signed-in account's notes straight from Firestore (spec §5.2). Firestore keeps the phone's copy,
// works offline and sends waiting changes by itself. This store adds only what must stay on the phone:
// notes without words yet, recordings, and text the server hasn't confirmed or has refused.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { phoneCopy, readyToCreate } from "@/account/sync";
import { newId } from "@/domain/notes";
import type { Note, Recording } from "@/domain/types";
import { MAX_NOTE_LENGTH } from "@/firebase/noteDoc";
import { errorCode, type CloudNotes, type CloudSnapshot } from "@/firebase/types";
import { ACCOUNT_RECORDINGS } from "@/store/accountNotes";
import { useStatus } from "@/store/status";

import { NotesContext, deleteRecordingFile, type NotesApi } from "./notes";

export const localPartKey = (uid: string) => `notedude:cloud:${uid}:local:v1`;

/** Deletes what this store keeps on the phone for an account (sign-out). */
export async function clearLocalPart(uid: string): Promise<void> {
  await AsyncStorage.removeItem(localPartKey(uid));
}

interface LocalPart {
  /** Notes the server hasn't confirmed: without words yet, on their way, or refused. */
  readonly drafts: readonly Note[];
  readonly recordings: Readonly<Record<string, Recording>>;
}
const NOTHING: LocalPart = { drafts: [], recordings: {} };

interface Props {
  readonly children: ReactNode;
  readonly uid: string;
  readonly cloud: CloudNotes;
}

export function CloudNotesProvider({ children, uid, cloud }: Props) {
  const { show } = useStatus();
  const [snapshot, setSnapshot] = useState<CloudSnapshot | null>(null);
  const [local, setLocal] = useState<LocalPart | null>(null);
  /** Edits handed to Firestore that its snapshots don't show yet. */
  const [edits, setEdits] = useState<ReadonlyMap<string, string>>(new Map());

  const snapshotRef = useRef(snapshot);
  const localRef = useRef<LocalPart>(NOTHING);
  /** Notes handed to Firestore as new in this session. */
  const sent = useRef(new Set<string>());
  /** New notes the server refused: they wait for the next edit instead of being sent again and again. */
  const held = useRef(new Set<string>());
  /** The newest edit per note: only its outcome counts. */
  const newestEdit = useRef(new Map<string, number>());
  const serial = useRef(0);
  const pendingFiles = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const changeLocal = useCallback(
    (change: (now: LocalPart) => LocalPart) => {
      const next = change(localRef.current);
      if (next === localRef.current) return;
      localRef.current = next;
      setLocal(next);
      AsyncStorage.setItem(localPartKey(uid), JSON.stringify(next)).catch(() => {
        // Storage full: kept in memory for this session.
      });
    },
    [uid],
  );
  const putDraft = useCallback(
    (note: Note) => changeLocal((l) => ({ ...l, drafts: [note, ...l.drafts.filter((d) => d.id !== note.id)] })),
    [changeLocal],
  );

  const inCloud = useCallback((id: string) => snapshotRef.current?.notes.find((n) => n.id === id), []);

  const sendNew = useCallback(
    (note: Note) => {
      sent.current.add(note.id);
      cloud.create({ id: note.id, content: note.content, createdAt: note.createdAt }).catch(() => {
        sent.current.delete(note.id);
        held.current.add(note.id);
        show({ message: "your account refused a new note · it's kept on this phone" }, 8000);
      });
    },
    [cloud, show],
  );

  const sendEdit = useCallback(
    (id: string, content: string) => {
      const mine = ++serial.current;
      newestEdit.current.set(id, mine);
      setEdits((m) => new Map(m).set(id, content));
      const before = inCloud(id);
      const settle = () => {
        if (newestEdit.current.get(id) !== mine) return false;
        newestEdit.current.delete(id);
        setEdits((m) => {
          const next = new Map(m);
          next.delete(id);
          return next;
        });
        return true;
      };
      cloud.update(id, content).then(settle, (error: unknown) => {
        // The text is already kept as a draft: a new note that was refused before this edit.
        if (!settle() || localRef.current.drafts.some((d) => d.id === id)) return;
        const now = Date.now();
        if (errorCode(error) === "not-found") {
          // Deleted elsewhere: bring it back with this text rather than lose the edit.
          const back: Note = { id, content, createdAt: before?.createdAt ?? now, updatedAt: now, pinned: false };
          putDraft(back);
          sendNew(back);
          return;
        }
        const copy: Note = { id: newId(), content: phoneCopy(content), createdAt: now, updatedAt: now, pinned: false };
        held.current.add(copy.id);
        putDraft(copy);
        show({ message: "your account refused the change · your version is kept as a phone copy" }, 8000);
      });
    },
    [cloud, inCloud, putDraft, sendNew, show],
  );

  // What the phone keeps, then the account's notes, live. Notes still to be sent go out after the
  // first snapshot: it already shows those Firestore has waiting from an earlier session.
  useEffect(() => {
    let alive = true;
    let stop: (() => void) | undefined;
    const files = pendingFiles.current;
    const onNotes = (next: CloudSnapshot) => {
      if (!alive) return;
      const first = snapshotRef.current === null;
      snapshotRef.current = next;
      setSnapshot(next);
      setEdits((m) => {
        const shown = next.notes.filter((n) => m.get(n.id) === n.content);
        if (shown.length === 0) return m;
        const left = new Map(m);
        for (const n of shown) left.delete(n.id);
        return left;
      });
      const confirmed = new Set(next.notes.filter((n) => !n.waiting).map((n) => n.id));
      changeLocal((l) =>
        l.drafts.some((d) => confirmed.has(d.id)) ? { ...l, drafts: l.drafts.filter((d) => !confirmed.has(d.id)) } : l,
      );
      if (!first) return;
      for (const d of localRef.current.drafts) {
        if (!sent.current.has(d.id) && !inCloud(d.id) && readyToCreate(d.content)) sendNew(d);
      }
    };
    AsyncStorage.getItem(localPartKey(uid))
      .then((raw) => (raw ? (JSON.parse(raw) as LocalPart) : NOTHING))
      .catch(() => NOTHING)
      .then((kept) => {
        if (!alive) return;
        localRef.current = kept;
        setLocal(kept);
        stop = cloud.subscribe(onNotes, () => {
          if (alive) show({ message: "couldn't read your notes · close the app and open it again" }, 8000);
        });
      });
    return () => {
      alive = false;
      stop?.();
      for (const t of files.values()) clearTimeout(t);
    };
  }, [uid, cloud, changeLocal, inCloud, sendNew, show]);

  const notes = useMemo<Note[]>(() => {
    const { drafts, recordings } = local ?? NOTHING;
    const withRecording = (n: Note): Note => (recordings[n.id] ? { ...n, recording: recordings[n.id] } : n);
    const remote = (snapshot?.notes ?? []).map(({ waiting: _waiting, ...n }) => {
      const edited = edits.get(n.id);
      return withRecording(edited === undefined ? n : { ...n, content: edited });
    });
    const ids = new Set(remote.map((n) => n.id));
    return [...drafts.filter((d) => !ids.has(d.id)).map(withRecording), ...remote];
  }, [snapshot, local, edits]);
  const notesRef = useRef(notes);
  useLayoutEffect(() => {
    notesRef.current = notes;
  }, [notes]);

  const pending = useMemo(
    () =>
      new Set([
        ...(local?.drafts ?? []).map((d) => d.id),
        ...(snapshot?.notes ?? []).filter((n) => n.waiting).map((n) => n.id),
        ...edits.keys(),
      ]).size,
    [local, snapshot, edits],
  );

  const getNote = useCallback((id: string) => notesRef.current.find((n) => n.id === id), []);

  const createNote = useCallback(
    (content: string, recording?: Recording) => {
      const now = Date.now();
      const note: Note = { id: newId(), content, createdAt: now, updatedAt: now, pinned: false };
      changeLocal((l) => ({
        drafts: [note, ...l.drafts],
        recordings: recording ? { ...l.recordings, [note.id]: recording } : l.recordings,
      }));
      if (snapshotRef.current && readyToCreate(content)) sendNew(note);
      return note.id;
    },
    [changeLocal, sendNew],
  );

  const updateNote = useCallback(
    (id: string, content: string) => {
      const draft = localRef.current.drafts.find((d) => d.id === id);
      const remote = inCloud(id);
      const current = notesRef.current.find((n) => n.id === id)?.content ?? draft?.content;
      if (current === undefined || (current === content && !held.current.has(id))) return;
      if (content.length > MAX_NOTE_LENGTH) {
        show({ message: "this note is too long to save · the limit is 100,000 characters" }, 8000);
        return;
      }
      if (draft) putDraft({ ...draft, content, updatedAt: Date.now() });
      if (sent.current.has(id) || remote) {
        // A note in the account is never emptied.
        if (content.trim() !== "") sendEdit(id, content);
      } else if (draft && snapshotRef.current && readyToCreate(content)) {
        held.current.delete(id);
        sendNew({ ...draft, content });
      }
    },
    [inCloud, putDraft, sendEdit, sendNew, show],
  );

  const restoreNote = useCallback(
    (note: Note) => {
      const timer = pendingFiles.current.get(note.id);
      if (timer) {
        clearTimeout(timer);
        pendingFiles.current.delete(note.id);
      }
      if (notesRef.current.some((n) => n.id === note.id)) {
        updateNote(note.id, note.content);
        return;
      }
      const { recording, ...plain } = note;
      putDraft(plain);
      if (recording) changeLocal((l) => ({ ...l, recordings: { ...l.recordings, [note.id]: recording } }));
      if (snapshotRef.current && !held.current.has(note.id) && readyToCreate(note.content)) sendNew(plain);
    },
    [changeLocal, putDraft, sendNew, updateNote],
  );

  // Only a note that never reached Firestore can be deleted; one in the account is archived instead.
  const canDelete = useCallback((id: string) => !sent.current.has(id) && !inCloud(id), [inCloud]);

  const deleteNote = useCallback(
    (id: string, options?: { fileGraceMs?: number }) => {
      const note = notesRef.current.find((n) => n.id === id);
      if (!note || !canDelete(id)) return;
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
      changeLocal((l) => {
        const { [id]: _gone, ...recordings } = l.recordings;
        return { drafts: l.drafts.filter((d) => d.id !== id), recordings };
      });
    },
    [canDelete, changeLocal],
  );

  // An empty cache says nothing about the account: wait for the server before showing "no notes".
  const loaded = local !== null && snapshot !== null && (!snapshot.fromCache || notes.length > 0);
  const api = useMemo<NotesApi>(
    () => ({
      space: "account",
      live: true,
      recordingsFolder: ACCOUNT_RECORDINGS,
      notes,
      loaded,
      pending,
      accountMismatch: false,
      canDelete,
      refresh: async () => {},
      getNote,
      createNote,
      updateNote,
      restoreNote,
      deleteNote,
    }),
    [notes, loaded, pending, canDelete, getNote, createNote, updateNote, restoreNote, deleteNote],
  );
  return <NotesContext.Provider value={api}>{children}</NotesContext.Provider>;
}
