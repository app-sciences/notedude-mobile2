// What a swipe on a row does (spec §4.6). Every action puts a message with undo in the mode line.
import { useMemo } from "react";

import { noteTitle } from "@/domain/notes";
import { ARCHIVED_TAG, appendTag, isArchived, stripTag } from "@/domain/tags";
import type { TaskList } from "@/domain/taskLists";
import { DONE_LIST, moveToList } from "@/domain/taskMove";
import type { Note } from "@/domain/types";

import { useNotes } from "./notes";
import { useStatus } from "./status";

const UNDO_MS = 6000;

export interface NoteActions {
  /** Archives, or brings back a note that is archived. */
  toggleArchived(note: Note): void;
  /** Deletes the note, or says why it can't. */
  remove(note: Note): void;
  move(note: Note, list: TaskList): void;
}

export function useNoteActions(): NoteActions {
  const { updateNote, deleteNote, restoreNote, canDelete } = useNotes();
  const { show } = useStatus();
  return useMemo(() => {
    const say = (verb: string, note: Note) =>
      show({ message: `${verb} “${noteTitle(note.content, !!note.recording)}”`, undo: () => restoreNote(note) }, UNDO_MS);
    return {
      toggleArchived(note) {
        const archived = isArchived(note);
        let next = archived ? note.content : appendTag(note.content, ARCHIVED_TAG);
        if (archived) while (isArchived({ content: next })) next = stripTag(next, ARCHIVED_TAG);
        updateNote(note.id, next);
        say(archived ? "unarchived" : "archived", note);
      },
      remove(note) {
        if (!canDelete(note.id)) {
          show({ message: "can’t delete from the phone yet · archive it instead" }, UNDO_MS);
          return;
        }
        deleteNote(note.id, { fileGraceMs: UNDO_MS + 1000 });
        say("deleted", note);
      },
      move(note, list) {
        updateNote(note.id, moveToList(note.content, list));
        say(list === DONE_LIST ? "done:" : `moved to ${list.name}:`, note);
      },
    };
  }, [updateNote, deleteNote, restoreNote, canDelete, show]);
}
