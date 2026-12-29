import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, type AudioSource } from "expo-audio";
import { useCallback, useEffect, useState } from "react";

import type { Recording } from "@/domain/types";
import { SAMPLE_VOICE_URI } from "./sampleVoice";

const RATES = [1, 1.5, 2];

function sourceFor(recording: Recording | undefined): AudioSource {
  if (!recording) return null;
  if (recording.uri === SAMPLE_VOICE_URI) return require("../../assets/sample/voice-sample.m4a");
  return { uri: recording.uri };
}

/** Plays a note's recording: toggle, seek by fraction or time, and cycle the speed. */
export function useRecordingPlayer(recording: Recording | undefined) {
  const player = useAudioPlayer(sourceFor(recording), { updateInterval: 100 });
  const status = useAudioPlayerStatus(player);
  const [rate, setRate] = useState(1);

  useEffect(() => {
    // Leave recording mode, so playback uses the loudspeaker and plays with the ringer off.
    setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
  }, []);

  const durationMs = status.duration > 0 ? status.duration * 1000 : recording?.durationMs ?? 0;
  const currentMs = status.currentTime * 1000;
  const atEnd = durationMs > 0 && currentMs >= durationMs - 150;

  const toggle = useCallback(() => {
    if (status.playing) {
      player.pause();
      return;
    }
    if (atEnd) player.seekTo(0).catch(() => {});
    player.play();
  }, [player, status.playing, atEnd]);

  const seekMs = useCallback(
    (ms: number) => {
      player.seekTo(Math.max(0, ms) / 1000).catch(() => {});
      if (!status.playing) player.play();
    },
    [player, status.playing],
  );

  const seekFraction = useCallback((f: number) => seekMs(f * durationMs), [seekMs, durationMs]);

  const cycleRate = useCallback(() => {
    const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
    setRate(next);
    player.setPlaybackRate(next);
  }, [player, rate]);

  const pause = useCallback(() => player.pause(), [player]);

  return { playing: status.playing, currentMs, durationMs, rate, toggle, seekMs, seekFraction, cycleRate, pause };
}
