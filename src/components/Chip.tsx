import { Pressable, StyleSheet, Text } from "react-native";

import { fonts, useTheme } from "@/ui/theme";

interface Props {
  readonly label: string;
  /** A number shown after the label in a quieter tone. */
  readonly count?: number;
  readonly selected: boolean;
  readonly onPress: () => void;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
}

/** A tag or list chip for the row above the search field. Picked chips are filled with the accent. */
export function Chip({ label, count, selected, onPress, accessibilityLabel, testID }: Props) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={accessibilityLabel ?? (selected ? `${label}, picked` : label)}
      testID={testID}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? c.accentBg : c.surface, borderColor: selected ? c.accent : c.border },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.label, { color: selected ? c.accentText : c.text2 }]}>
        {label}
        {count !== undefined ? <Text style={{ color: selected ? c.accentText : c.text3 }}>{` ${count}`}</Text> : null}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, justifyContent: "center" },
  label: { fontFamily: fonts.mono, fontSize: 13 },
  pressed: { opacity: 0.6 },
});
