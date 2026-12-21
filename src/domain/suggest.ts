import type { TagUsage } from "./types";

/**
 * Tags for a partial `#ab`: tags starting with the letters first, then tags containing them,
 * each group in recency order. A bare `#` gives every tag.
 */
export function suggestTags(
  usage: readonly TagUsage[],
  partial: string,
  exclude: readonly string[] = [],
  limit = Infinity,
): string[] {
  const q = partial.replace(/^#/, "").toLowerCase();
  const pool = usage.map((u) => u.tag).filter((t) => !exclude.includes(t));
  const starts = pool.filter((t) => t.slice(1).startsWith(q));
  const contains = pool.filter((t) => !t.slice(1).startsWith(q) && t.slice(1).includes(q));
  return [...starts, ...contains].slice(0, limit);
}
