import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions, type TextInputInstance,
} from "react-native";
import type { SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ModeLine } from "@/components/ModeLine";
import { RoundButton } from "@/components/RoundButton";
import { SearchField } from "@/components/SearchField";
import { SwipeRow } from "@/components/SwipeRow";
import { TagChipRow } from "@/components/TagChipRow";
import { TaskListChips } from "@/components/TaskListChips";
import {
  EMPTY_FILTER, backspace, completePartial, isFilterEmpty, partialTag, removeTag, setText, startTag, toggleTag,
} from "@/domain/filter";
import { inheritedContent } from "@/domain/notes";
import { filterTerms, visibleNotes } from "@/domain/query";
import { tagGroups } from "@/domain/suggest";
import { extractTags, isArchived } from "@/domain/tags";
import { TASK_CYCLE, activeTaskList, nextTaskList, showTaskList, taskModeText } from "@/domain/taskMode";
import { useFilter } from "@/store/filter";
import { useAccount, type AccountState } from "@/store/account";
import { useNoteActions } from "@/store/noteActions";
import { useNotes } from "@/store/notes";
import { fonts, useTheme } from "@/ui/theme";

/**
 * Bottom bar sizes (spec §4.5, fit). Below 400 points wide (iPhone SE, mini, and the 6.1" models) the
 * `#` and Tasks buttons draw at 40 with a bigger touch area, the mic at 56, and the gaps shrink, so the
 * search field still shows a tag chip such as #task-today in full.
 */
function barSizes(width: number) {
  return width < 400
    ? { side: 40, sideSlop: 3, pencil: 44, mic: 56, gap: 6, pad: 10 }
    : { side: 44, sideSlop: 0, pencil: 44, mic: 60, gap: 8, pad: 12 };
}

/** The time, refreshed every `everyMs`, for "5m"-style labels. */
function useNow(everyMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

/** The mode line with no search (spec §3.5): which notes these are and how many. */
export function spaceText(
  space: "sample" | "account",
  state: AccountState,
  mismatch: boolean,
  notes: string,
  pending: number,
): string {
  if (space === "sample") return `sample notes on this phone · ${notes}`;
  if (mismatch) return "a different account · nothing is sent · sign out to clear";
  if (state === "ended") return `sign-in ended · ${notes} on this phone`;
  return `your notes · ${notes}${pending > 0 ? ` · ${pending} to send` : ""}`;
}

export default function Home() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { notes, loaded, createNote, space, pending, accountMismatch, refresh, canDelete } = useNotes();
  const account = useAccount();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };
  const { filter, setFilter } = useFilter();
  const [focused, setFocused] = useState(false);
  const input = useRef<TextInputInstance>(null);
  const now = useNow(60_000);
  const bar = barSizes(useWindowDimensions().width);

  const active = useMemo(() => notes.filter((n) => !isArchived(n)), [notes]);
  const usage = useMemo(() => extractTags(active), [active]);
  const visible = useMemo(() => visibleNotes(notes, filter), [notes, filter]);
  const partial = partialTag(filter.text);
  const taskList = activeTaskList(filter.tags);

  // Chip row (spec §4.1, §4.3, §4.5): suggestions while a tag is typed, else the task lists while one
  // shows, else every tag.
  const groups = tagGroups(usage, partial, partial !== null ? filter.tags : [], { archived: active.length < notes.length });
  const onChip = (tag: string) => setFilter((f) => (partialTag(f.text) !== null ? completePartial(f, tag) : toggleTag(f, tag)));
  const taskCounts = useMemo(
    () => (taskList ? TASK_CYCLE.map((list) => ({ list, count: visibleNotes(notes, showTaskList(filter, list)).length })) : []),
    [taskList, notes, filter],
  );
  const pickTag = () => {
    setFilter((f) => startTag(f));
    input.current?.focus();
  };

  const openNote = useCallback((id: string) => router.push({ pathname: "/note/[id]", params: { id } }), []);
  const actions = useNoteActions();
  // One row's buttons at a time: opening another, or scrolling, closes them.
  const openRow = useRef<SwipeableMethods | null>(null);
  const closeRow = useCallback(() => {
    openRow.current?.close();
    openRow.current = null;
  }, []);
  const onRowOpen = useCallback((row: SwipeableMethods) => {
    if (openRow.current !== row) openRow.current?.close();
    openRow.current = row;
  }, []);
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
      : taskList
        ? taskModeText(taskList, visible.length)
        : terms.length === 0
        ? spaceText(space, account.state, accountMismatch, count(active.length), pending)
        : `${terms.length > 1 ? "all of " : ""}${terms.join(" ")} · ${count(visible.length)}`;

  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={[styles.wordmark, { color: c.text }]} accessibilityRole="header">
          note<Text style={{ color: c.accentText }}>_</Text>dude
        </Text>
        {space === "sample" ? <Text style={[styles.space, { color: c.text2 }]}>sample notes</Text> : null}
        <View style={styles.headerEnd}>
          {account.state === "signedIn" ? (
            <RoundButton icon="person-outline" label="Account" hint="Shows your account and Sign out" onPress={() => router.push("/account")} size={36} testID="account" />
          ) : account.state === "ended" ? (
            <RoundButton icon="person-outline" label="Account: sign-in ended" hint="Sign in again or sign out" onPress={() => router.push("/account")} size={36} selected testID="account" />
          ) : account.state === "signedOut" ? (
            <Pressable
              onPress={() => void account.signIn()}
              disabled={account.busy}
              accessibilityRole="button"
              accessibilityHint="Opens the notedude sign-in page, then shows your notes"
              hitSlop={10}
              testID="sign-in"
            >
              <Text style={[styles.signIn, { color: c.accentText }]}>{account.busy ? "Signing in…" : "Sign in"}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <FlatList
        data={visible}
        keyExtractor={(n) => n.id}
        renderItem={({ item }) => (
          <SwipeRow note={item} now={now} canDelete={canDelete(item.id)} actions={actions} onPress={openNote} onOpen={onRowOpen} />
        )}
        onScrollBeginDrag={closeRow}
        {...(space === "account" && account.state === "signedIn" ? { refreshing, onRefresh } : {})}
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
          {partial === null && taskList ? (
            <TaskListChips
              lists={taskCounts}
              active={taskList}
              onPick={(list) => setFilter((f) => showTaskList(f, list))}
            />
          ) : (
            <TagChipRow
              tags={groups.tags}
              recentCount={groups.recentCount}
              picked={partial !== null ? [] : filter.tags}
              onPress={onChip}
              emptyLabel={partial !== null ? "no tag like that yet" : "no tags yet"}
            />
          )}
          <View style={[styles.bar, { gap: bar.gap, paddingHorizontal: bar.pad }]}>
            <RoundButton
              glyph="#"
              label="Pick a tag"
              hint="Types # in the search field and shows every tag"
              onPress={pickTag}
              size={bar.side}
              hitSlop={bar.sideSlop}
              testID="pick-tag"
            />
            <RoundButton
              icon="checkbox-outline"
              label="Tasks"
              hint="Shows today, then todo, then backlog, then closes"
              onPress={() => setFilter((f) => nextTaskList(f))}
              selected={taskList !== undefined}
              size={bar.side}
              hitSlop={bar.sideSlop}
              testID="tasks"
            />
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
                <RoundButton icon="create-outline" label="New note" onPress={newNote} size={bar.pencil} testID="new-note" />
                <RoundButton icon="mic" label="Record a voice note" onPress={() => router.push("/record")} size={bar.mic} filled testID="record" />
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
  header: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 8, flexDirection: "row", alignItems: "baseline", gap: 10, minHeight: 52 },
  space: { fontFamily: fonts.mono, fontSize: 13 },
  headerEnd: { marginLeft: "auto", alignSelf: "center" },
  signIn: { fontSize: 17, fontWeight: "600" },
  wordmark: { fontFamily: fonts.monoMedium, fontSize: 22 },
  list: { flex: 1 },
  empty: { padding: 32, alignItems: "center", gap: 12 },
  emptyText: { fontSize: 16, textAlign: "center" },
  emptyAction: { fontSize: 16, fontWeight: "600" },
  bottom: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 10 },
  bar: { flexDirection: "row", alignItems: "center" },
  cancel: { minHeight: 44, justifyContent: "center", paddingHorizontal: 4 },
  cancelText: { fontSize: 16 },
});
