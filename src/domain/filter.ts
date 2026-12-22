import type { Filter } from "./types";

export const EMPTY_FILTER: Filter = { tags: [], text: "" };

const PARTIAL_RE = /(?:^|\s)(#[\w-]*)$/;
const TYPED_TAG_RE = /(^|\s)(#[\w-]+)\s$/;

export function isFilterEmpty(filter: Filter): boolean {
  return filter.tags.length === 0 && filter.text.trim() === "";
}

export function addTag(filter: Filter, tag: string): Filter {
  const t = tag.toLowerCase();
  return filter.tags.includes(t) ? filter : { ...filter, tags: [...filter.tags, t] };
}

export function removeTag(filter: Filter, tag: string): Filter {
  const t = tag.toLowerCase();
  return { ...filter, tags: filter.tags.filter((x) => x !== t) };
}

export function toggleTag(filter: Filter, tag: string): Filter {
  return filter.tags.includes(tag.toLowerCase()) ? removeTag(filter, tag) : addTag(filter, tag);
}

/** Backspace in an empty field removes the last tag chip. */
export function backspace(filter: Filter): Filter {
  if (filter.text !== "" || filter.tags.length === 0) return filter;
  return { ...filter, tags: filter.tags.slice(0, -1) };
}

/** The `#tag` being typed at the very end of the text, or null. */
export function partialTag(text: string): string | null {
  return text.match(PARTIAL_RE)?.[1] ?? null;
}

/** New field text. A typed `#tag` followed by a space becomes a tag chip. */
export function setText(filter: Filter, text: string): Filter {
  const typed = text.match(TYPED_TAG_RE);
  if (!typed) return { ...filter, text };
  const rest = text.slice(0, text.length - typed[2].length - 1);
  return addTag({ ...filter, text: rest }, typed[2]);
}

/** Replace the tag being typed with a picked tag chip. */
export function completePartial(filter: Filter, tag: string): Filter {
  const partial = partialTag(filter.text);
  const text = partial === null ? filter.text : filter.text.slice(0, filter.text.length - partial.length);
  return addTag({ ...filter, text }, tag);
}

/**
 * The `#` button (spec §4.3): start typing a tag at the end of the field. A tag already being typed
 * becomes a chip first; a bare `#` being typed is left as it is.
 */
export function startTag(filter: Filter): Filter {
  const partial = partialTag(filter.text);
  if (partial === "#") return filter;
  const f = partial === null ? filter : setText(filter, `${filter.text} `);
  const base = f.text === "" || /\s$/.test(f.text) ? f.text : `${f.text} `;
  return { ...f, text: `${base}#` };
}
