import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import type { TagUsage } from "@/domain/types";
import { fonts, useTheme } from "@/ui/theme";

interface Props {
  readonly usage: readonly TagUsage[];
  readonly initialPicked: readonly string[];
  /** How many notes the list would show with these tags picked. */
  readonly countFor: (picked: readonly string[]) => number;
  readonly onApply: (picked: string[]) => void;
}

/** All tags with a filter box and checkmarks; pick several, then "Show N notes". */
export function TagSheetView({ usage, initialPicked, countFor, onApply }: Props) {
  const c = useTheme();
  const [picked, setPicked] = useState<string[]>([...initialPicked]);
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const q = query.replace(/^#/, "").trim().toLowerCase();
    return q ? usage.filter((u) => u.tag.slice(1).includes(q)) : usage;
  }, [usage, query]);

  const count = countFor(picked);
  const toggle = (tag: string) =>
    setPicked((list) => (list.includes(tag) ? list.filter((t) => t !== tag) : [...list, tag]));

  return (
    <View style={[styles.sheet, { backgroundColor: c.bg }]}>
      <View style={styles.top}>
        <Text style={[styles.heading, { color: c.text }]}>Tags</Text>
        <Pressable
          onPress={() => setPicked([])}
          disabled={picked.length === 0}
          accessibilityRole="button"
          accessibilityLabel="Clear picked tags"
          testID="sheet-clear"
          hitSlop={10}
        >
          <Text style={[styles.clear, { color: picked.length ? c.accentText : c.text3 }]}>Clear</Text>
        </Pressable>
      </View>
      <View style={[styles.filter, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Ionicons name="search" size={16} color={c.text3} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Filter tags"
          placeholderTextColor={c.text3}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Filter tags"
          testID="sheet-filter"
          style={[styles.filterInput, { color: c.text }]}
        />
      </View>
      <FlatList
        data={rows}
        keyExtractor={(u) => u.tag}
        keyboardShouldPersistTaps="handled"
        style={styles.list}
        ListEmptyComponent={<Text style={[styles.empty, { color: c.text3 }]}>No tag matches “{query}”</Text>}
        renderItem={({ item }) => {
          const on = picked.includes(item.tag);
          return (
            <Pressable
              onPress={() => toggle(item.tag)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${item.tag}, ${item.count} ${item.count === 1 ? "note" : "notes"}`}
              testID={`sheet-row-${item.tag}`}
              style={({ pressed }) => [styles.row, { borderBottomColor: c.border }, pressed && { backgroundColor: c.surface }]}
            >
              <Text style={[styles.tag, { color: on ? c.accentText : c.text }]}>{item.tag}</Text>
              <Text style={[styles.count, { color: c.text3 }]}>{item.count}</Text>
              <View style={[styles.check, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accent : "transparent" }]}>
                {on ? <Ionicons name="checkmark" size={16} color={c.onAccent} /> : null}
              </View>
            </Pressable>
          );
        }}
      />
      <Pressable
        onPress={() => onApply(picked)}
        accessibilityRole="button"
        testID="sheet-apply"
        style={({ pressed }) => [styles.apply, { backgroundColor: c.accent }, pressed && { opacity: 0.8 }]}
      >
        <Text style={[styles.applyText, { color: c.onAccent }]}>
          {picked.length === 0 ? "Show all notes" : `Show ${count} ${count === 1 ? "note" : "notes"}`}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, paddingTop: 20, paddingBottom: 24 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, marginBottom: 12 },
  heading: { fontSize: 20, fontWeight: "700" },
  clear: { fontSize: 16 },
  filter: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 16, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, minHeight: 44 },
  filterInput: { flex: 1, fontSize: 16, paddingVertical: 8 },
  list: { flex: 1, marginTop: 8 },
  row: { flexDirection: "row", alignItems: "center", minHeight: 52, paddingHorizontal: 20, borderBottomWidth: StyleSheet.hairlineWidth, gap: 12 },
  tag: { flex: 1, fontFamily: fonts.mono, fontSize: 15 },
  count: { fontFamily: fonts.mono, fontSize: 13 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  empty: { fontFamily: fonts.mono, fontSize: 13, padding: 20 },
  apply: { marginHorizontal: 16, marginTop: 12, minHeight: 50, borderRadius: 25, alignItems: "center", justifyContent: "center" },
  applyText: { fontSize: 17, fontWeight: "600" },
});
