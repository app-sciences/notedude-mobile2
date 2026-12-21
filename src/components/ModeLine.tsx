import { Pressable, StyleSheet, Text, View } from "react-native";

import { useStatus } from "@/store/status";
import { fonts, useTheme } from "@/ui/theme";

/** One quiet line for state. A flash message (with Undo) takes its place for a few seconds. */
export function ModeLine({ text }: { text: string }) {
  const c = useTheme();
  const { flash, clear } = useStatus();
  return (
    <View style={styles.line} testID="mode-line">
      <View style={[styles.dot, { backgroundColor: flash ? c.accent : c.ok }]} />
      <Text numberOfLines={1} style={[styles.text, { color: c.text3 }]}>{flash ? flash.message : text}</Text>
      {flash?.undo ? (
        <Pressable
          onPress={() => {
            flash.undo?.();
            clear();
          }}
          accessibilityRole="button"
          accessibilityLabel="Undo"
          testID="mode-undo"
          hitSlop={12}
        >
          <Text style={[styles.undo, { color: c.accentText }]}>undo</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 20, minHeight: 28 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  text: { flex: 1, fontFamily: fonts.mono, fontSize: 12 },
  undo: { fontFamily: fonts.monoMedium, fontSize: 13, paddingHorizontal: 4 },
});
