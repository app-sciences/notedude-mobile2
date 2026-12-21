import { Pressable, ScrollView, StyleSheet, Text } from "react-native";

import { fonts, useTheme } from "@/ui/theme";

interface Props {
  /** Tags in display order. */
  readonly tags: readonly string[];
  /** Tags currently picked (shown filled). */
  readonly picked: readonly string[];
  readonly onPress: (tag: string) => void;
  /** Opens the tag sheet with every tag. */
  readonly onOpenAll: () => void;
  /** Shown instead of the tags when there are none to show. */
  readonly emptyLabel?: string;
}

/** A horizontally scrolling row of tag chips with a `#` chip at the end for all tags. */
export function TagChipRow({ tags, picked, onPress, onOpenAll, emptyLabel }: Props) {
  const c = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="always"
      contentContainerStyle={styles.row}
      testID="tag-chip-row"
    >
      {tags.length === 0 && emptyLabel ? (
        <Text style={[styles.empty, { color: c.text3 }]}>{emptyLabel}</Text>
      ) : null}
      {tags.map((tag) => {
        const on = picked.includes(tag);
        return (
          <Pressable
            key={tag}
            onPress={() => onPress(tag)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={on ? `${tag}, picked` : tag}
            testID={`chip-${tag}`}
            style={({ pressed }) => [
              styles.chip,
              { backgroundColor: on ? c.accentBg : c.surface, borderColor: on ? c.accent : c.border },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.label, { color: on ? c.accentText : c.text2 }]}>{tag}</Text>
          </Pressable>
        );
      })}
      <Pressable
        onPress={onOpenAll}
        accessibilityRole="button"
        accessibilityLabel="All tags"
        testID="chip-all-tags"
        style={({ pressed }) => [styles.chip, styles.hash, { borderColor: c.border }, pressed && styles.pressed]}
      >
        <Text style={[styles.label, styles.hashLabel, { color: c.text }]}>#</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: 16, gap: 8, alignItems: "center" },
  chip: { minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, justifyContent: "center" },
  hash: { minWidth: 44, alignItems: "center", backgroundColor: "transparent" },
  label: { fontFamily: fonts.mono, fontSize: 13 },
  hashLabel: { fontFamily: fonts.monoMedium, fontSize: 16 },
  empty: { fontFamily: fonts.mono, fontSize: 13, paddingVertical: 8 },
  pressed: { opacity: 0.6 },
});
