// The Firestore note document, exactly as the web app writes it (notedude2 src/lib/notes.ts) and as
// its security rules allow it (notedude2 firestore.rules): any other field makes the write fail.
import type { CloudNote } from "./types";

/** The rules' cap on `content`. */
export const MAX_NOTE_LENGTH = 100_000;

export function newNoteDoc<T>(note: { content: string; createdAt: number }, serverTime: T) {
  return { content: note.content, pinned: false, tagPinned: false, createdAt: note.createdAt, updatedAt: serverTime };
}

/** An edit writes only these fields, so it never undoes a pin made elsewhere meanwhile. */
export function editedFields<T>(content: string, serverTime: T) {
  return { content, updatedAt: serverTime };
}

/** Notes hold times as milliseconds or as a Firestore timestamp, depending on who wrote them. */
function millis(value: unknown): number {
  if (typeof value === "number") return value;
  const toMillis = (value as { toMillis?: unknown } | null | undefined)?.toMillis;
  return typeof toMillis === "function" ? (toMillis.call(value) as number) : 0;
}

export function readNoteDoc(id: string, data: Record<string, unknown>, waiting: boolean): CloudNote {
  return {
    id,
    content: typeof data.content === "string" ? data.content : "",
    pinned: data.pinned === true,
    createdAt: millis(data.createdAt),
    updatedAt: millis(data.updatedAt),
    waiting,
  };
}
