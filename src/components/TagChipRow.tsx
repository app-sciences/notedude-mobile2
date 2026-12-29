import { ScrollView, StyleSheet, Text, View } from "react-native";

import { Chip } from "@/components/Chip";
import { fonts, useTheme } from "@/ui/theme";

interface Props {
  /** Tags in display order. */
  readonly tags: readonly string[];
  /** How many of `tags` are the recent group; a divider follows them when more tags come after. */
  readonly recentCount?: number;
  /** Tags currently picked (shown filled). */
  readonly picked: readonly string[];
  readonly onPress: (tag: string) => void;
  /** Shown instead of the tags when there are none to show. */
  readonly emptyLabel?: string;
}

/** A horizontally scrolling row of tag chips: recent tags, a thin divider, then the rest (spec §4.1). */
export function TagChipRow({ tags, recentCount = 0, picked, onPress, emptyLabel }: Props) {
  const c = useTheme();
  const divider = recentCount > 0 && recentCount < tags.length;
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
      {tags.map((tag, i) => (
        <View key={tag} style={styles.item}>
          {divider && i === recentCount ? (
            <View style={[styles.divider, { backgroundColor: c.border }]} testID="chip-divider" />
          ) : null}
          <Chip label={tag} selected={picked.includes(tag)} onPress={() => onPress(tag)} testID={`chip-${tag}`} />
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: 12, gap: 8, alignItems: "center", minHeight: 36 },
  item: { flexDirection: "row", alignItems: "center", gap: 8 },
  divider: { width: StyleSheet.hairlineWidth * 2, height: 22, marginHorizontal: 2 },
  empty: { fontFamily: fonts.mono, fontSize: 13, paddingVertical: 8 },
});
