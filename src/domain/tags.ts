// Mirrors @notedude/core src/tags.ts (aa8ed71). Keep the behaviour identical; see docs/spec.md §5.
import type { Note, TagUsage } from "./types";

const TAG_RE = /#[\w-]+/g;
const ARCHIVED_RE = /#archived(?=[\s,.]|$)/i;

export const ARCHIVED_TAG = "#archived";

export function extractTagNames(content: string): string[] {
  return Array.from(new Set((content.match(TAG_RE) ?? []).map((tag) => tag.toLowerCase())));
}

export function isArchived(note: Pick<Note, "content">): boolean {
  return ARCHIVED_RE.test(note.content);
}

function escapeRe(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function hasExactTag(content: string, tag: string): boolean {
  return new RegExp(`${escapeRe(tag)}(?=[\\s,.]|$)`, "i").test(content);
}

export function appendTag(content: string, tag: string): string {
  if (hasExactTag(content, tag)) return content;
  const separator = content === "" || content.endsWith("\n") ? "" : " ";
  return `${content}${separator}${tag}`;
}

export function stripTag(content: string, tag: string): string {
  return content.replace(new RegExp(`[ \\t]?${escapeRe(tag)}(?=[\\s,.]|$)`, "i"), "");
}

/** Tags by the newest note carrying them, then by name. Core's TagUsage plus a note count. */
export function extractTags(notes: readonly Note[]): TagUsage[] {
  const usage = new Map<string, { lastUsed: number; count: number }>();
  for (const note of notes) {
    for (const tag of extractTagNames(note.content)) {
      const seen = usage.get(tag);
      usage.set(tag, {
        lastUsed: Math.max(seen?.lastUsed ?? 0, note.updatedAt),
        count: (seen?.count ?? 0) + 1,
      });
    }
  }
  return [...usage]
    .map(([tag, { lastUsed, count }]) => ({ tag, lastUsed, count }))
    .sort((a, b) => b.lastUsed - a.lastUsed || a.tag.localeCompare(b.tag));
}
