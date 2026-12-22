// Matching mirrors @notedude/core src/query.ts (aa8ed71): every term must match; a #tag term
// matches a whole tag only (a task list's tag also finds its older tags); words match anywhere, ignoring case.
import { partialTag } from "./filter";
import { ARCHIVED_TAG, hasExactTag, isArchived } from "./tags";
import { tagSpellings } from "./taskLists";
import type { Filter, Note } from "./types";

export function matchesTerms(content: string, terms: readonly string[]): boolean {
  const lower = content.toLowerCase();
  return terms.every((term) =>
    term.startsWith("#")
      ? tagSpellings(term).some((tag) => hasExactTag(content, tag))
      : lower.includes(term.toLowerCase()),
  );
}

/** Picked tags plus typed words; a tag still being typed at the end is left out. */
export function filterTerms(filter: Filter): string[] {
  const partial = partialTag(filter.text);
  const text = partial === null ? filter.text : filter.text.slice(0, filter.text.length - partial.length);
  return [...filter.tags, ...text.trim().split(/\s+/).filter(Boolean)];
}

const idleSort = (a: Note, b: Note) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt;
const searchSort = (a: Note, b: Note) => b.updatedAt - a.updatedAt;

/** The notes the list shows for a filter. Archived notes only when #archived is picked. */
export function visibleNotes(notes: readonly Note[], filter: Filter): Note[] {
  const terms = filterTerms(filter);
  const showArchived = terms.some((t) => t.toLowerCase() === ARCHIVED_TAG);
  const matching = notes.filter((n) => isArchived(n) === showArchived && matchesTerms(n.content, terms));
  return matching.sort(terms.length === 0 ? idleSort : searchSort);
}
