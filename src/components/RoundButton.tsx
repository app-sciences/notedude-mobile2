import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet } from "react-native";

import { useTheme } from "@/ui/theme";

interface Props {
  readonly icon: ComponentProps<typeof Ionicons>["name"];
  readonly label: string;
  readonly onPress: () => void;
  readonly size?: number;
  readonly filled?: boolean;
  readonly testID?: string;
}

export function RoundButton({ icon, label, onPress, size = 48, filled = false, testID }: Props) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => [
        styles.btn,
        { width: size, height: size, borderRadius: size / 2 },
        filled ? { backgroundColor: c.accent } : { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1 },
        pressed && { opacity: 0.75 },
      ]}
    >
      <Ionicons name={icon} size={Math.round(size * 0.42)} color={filled ? c.onAccent : c.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { alignItems: "center", justifyContent: "center" },
});
