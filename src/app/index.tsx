import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View, type TextInputInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ModeLine } from "@/components/ModeLine";
import { NoteRow } from "@/components/NoteRow";
import { RoundButton } from "@/components/RoundButton";
import { SearchField } from "@/components/SearchField";
import { TagChipRow } from "@/components/TagChipRow";
import { EMPTY_FILTER, backspace, completePartial, isFilterEmpty, partialTag, removeTag, setText, toggleTag } from "@/domain/filter";
import { inheritedContent } from "@/domain/notes";
import { filterTerms, visibleNotes } from "@/domain/query";
import { suggestTags } from "@/domain/suggest";
import { extractTags, isArchived } from "@/domain/tags";
import { useFilter } from "@/store/filter";
import { useNotes } from "@/store/notes";
import { fonts, useTheme } from "@/ui/theme";

/** The time, refreshed every `everyMs`, for "5m"-style labels. */
function useNow(everyMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

export default function Home() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { notes, loaded, createNote } = useNotes();
  const { filter, setFilter } = useFilter();
  const [focused, setFocused] = useState(false);
  const input = useRef<TextInputInstance>(null);
  const now = useNow(60_000);

  const active = useMemo(() => notes.filter((n) => !isArchived(n)), [notes]);
  const usage = useMemo(() => extractTags(active), [active]);
  const visible = useMemo(() => visibleNotes(notes, filter), [notes, filter]);
  const partial = partialTag(filter.text);

  const chipTags = partial !== null ? suggestTags(usage, partial, filter.tags) : usage.map((u) => u.tag);
  const onChip = (tag: string) => setFilter((f) => (partialTag(f.text) !== null ? completePartial(f, tag) : toggleTag(f, tag)));

  const openNote = useCallback((id: string) => router.push({ pathname: "/note/[id]", params: { id } }), []);
  const newNote = () => {
    const id = createNote(inheritedContent(filter.tags));
    router.push({ pathname: "/note/[id]", params: { id, fresh: "1" } });
  };

  const empty = isFilterEmpty(filter);
  const terms = filterTerms(filter);
  const count = (n: number) => `${n} ${n === 1 ? "note" : "notes"}`;
  const mode = !loaded
    ? "loading…"
    : partial !== null
      ? `typing ${partial} · tap a tag, or a space keeps it`
      : terms.length === 0
        ? `on this phone · ${count(active.length)}`
        : `${terms.length > 1 ? "all of " : ""}${terms.join(" ")} · ${count(visible.length)}`;

  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={[styles.wordmark, { color: c.text }]} accessibilityRole="header">
          note<Text style={{ color: c.accentText }}>_</Text>dude
        </Text>
      </View>
      <FlatList
        data={visible}
        keyExtractor={(n) => n.id}
        renderItem={({ item }) => <NoteRow note={item} now={now} onPress={openNote} />}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        style={styles.list}
        testID="note-list"
        ListEmptyComponent={
          !loaded ? undefined : (
            <View style={styles.empty}>
              <Text style={[styles.emptyText, { color: c.text2 }]}>
                {empty ? "No notes yet. Tap the mic and talk, or the pencil to write." : "No note matches all of that."}
              </Text>
              {!empty ? (
                <Pressable onPress={() => setFilter(EMPTY_FILTER)} accessibilityRole="button" testID="empty-clear" hitSlop={10}>
                  <Text style={[styles.emptyAction, { color: c.accentText }]}>Clear the search</Text>
                </Pressable>
              ) : null}
            </View>
          )
        }
      />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View style={[styles.bottom, { borderTopColor: c.border, backgroundColor: c.bg }]}>
          <TagChipRow
            tags={chipTags}
            picked={partial !== null ? [] : filter.tags}
            onPress={onChip}
            onOpenAll={() => router.push("/tags")}
            emptyLabel={partial !== null ? "no tag like that yet" : "no tags yet"}
          />
          <View style={styles.bar}>
            <SearchField
              ref={input}
              filter={filter}
              onChangeText={(text) => setFilter((f) => setText(f, text))}
              onRemoveTag={(tag) => setFilter((f) => removeTag(f, tag))}
              onBackspaceEmpty={() => setFilter((f) => backspace(f))}
              onClear={() => setFilter(EMPTY_FILTER)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
            />
            {focused ? (
              <Pressable onPress={() => input.current?.blur()} accessibilityRole="button" testID="search-cancel" style={styles.cancel}>
                <Text style={[styles.cancelText, { color: c.accentText }]}>Cancel</Text>
              </Pressable>
            ) : (
              <>
                <RoundButton icon="create-outline" label="New note" onPress={newNote} testID="new-note" />
                <RoundButton icon="mic" label="Record a voice note" onPress={() => router.push("/record")} size={60} filled testID="record" />
              </>
            )}
          </View>
          <View style={{ paddingBottom: focused ? 4 : Math.max(insets.bottom - 8, 4) }}>
            <ModeLine text={mode} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 8 },
  wordmark: { fontFamily: fonts.monoMedium, fontSize: 22 },
  list: { flex: 1 },
  empty: { padding: 32, alignItems: "center", gap: 12 },
  emptyText: { fontSize: 16, textAlign: "center" },
  emptyAction: { fontSize: 16, fontWeight: "600" },
  bottom: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 10 },
  bar: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16 },
  cancel: { minHeight: 44, justifyContent: "center", paddingHorizontal: 4 },
  cancelText: { fontSize: 16 },
});
