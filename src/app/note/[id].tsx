import { Ionicons } from "@expo/vector-icons";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Alert, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { AudioPlayerCard } from "@/components/AudioPlayerCard";
import { confirmDelete } from "@/components/confirmDelete";
import { ListenView } from "@/components/ListenView";
import { NoteTagBar } from "@/components/NoteTagBar";
import { completeTagAt, insertAtCaret, partialTagAt, type Edit } from "@/domain/editor";
import { isBlankNote, noteTitle } from "@/domain/notes";
import { suggestTags } from "@/domain/suggest";
import { ARCHIVED_TAG, appendTag, extractTagNames, extractTags, isArchived, stripTag } from "@/domain/tags";
import type { Note } from "@/domain/types";
import { wordIndexAt } from "@/domain/words";
import { useNotes } from "@/store/notes";
import { useRecordingPlayer } from "@/store/player";
import { useStatus } from "@/store/status";
import { fonts, useTheme } from "@/ui/theme";

const SAVE_DELAY_MS = 300;
const UNDO_MS = 6000;

export default function NoteScreen() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const { notes, updateNote, deleteNote, restoreNote, canDelete } = useNotes();
  const note = notes.find((n) => n.id === id);
  // Removed (archived, deleted, or blank on leave): nothing left to show.
  if (!note) return <Gone />;
  return (
    <NoteEditor
      key={note.id}
      note={note}
      fresh={fresh === "1"}
      allNotes={notes}
      updateNote={updateNote}
      deleteNote={deleteNote}
      canDelete={canDelete(note.id)}
      restoreNote={restoreNote}
    />
  );
}

function Gone() {
  const c = useTheme();
  return (
    <View style={[styles.gone, { backgroundColor: c.bg }]}>
      <Text style={{ color: c.text2 }}>This note isn’t here any more.</Text>
    </View>
  );
}

interface EditorProps {
  readonly note: Note;
  readonly fresh: boolean;
  readonly allNotes: readonly Note[];
  readonly updateNote: (id: string, content: string) => void;
  readonly deleteNote: (id: string, options?: { fileGraceMs?: number }) => void;
  readonly restoreNote: (note: Note) => void;
  /** Whether the note can be deleted here (spec §3.5). */
  readonly canDelete: boolean;
}

function NoteEditor({ note, fresh, allNotes, updateNote, deleteNote, restoreNote, canDelete }: EditorProps) {
  const c = useTheme();
  const headerHeight = useHeaderHeight();
  const { show } = useStatus();
  const [text, setText] = useState(note.content);
  const [caret, setCaret] = useState(0);
  const [selection, setSelection] = useState<{ start: number; end: number } | undefined>(
    fresh ? { start: 0, end: 0 } : undefined,
  );
  const [editing, setEditing] = useState(false);
  const textRef = useRef(text);
  const leaving = useRef<"stay" | "archived" | "deleted">("stay");
  const player = useRecordingPlayer(note.recording);
  const words = note.recording?.words;
  const listening = player.playing && !!words?.length;

  // The text the note had when this screen last read or saved it. Only typing makes the two differ, so
  // a note left alone is never written back over a change made elsewhere meanwhile.
  const known = useRef(note.content);
  const save = (next: string) => {
    if (next === known.current) return;
    known.current = next;
    updateNote(note.id, next);
  };
  const saveRef = useRef(save);
  // Leaving a blank new note drops it, but nothing is deleted from the account without asking.
  const inAccount = useRef(false);
  useLayoutEffect(() => {
    inAccount.current = note.remoteId !== undefined;
    saveRef.current = save;
  });

  // The note changed elsewhere: show that, unless something typed here is still to be saved.
  useEffect(() => {
    if (note.content === known.current) return;
    const untouched = textRef.current === known.current;
    known.current = note.content;
    if (untouched) setText(note.content);
  }, [note.content]);

  // Save shortly after typing stops, and once more when leaving.
  useEffect(() => {
    textRef.current = text;
    const t = setTimeout(() => saveRef.current(text), SAVE_DELAY_MS);
    return () => clearTimeout(t);
  }, [text]);

  useEffect(
    () => () => {
      if (leaving.current !== "stay") return;
      if (fresh && !inAccount.current && isBlankNote(textRef.current, !!note.recording)) deleteNote(note.id);
      else saveRef.current(textRef.current);
    },
    // Runs on leave only; the refs carry the latest text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const usage = useMemo(() => extractTags(allNotes.filter((n) => !isArchived(n))), [allNotes]);
  const partial = partialTagAt(text, caret);
  const inNote = extractTagNames(text);
  const barTags = partial
    ? suggestTags(usage, partial.query, inNote, 12)
    : usage.map((u) => u.tag).filter((t) => !inNote.includes(t)).slice(0, 12);

  const apply = (edit: Edit) => {
    setText(edit.text);
    setCaret(edit.caret);
    setSelection({ start: edit.caret, end: edit.caret });
  };

  const snapshot = (): Note => ({ ...note, content: textRef.current });

  const archive = () => {
    const before = snapshot();
    const archived = appendTag(textRef.current, ARCHIVED_TAG);
    leaving.current = "archived";
    setText(archived);
    save(archived);
    show({ message: `archived “${noteTitle(before.content, !!note.recording)}”`, undo: () => restoreNote(before) }, UNDO_MS);
    router.back();
  };

  const unarchive = () => {
    let next = textRef.current;
    while (isArchived({ content: next })) next = stripTag(next, ARCHIVED_TAG);
    setText(next);
    save(next);
  };

  const remove = () => {
    const before = snapshot();
    leaving.current = "deleted";
    deleteNote(note.id, { fileGraceMs: UNDO_MS + 1000 });
    show({ message: `deleted “${noteTitle(before.content, !!note.recording)}”`, undo: () => restoreNote(before) }, UNDO_MS);
    router.back();
  };

  const openMenu = () => {
    Keyboard.dismiss();
    const archivedNow = isArchived({ content: textRef.current });
    Alert.alert(noteTitle(textRef.current, !!note.recording), undefined, [
      archivedNow ? { text: "Unarchive", onPress: unarchive } : { text: "Archive", onPress: archive },
      ...(canDelete ? [{ text: "Delete", style: "destructive" as const, onPress: () => confirmDelete(noteTitle(textRef.current, !!note.recording), remove) }] : []),
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const togglePlay = () => {
    Keyboard.dismiss();
    player.toggle();
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable onPress={openMenu} accessibilityRole="button" accessibilityLabel="Note actions" testID="note-menu" hitSlop={12}>
              <Ionicons name="ellipsis-horizontal" size={22} color={c.accentText} />
            </Pressable>
          ),
        }}
      />
      <KeyboardAvoidingView
        style={[styles.screen, { backgroundColor: c.bg }]}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={headerHeight}
      >
        {note.recording ? (
          <AudioPlayerCard
            playing={player.playing}
            currentMs={player.currentMs}
            durationMs={player.durationMs}
            rate={player.rate}
            onToggle={togglePlay}
            onSeekFraction={player.seekFraction}
            onCycleRate={player.cycleRate}
          />
        ) : null}
        {listening && words ? (
          <ListenView
            words={words}
            current={wordIndexAt(words, player.currentMs)}
            onWordPress={(i) => player.seekMs(words[i].startMs)}
          />
        ) : (
          <TextInput
            value={text}
            onChangeText={(next) => {
              setCaret((at) => Math.max(0, at + next.length - text.length));
              setText(next);
            }}
            selection={selection}
            onSelectionChange={(e) => {
              setCaret(e.nativeEvent.selection.end);
              if (selection) setSelection(undefined);
            }}
            onFocus={() => setEditing(true)}
            onBlur={() => setEditing(false)}
            autoFocus={fresh}
            multiline
            scrollEnabled
            textAlignVertical="top"
            placeholder={note.recording ? "Type what it’s about, or just keep the recording." : "Write something. #tags work here too."}
            placeholderTextColor={c.text3}
            accessibilityLabel="Note text"
            testID="note-input"
            style={[styles.input, { color: c.text }]}
          />
        )}
        {editing && !listening ? (
          <NoteTagBar
            completing={partial !== null}
            tags={barTags}
            onPickTag={(tag) => apply(partial ? completeTagAt(text, caret, tag) : insertAtCaret(text, caret, tag))}
            onHash={() => apply(insertAtCaret(text, caret, "#"))}
          />
        ) : (
          <Text style={[styles.foot, { color: c.text3 }]} testID="note-foot">
            {listening ? "pause to edit · your note stays as you wrote it" : "saved on this phone"}
          </Text>
        )}
      </KeyboardAvoidingView>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  gone: { flex: 1, alignItems: "center", justifyContent: "center" },
  input: { flex: 1, fontSize: 18, lineHeight: 26, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12 },
  foot: { fontFamily: fonts.mono, fontSize: 12, paddingHorizontal: 20, paddingVertical: 10 },
});
