import type { SpokenWord } from "./types";

/** Index of the word being spoken at `ms`: the last word that has started. -1 before the first. */
export function wordIndexAt(words: readonly SpokenWord[], ms: number): number {
  let lo = 0;
  let hi = words.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (words[mid].startMs <= ms) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}
