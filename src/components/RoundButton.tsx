import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, Text } from "react-native";

import { fonts, useTheme } from "@/ui/theme";

interface Props {
  /** An icon, or `glyph` for a text symbol such as `#`. */
  readonly icon?: ComponentProps<typeof Ionicons>["name"];
  readonly glyph?: string;
  readonly label: string;
  readonly hint?: string;
  readonly onPress: () => void;
  readonly size?: number;
  readonly filled?: boolean;
  /** A toggle's state: lit with the accent while true. Leave out for a plain button. */
  readonly selected?: boolean;
  /** Extra touch area around a small button. */
  readonly hitSlop?: number;
  readonly testID?: string;
}

export function RoundButton({ icon, glyph, label, hint, onPress, size = 48, filled = false, selected, hitSlop, testID }: Props) {
  const c = useTheme();
  const color = filled ? c.onAccent : selected ? c.accentText : c.text;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={selected === undefined ? undefined : { selected }}
      hitSlop={hitSlop}
      testID={testID}
      style={({ pressed }) => [
        styles.btn,
        { width: size, height: size, borderRadius: size / 2 },
        filled
          ? { backgroundColor: c.accent }
          : selected
            ? { backgroundColor: c.accentBg, borderColor: c.accent, borderWidth: 1 }
            : { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1 },
        pressed && { opacity: 0.75 },
      ]}
    >
      {glyph !== undefined ? (
        <Text style={[styles.glyph, { color, fontSize: Math.round(size * 0.42) }]}>{glyph}</Text>
      ) : icon ? (
        <Ionicons name={icon} size={Math.round(size * 0.42)} color={color} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { alignItems: "center", justifyContent: "center" },
  glyph: { fontFamily: fonts.monoMedium, includeFontPadding: false },
});
