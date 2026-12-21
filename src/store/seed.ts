import type { Note } from "@/domain/types";
import { SAMPLE_VOICE_DURATION_MS, SAMPLE_VOICE_URI, SAMPLE_VOICE_WORDS } from "./sampleVoice";

const H = 3_600_000;
const D = 24 * H;

/** Sample notes for the first launch, so the screens aren't empty. Ordinary notes: delete at will. */
export function seedNotes(now = Date.now()): Note[] {
  const n = (id: string, content: string, ago: number, extra: Partial<Note> = {}): Note => ({
    id, content, createdAt: now - ago, updatedAt: now - ago, pinned: false, ...extra,
  });
  return [
    n("seed-running", "Running note\nCall the venue about Saturday, then send the deposit\n#log", 30 * 60_000, { pinned: true }),
    n(
      "seed-voice",
      "Ideas for the Topics demo\nSample voice note in a computer voice. Press play, then tap any word to jump there.\n#ideas",
      2 * H,
      { recording: { uri: SAMPLE_VOICE_URI, durationMs: SAMPLE_VOICE_DURATION_MS, words: SAMPLE_VOICE_WORDS } },
    ),
    n("seed-pricing", "Pricing page copy\nLead with free. Founder tier below the fold, one line.\n#work", 4 * H),
    n("seed-sam", "Call Sam about the proposal\nBefore Thursday. Ask about the March dates.\n#tasks-today #work", 5 * H),
    n("seed-books", "Book list\nThe Dispossessed, Piranesi, Klara and the Sun\n#reading", 1 * D),
    n("seed-bike", "Bike service\nBrakes and chain before the spring rides\n#tasks-inbox", 2 * D),
    n("seed-lisbon", "Lisbon trip\nFly out Thursday 12 March, back Monday 16 March. Hotel in Alfama.\n#travel #ideas", 3 * D),
    n("seed-passport", "Renew passport photos\nThe shop on 5th opens at 9\n#tasks-today", 4 * D),
    n("seed-jen", "Reply to Jen about the logo\nShe sent two options. I like the second.\n#tasks-inbox #work", 6 * D),
    n("seed-old", "Old packing list\nCharger, adapter, rain jacket\n#travel #archived", 20 * D),
  ];
}
