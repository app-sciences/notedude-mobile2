import { ARCHIVED_TAG } from "./tags";
import type { TagUsage } from "./types";

/** How many of the most recently used tags lead the chip row before the A-to-Z rest (spec §4.1). */
export const RECENT_TAGS = 5;

export interface TagGroups {
  /** Tags in display order: the recent group, then the rest. */
  readonly tags: string[];
  /** How many of `tags` form the recent group. */
  readonly recentCount: number;
}

const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Chip row and suggestion order (spec §4.1, §4.3). `partial` is the `#ab` being typed, or null for the
 * idle row. Keeps tags that contain the letters, leaves out `exclude`, then puts the five most recently
 * used first and the rest A to Z, tags starting with the letters before tags that only contain them.
 * With `archived`, `#archived` is offered last while typing (it is never in the idle row).
 */
export function tagGroups(
  usage: readonly TagUsage[],
  partial: string | null,
  exclude: readonly string[] = [],
  options: { archived?: boolean } = {},
): TagGroups {
  const q = (partial ?? "#").replace(/^#/, "").toLowerCase();
  const matches = usage.map((u) => u.tag).filter((t) => !exclude.includes(t) && t.slice(1).includes(q));
  const recent = matches.slice(0, RECENT_TAGS);
  const rest = matches.slice(RECENT_TAGS);
  const starts = rest.filter((t) => t.slice(1).startsWith(q)).sort(byName);
  const contains = rest.filter((t) => !t.slice(1).startsWith(q)).sort(byName);
  const archived =
    partial !== null && options.archived && !exclude.includes(ARCHIVED_TAG) && ARCHIVED_TAG.slice(1).includes(q)
      ? [ARCHIVED_TAG]
      : [];
  return { tags: [...recent, ...starts, ...contains, ...archived], recentCount: recent.length };
}

/** Tags for a partial `#ab` in the note tag bar, in chip row order. A bare `#` gives every tag. */
export function suggestTags(
  usage: readonly TagUsage[],
  partial: string,
  exclude: readonly string[] = [],
  limit = Infinity,
): string[] {
  return tagGroups(usage, partial, exclude).tags.slice(0, limit);
}
