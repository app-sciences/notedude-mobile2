const PARTIAL_AT_RE = /(?:^|\s)(#[\w-]*)$/;

export interface Edit {
  readonly text: string;
  readonly caret: number;
}

/** The `#tag` being typed right before the cursor, or null. */
export function partialTagAt(text: string, caret: number): { start: number; query: string } | null {
  const m = text.slice(0, caret).match(PARTIAL_AT_RE);
  if (!m) return null;
  return { start: caret - m[1].length, query: m[1] };
}

/** Replace the tag being typed with a whole tag, followed by one space. */
export function completeTagAt(text: string, caret: number, tag: string): Edit {
  const partial = partialTagAt(text, caret);
  const start = partial ? partial.start : caret;
  const after = text.slice(caret);
  const space = /^\s/.test(after) ? "" : " ";
  const inserted = tag + space;
  return { text: text.slice(0, start) + inserted + after, caret: start + tag.length + 1 };
}

/** Insert a tag (or a bare `#`) at the cursor as its own word. */
export function insertAtCaret(text: string, caret: number, insertion: string): Edit {
  const before = text.slice(0, caret);
  const after = text.slice(caret);
  const lead = before === "" || /\s$/.test(before) ? "" : " ";
  const trail = insertion === "#" || /^\s/.test(after) ? "" : " ";
  const inserted = lead + insertion + trail;
  return { text: before + inserted + after, caret: caret + inserted.length };
}
