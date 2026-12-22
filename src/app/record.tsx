import { Ionicons } from "@expo/vector-icons";
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio";
import { Directory, File, Paths } from "expo-file-system";
import { useKeepAwake } from "expo-keep-awake";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { inheritedContent, formatDuration, newId } from "@/domain/notes";
import { useFilter } from "@/store/filter";
import { useNotes } from "@/store/notes";
import { fonts, useTheme } from "@/ui/theme";

type Phase = "starting" | "recording" | "paused" | "saving" | "denied" | "failed";

const BARS = 36;
const OPTIONS = { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true };

/** dB from the recorder (about -60 quiet … 0 loud) to 0…1. */
function level(db: number | undefined): number {
  if (db === undefined) return 0.05;
  return Math.max(0.05, Math.min(1, (db + 55) / 55));
}

/**
 * Move a finished recording out of the cache into Documents (`recordings/` for sample notes,
 * `account/recordings/` while signed in, spec §5.1), where the system won't clear it. If the move fails, keep the cache file rather than lose the recording. The web build
 * (only used for previews) has no file system, so its blob URL is kept as it is.
 */
async function keep(uri: string, folder: readonly string[]): Promise<string> {
  if (Platform.OS === "web") return uri;
  try {
    const dir = new Directory(Paths.document, ...folder);
    dir.create({ idempotent: true, intermediates: true });
    const file = new File(uri);
    await file.move(new File(dir, `${newId()}.m4a`));
    return file.uri;
  } catch {
    return uri;
  }
}

export default function RecordScreen() {
  useKeepAwake();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { createNote, recordingsFolder } = useNotes();
  const { filter } = useFilter();
  const recorder = useAudioRecorder(OPTIONS);
  const [phase, setPhase] = useState<Phase>("starting");
  const [durationMs, setDurationMs] = useState(0);
  const [levels, setLevels] = useState<number[]>(() => Array(BARS).fill(0.05));
  const finished = useRef(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const permission = await requestRecordingPermissionsAsync();
      if (!alive) return;
      if (!permission.granted) {
        setPhase("denied");
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      if (!alive) return;
      recorder.record();
      setPhase("recording");
    })().catch(() => alive && setPhase("failed"));
    return () => {
      alive = false;
      setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    };
  }, [recorder]);

  // Every 100 ms while recording: the elapsed time and one more level bar.
  useEffect(() => {
    if (phase !== "recording") return;
    const t = setInterval(() => {
      const status = recorder.getStatus();
      setDurationMs(status.durationMillis);
      setLevels((bars) => [...bars.slice(1), level(status.metering)]);
    }, 100);
    return () => clearInterval(t);
  }, [phase, recorder]);

  const pauseOrResume = () => {
    if (phase === "recording") {
      recorder.pause();
      setPhase("paused");
    } else if (phase === "paused") {
      recorder.record();
      setPhase("recording");
    }
  };

  const done = async () => {
    if (finished.current || (phase !== "recording" && phase !== "paused")) return;
    finished.current = true;
    setPhase("saving");
    try {
      const finalMs = recorder.getStatus().durationMillis || durationMs;
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      const uri = recorder.uri;
      if (!uri) throw new Error("no recording file");
      const id = createNote(inheritedContent(filter.tags), { uri: await keep(uri, recordingsFolder), durationMs: finalMs });
      router.replace({ pathname: "/note/[id]", params: { id } });
    } catch {
      finished.current = false;
      setPhase("failed");
    }
  };

  const discard = () => {
    Alert.alert("Discard this recording?", "It won’t be saved.", [
      { text: "Keep recording", style: "cancel" },
      {
        text: "Discard",
        style: "destructive",
        onPress: async () => {
          finished.current = true;
          try {
            await recorder.stop();
            if (recorder.uri && Platform.OS !== "web") new File(recorder.uri).delete();
          } catch {
            // Nothing was recorded, or the file is already gone.
          }
          router.back();
        },
      },
    ]);
  };

  if (phase === "denied" || phase === "failed") {
    return (
      <View style={[styles.screen, styles.center, { backgroundColor: c.bg, paddingTop: insets.top }]}>
        <Ionicons name="mic-off" size={40} color={c.text2} />
        <Text style={[styles.problem, { color: c.text }]}>
          {phase === "denied" ? "notedude can’t hear you yet" : "The recording didn’t work"}
        </Text>
        <Text style={[styles.problemDetail, { color: c.text2 }]}>
          {phase === "denied"
            ? "Allow the microphone for Expo Go in Settings, then come back and tap the mic again."
            : "Try again. If it keeps failing, close the app and open it again."}
        </Text>
        {phase === "denied" ? (
          <Pressable onPress={() => Linking.openSettings()} accessibilityRole="button" style={[styles.pill, { backgroundColor: c.accent }]}>
            <Text style={[styles.pillText, { color: c.onAccent }]}>Open Settings</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={() => router.back()} accessibilityRole="button" testID="record-close" style={styles.close}>
          <Text style={[styles.closeText, { color: c.accentText }]}>Close</Text>
        </Pressable>
      </View>
    );
  }

  const live = phase === "recording";
  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
      <View style={styles.top}>
        <View style={[styles.dest, { borderColor: c.border }]}>
          <Text style={[styles.destText, { color: c.text }]}>→ New note</Text>
        </View>
        <View style={styles.local}>
          <Ionicons name="lock-closed" size={12} color={c.text3} />
          <Text style={[styles.mono, { color: c.text3 }]}>stays on this phone</Text>
        </View>
      </View>

      <View style={styles.middle}>
        <View style={styles.statusRow}>
          <View style={[styles.recDot, { backgroundColor: live ? c.rec : c.text3 }]} />
          <Text style={[styles.status, { color: live ? c.rec : c.text3 }]}>
            {phase === "starting" ? "STARTING" : phase === "saving" ? "SAVING" : live ? "RECORDING" : "PAUSED"}
          </Text>
        </View>
        <Text style={[styles.timer, { color: c.text }]} accessibilityLabel={`Recorded ${formatDuration(durationMs)}`}>
          {formatDuration(durationMs)}
        </Text>
        <View style={styles.bars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {levels.map((l, i) => (
            <View key={i} style={[styles.bar, { height: 6 + l * 54, backgroundColor: live ? c.accent : c.border }]} />
          ))}
        </View>
        <Text style={[styles.hint, { color: c.text3 }]}>pauses are fine · only Done stops it</Text>
        <Text style={[styles.hint, { color: c.text3 }]}>prototype: keep the app open while you talk</Text>
      </View>

      <View style={styles.controls}>
        <View style={styles.control}>
          <Pressable
            onPress={pauseOrResume}
            disabled={phase !== "recording" && phase !== "paused"}
            accessibilityRole="button"
            accessibilityLabel={live ? "Pause" : "Resume"}
            testID="record-pause"
            style={({ pressed }) => [styles.side, { backgroundColor: c.surface, borderColor: c.border }, pressed && styles.pressed]}
          >
            <Ionicons name={live ? "pause" : "mic"} size={26} color={c.text} />
          </Pressable>
          <Text style={[styles.controlLabel, { color: c.text2 }]}>{live ? "Pause" : "Resume"}</Text>
        </View>
        <View style={styles.control}>
          <Pressable
            onPress={done}
            disabled={phase !== "recording" && phase !== "paused"}
            accessibilityRole="button"
            accessibilityLabel="Done, save the note"
            testID="record-done"
            style={({ pressed }) => [styles.done, { backgroundColor: c.accent }, pressed && styles.pressed]}
          >
            <Ionicons name="checkmark" size={40} color={c.onAccent} />
          </Pressable>
          <Text style={[styles.controlLabel, styles.doneLabel, { color: c.text }]}>Done</Text>
        </View>
        <View style={styles.control}>
          <Pressable
            onPress={discard}
            accessibilityRole="button"
            accessibilityLabel="Discard the recording"
            testID="record-discard"
            style={({ pressed }) => [styles.side, { backgroundColor: c.surface, borderColor: c.border }, pressed && styles.pressed]}
          >
            <Ionicons name="trash-outline" size={24} color={c.text} />
          </Pressable>
          <Text style={[styles.controlLabel, { color: c.text2 }]}>Discard</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 20 },
  center: { alignItems: "center", justifyContent: "center", gap: 14, paddingHorizontal: 32 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  dest: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, minHeight: 40, justifyContent: "center" },
  destText: { fontSize: 15, fontWeight: "600" },
  local: { flexDirection: "row", alignItems: "center", gap: 6 },
  mono: { fontFamily: fonts.mono, fontSize: 12 },
  middle: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  recDot: { width: 10, height: 10, borderRadius: 5 },
  status: { fontFamily: fonts.monoMedium, fontSize: 13, letterSpacing: 1.5 },
  timer: { fontFamily: fonts.mono, fontSize: 64, fontVariant: ["tabular-nums"] },
  bars: { flexDirection: "row", alignItems: "center", gap: 4, height: 64 },
  bar: { width: 4, borderRadius: 2 },
  hint: { fontFamily: fonts.mono, fontSize: 12 },
  controls: { flexDirection: "row", justifyContent: "space-around", alignItems: "flex-start" },
  control: { alignItems: "center", gap: 8, minWidth: 80 },
  side: { width: 64, height: 64, borderRadius: 32, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  done: { width: 92, height: 92, borderRadius: 46, alignItems: "center", justifyContent: "center" },
  controlLabel: { fontSize: 14 },
  doneLabel: { fontWeight: "700", fontSize: 15 },
  pressed: { opacity: 0.75 },
  problem: { fontSize: 20, fontWeight: "700", textAlign: "center" },
  problemDetail: { fontSize: 16, textAlign: "center" },
  pill: { minHeight: 48, borderRadius: 24, paddingHorizontal: 24, justifyContent: "center" },
  pillText: { fontSize: 16, fontWeight: "600" },
  close: { minHeight: 44, justifyContent: "center", paddingHorizontal: 16 },
  closeText: { fontSize: 16 },
});
