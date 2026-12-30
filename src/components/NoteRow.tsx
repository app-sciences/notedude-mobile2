import { Ionicons } from "@expo/vector-icons";
import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { formatDuration, formatWhen, noteSnippet, noteTitle } from "@/domain/notes";
import { extractTagNames } from "@/domain/tags";
import type { Note } from "@/domain/types";
import { fonts, useTheme } from "@/ui/theme";

interface Props {
  readonly note: Note;
  readonly now: number;
  readonly onPress: (id: string) => void;
  /** The swipe actions, for screen readers (spec §4.6). */
  readonly actions?: readonly { readonly name: string; readonly label: string; readonly run: () => void }[];
}

export const NoteRow = memo(function NoteRow({ note, now, onPress, actions = [] }: Props) {
  const c = useTheme();
  const title = noteTitle(note.content, !!note.recording);
  // Leave tag-only lines out of the snippet: the tags have their own place in the meta line.
  const snippet = noteSnippet(note.content.replace(/^\s*(#[\w-]+\s*)+$/gm, ""));
  const tags = extractTagNames(note.content);
  return (
    <Pressable
      onPress={() => onPress(note.id)}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityActions={actions.map(({ name, label }) => ({ name, label }))}
      onAccessibilityAction={(e) => actions.find((a) => a.name === e.nativeEvent.actionName)?.run()}
      testID={`note-${note.id}`}
      style={({ pressed }) => [styles.row, { backgroundColor: c.bg, borderBottomColor: c.border }, pressed && { backgroundColor: c.surface }]}
    >
      <View style={styles.titleLine}>
        {note.pinned ? <Ionicons name="pin" size={14} color={c.accentText} style={styles.pin} /> : null}
        <Text numberOfLines={1} style={[styles.title, { color: c.text }]}>{title}</Text>
      </View>
      {snippet ? <Text numberOfLines={1} style={[styles.snippet, { color: c.text2 }]}>{snippet}</Text> : null}
      <View style={styles.meta}>
        {note.recording ? (
          <View style={styles.audio}>
            <Ionicons name="mic" size={12} color={c.text3} />
            <Text style={[styles.metaText, { color: c.text3 }]}>{formatDuration(note.recording.durationMs)}</Text>
          </View>
        ) : null}
        <Text style={[styles.metaText, { color: c.text3 }]}>{formatWhen(note.updatedAt, now)}</Text>
        <Text numberOfLines={1} style={[styles.metaText, styles.tags, { color: c.accentText }]}>{tags.join(" ")}</Text>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: { paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, gap: 3 },
  titleLine: { flexDirection: "row", alignItems: "center" },
  pin: { marginRight: 6 },
  title: { fontSize: 17, fontWeight: "600", flexShrink: 1 },
  snippet: { fontSize: 15 },
  meta: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2 },
  audio: { flexDirection: "row", alignItems: "center", gap: 3 },
  metaText: { fontFamily: fonts.mono, fontSize: 12 },
  tags: { flexShrink: 1 },
});
