import { Ionicons } from "@expo/vector-icons";
import { Fragment } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useStatus } from "@/store/status";
import { fonts, useTheme } from "@/ui/theme";

/** Stands for the Tasks button in mode line text; drawn as the button's own icon. */
export const TASKS_MARK = "☑";

/** One quiet line for state. A flash message (with Undo) takes its place for a few seconds. */
export function ModeLine({ text }: { text: string }) {
  const c = useTheme();
  const { flash, clear } = useStatus();
  const shown = flash ? flash.message : text;
  const parts = shown.split(TASKS_MARK);
  return (
    <View style={styles.line} testID="mode-line">
      <View style={[styles.dot, { backgroundColor: flash ? c.accent : c.ok }]} />
      <Text
        numberOfLines={1}
        style={[styles.text, { color: c.text3 }]}
        accessibilityLabel={shown.split(TASKS_MARK).join("Tasks")}
        testID="mode-text"
      >
        {parts.map((part, i) => (
          <Fragment key={i}>
            {i > 0 ? <Ionicons name="checkbox-outline" size={13} color={c.text2} /> : null}
            {part}
          </Fragment>
        ))}
      </Text>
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
