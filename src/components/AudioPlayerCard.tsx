import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { formatDuration } from "@/domain/notes";
import { fonts, useTheme } from "@/ui/theme";

interface Props {
  readonly playing: boolean;
  readonly currentMs: number;
  readonly durationMs: number;
  readonly rate: number;
  readonly onToggle: () => void;
  readonly onSeekFraction: (fraction: number) => void;
  readonly onCycleRate: () => void;
}

/** Play/pause, a seek track, times and speed for a note's recording. */
export function AudioPlayerCard({ playing, currentMs, durationMs, rate, onToggle, onSeekFraction, onCycleRate }: Props) {
  const c = useTheme();
  const [width, setWidth] = useState(1);
  const progress = durationMs > 0 ? Math.min(1, currentMs / durationMs) : 0;
  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]} testID="player-card">
      <View style={styles.row}>
        <Pressable
          onPress={onToggle}
          accessibilityRole="button"
          accessibilityLabel={playing ? "Pause" : "Play"}
          testID="player-toggle"
          style={({ pressed }) => [styles.play, { backgroundColor: c.accent }, pressed && { opacity: 0.8 }]}
        >
          <Ionicons name={playing ? "pause" : "play"} size={22} color={c.onAccent} style={playing ? null : styles.playIcon} />
        </Pressable>
        <View style={styles.middle}>
          <Pressable
            onLayout={(e) => setWidth(e.nativeEvent.layout.width || 1)}
            onPress={(e) => onSeekFraction(Math.max(0, Math.min(1, e.nativeEvent.locationX / width)))}
            accessibilityRole="adjustable"
            accessibilityLabel="Position in the recording"
            accessibilityValue={{ text: `${formatDuration(currentMs)} of ${formatDuration(durationMs)}` }}
            style={styles.trackHit}
          >
            <View style={[styles.track, { backgroundColor: c.surface2 }]}>
              <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: c.accent }]} />
            </View>
            <View style={[styles.knob, { left: `${progress * 100}%`, backgroundColor: c.accentText }]} />
          </Pressable>
          <View style={styles.times}>
            <Text style={[styles.time, { color: c.text3 }]}>{formatDuration(currentMs)}</Text>
            <Text style={[styles.time, { color: c.text3 }]}>{formatDuration(durationMs)}</Text>
          </View>
        </View>
        <Pressable
          onPress={onCycleRate}
          accessibilityRole="button"
          accessibilityLabel={`Speed ${rate} times`}
          testID="player-rate"
          style={({ pressed }) => [styles.rate, { borderColor: c.border }, pressed && { opacity: 0.6 }]}
        >
          <Text style={[styles.rateText, { color: c.text2 }]}>{rate}×</Text>
        </Pressable>
      </View>
      <View style={styles.privacy}>
        <Ionicons name="lock-closed" size={11} color={c.text3} />
        <Text style={[styles.privacyText, { color: c.text3 }]}>recording · only you can play it</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, marginTop: 8, padding: 12, borderRadius: 16, borderWidth: 1, gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  play: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  playIcon: { marginLeft: 3 },
  middle: { flex: 1 },
  trackHit: { height: 28, justifyContent: "center" },
  track: { height: 4, borderRadius: 2, overflow: "hidden" },
  fill: { height: 4 },
  knob: { position: "absolute", width: 14, height: 14, borderRadius: 7, marginLeft: -7, top: 7 },
  times: { flexDirection: "row", justifyContent: "space-between" },
  time: { fontFamily: fonts.mono, fontSize: 11 },
  rate: { minWidth: 44, height: 36, borderRadius: 18, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  rateText: { fontFamily: fonts.mono, fontSize: 13 },
  privacy: { flexDirection: "row", alignItems: "center", gap: 6 },
  privacyText: { fontFamily: fonts.mono, fontSize: 11 },
});
