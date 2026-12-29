import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { fonts, useTheme } from "@/ui/theme";

interface Props {
  /** True when the cursor is right after `#` + letters: the tags are completions. */
  readonly completing: boolean;
  readonly tags: readonly string[];
  readonly onPickTag: (tag: string) => void;
  readonly onHash: () => void;
}

/** The bar above the keyboard in a note: a `#` key and recent tags, or completions while typing a tag. */
export function NoteTagBar({ completing, tags, onPickTag, onHash }: Props) {
  const c = useTheme();
  return (
    <View style={[styles.bar, { backgroundColor: c.surface, borderTopColor: c.border }]} testID="note-tag-bar">
      {completing ? null : (
        <Pressable
          onPress={onHash}
          accessibilityRole="button"
          accessibilityLabel="Type a tag"
          testID="bar-hash"
          style={({ pressed }) => [styles.hash, { borderColor: c.border }, pressed && styles.pressed]}
        >
          <Text style={[styles.hashText, { color: c.text }]}>#</Text>
        </Pressable>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={styles.tags}>
        {tags.length === 0 && completing ? (
          <Text style={[styles.none, { color: c.text3 }]}>new tag</Text>
        ) : null}
        {tags.map((tag) => (
          <Pressable
            key={tag}
            onPress={() => onPickTag(tag)}
            accessibilityRole="button"
            accessibilityLabel={completing ? `Complete ${tag}` : `Add ${tag}`}
            testID={`bar-tag-${tag}`}
            style={({ pressed }) => [styles.tag, { backgroundColor: completing ? c.accentBg : c.surface2 }, pressed && styles.pressed]}
          >
            <Text style={[styles.tagText, { color: completing ? c.accentText : c.text2 }]}>{tag}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", minHeight: 48, borderTopWidth: StyleSheet.hairlineWidth, paddingLeft: 8 },
  hash: { width: 44, height: 36, borderRadius: 10, borderWidth: 1, alignItems: "center", justifyContent: "center", marginRight: 4 },
  hashText: { fontFamily: fonts.monoMedium, fontSize: 18 },
  tags: { gap: 8, alignItems: "center", paddingHorizontal: 8 },
  tag: { minHeight: 34, paddingHorizontal: 12, borderRadius: 17, justifyContent: "center" },
  tagText: { fontFamily: fonts.mono, fontSize: 14 },
  none: { fontFamily: fonts.mono, fontSize: 13 },
  pressed: { opacity: 0.6 },
});
