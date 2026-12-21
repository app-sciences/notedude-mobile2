import { ScrollView, StyleSheet, Text } from "react-native";

import type { SpokenWord } from "@/domain/types";
import { fonts, useTheme } from "@/ui/theme";

interface Props {
  readonly words: readonly SpokenWord[];
  readonly current: number;
  readonly onWordPress: (index: number) => void;
}

/** The transcript as spoken, current word highlighted; tap any word to jump the audio there. */
export function ListenView({ words, current, onWordPress }: Props) {
  const c = useTheme();
  return (
    <ScrollView contentContainerStyle={styles.wrap} testID="listen-view">
      <Text style={[styles.label, { color: c.accentText }]}>AS SPOKEN · TAP ANY WORD TO JUMP</Text>
      <Text style={[styles.text, { color: c.text2 }]}>
        {words.map((w, i) => (
          <Text key={i}>
            <Text
              onPress={() => onWordPress(i)}
              accessibilityRole="button"
              testID={`word-${i}`}
              style={i === current ? { backgroundColor: c.highlight, color: c.text } : i < current ? { color: c.text } : null}
            >
              {w.text}
            </Text>
            {i < words.length - 1 ? " " : ""}
          </Text>
        ))}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 20, paddingVertical: 16 },
  label: { fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8, marginBottom: 10 },
  text: { fontSize: 19, lineHeight: 32 },
});
