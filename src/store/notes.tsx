import AsyncStorage from "@react-native-async-storage/async-storage";
import { File } from "expo-file-system";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { newId } from "@/domain/notes";
import type { Note, Recording } from "@/domain/types";
import { seedNotes } from "./seed";

/** The sample store: sample notes and anything made while signed out (spec §5.1). */
export const SAMPLE_KEY = "notedude:notes:v1";
const SAMPLE_RECORDINGS: readonly string[] = ["recordings"];

export interface NotesApi {
  /** sample: notes on this phone only; account: a copy of the signed-in account's notes. */
  readonly space: "sample" | "account";
  /** The notes stay current by themselves, so there is nothing to pull down for. */
  readonly live: boolean;
  /** Where new recordings go, under Documents (spec §5.1). */
  readonly recordingsFolder: readonly string[];
  readonly notes: readonly Note[];
  readonly loaded: boolean;
  /** Changes not yet sent to the account (always 0 for sample notes). */
  readonly pending: number;
  /** The account signed in isn't the one the phone's copy came from: nothing is sent. */
  readonly accountMismatch: boolean;
  /** Notes in the account can't be deleted from the phone (archive instead). */
  canDelete(id: string): boolean;
  /** Read the account's notes again (nothing to do for sample notes). */
  refresh(): Promise<void>;
  getNote(id: string): Note | undefined;
  createNote(content: string, recording?: Recording): string;
  updateNote(id: string, content: string): void;
  /** Put a note back exactly as it was (undo). Cancels a pending recording-file delete. */
  restoreNote(note: Note): void;
  /**
   * Remove a note. Its recording file goes after `fileGraceMs` (default: at once), so an Undo
   * within that time can bring the note back with its recording.
   */
  deleteNote(id: string, options?: { fileGraceMs?: number }): void;
}

export const NotesContext = createContext<NotesApi | null>(null);

export function deleteRecordingFile(note: Note | undefined): void {
  const uri = note?.recording?.uri;
  if (!uri || uri.startsWith("asset:")) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // A missing file is fine: there is nothing left to delete.
  }
}

/** Sample notes: on this phone only, seeded on first launch (spec §5.1). */
export function NotesProvider({ children, initial }: { children: ReactNode; initial?: Note[] }) {
  const [notes, setNotes] = useState<Note[]>(initial ?? []);
  const [loaded, setLoaded] = useState(initial !== undefined);
  const ref = useRef(notes);
  useLayoutEffect(() => {
    ref.current = notes;
  }, [notes]);
  const pendingFiles = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    if (initial !== undefined) return;
    let alive = true;
    AsyncStorage.getItem(SAMPLE_KEY)
      .then((raw) => (raw === null ? seedNotes() : (JSON.parse(raw) as Note[])))
      .catch(() => seedNotes())
      .then((list) => {
        if (!alive) return;
        setNotes(list);
        setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [initial]);

  useEffect(() => {
    if (!loaded || initial !== undefined) return;
    AsyncStorage.setItem(SAMPLE_KEY, JSON.stringify(notes)).catch(() => {
      // Storage full or unavailable: the notes stay in memory for this session.
    });
  }, [notes, loaded, initial]);

  const getNote = useCallback((id: string) => ref.current.find((n) => n.id === id), []);

  const createNote = useCallback((content: string, recording?: Recording) => {
    const now = Date.now();
    const note: Note = { id: newId(), content, createdAt: now, updatedAt: now, pinned: false, recording };
    setNotes((list) => [note, ...list]);
    return note.id;
  }, []);

  const updateNote = useCallback((id: string, content: string) => {
    setNotes((list) => list.map((n) => (n.id === id && n.content !== content ? { ...n, content, updatedAt: Date.now() } : n)));
  }, []);

  const restoreNote = useCallback((note: Note) => {
    const pending = pendingFiles.current.get(note.id);
    if (pending) {
      clearTimeout(pending);
      pendingFiles.current.delete(note.id);
    }
    setNotes((list) => (list.some((n) => n.id === note.id) ? list.map((n) => (n.id === note.id ? note : n)) : [note, ...list]));
  }, []);

  const deleteNote = useCallback((id: string, options?: { fileGraceMs?: number }) => {
    const note = ref.current.find((n) => n.id === id);
    const grace = options?.fileGraceMs ?? 0;
    if (grace > 0 && note?.recording) {
      pendingFiles.current.set(id, setTimeout(() => {
        pendingFiles.current.delete(id);
        deleteRecordingFile(note);
      }, grace));
    } else {
      deleteRecordingFile(note);
    }
    setNotes((list) => list.filter((n) => n.id !== id));
  }, []);

  const api = useMemo<NotesApi>(
    () => ({
      space: "sample",
      live: true,
      recordingsFolder: SAMPLE_RECORDINGS,
      notes,
      loaded,
      pending: 0,
      accountMismatch: false,
      canDelete: () => true,
      refresh: async () => {},
      getNote,
      createNote,
      updateNote,
      restoreNote,
      deleteNote,
    }),
    [notes, loaded, getNote, createNote, updateNote, restoreNote, deleteNote],
  );
  return <NotesContext.Provider value={api}>{children}</NotesContext.Provider>;
}

export function useNotes(): NotesApi {
  const api = useContext(NotesContext);
  if (!api) throw new Error("useNotes needs a NotesProvider");
  return api;
}
