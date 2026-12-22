// Mirrors @notedude/core src/taskLists.ts (notedude2#307). Keep the table identical; see docs/spec.md §4.4.

export interface TaskList {
  readonly name: string;
  readonly tag: string;
  /** Older tags that still mean this list. Notes keep them until the user moves the note. */
  readonly aliases: readonly string[];
}

export const TASK_LISTS: readonly TaskList[] = [
  {
    name: "backlog",
    tag: "#task",
    aliases: [
      "#task-backlog", "#tasks-backlog", "#tasks-inbox",
      "#tasks-nearterm", "#tasks-shortterm", "#tasks-longterm",
      "#tasks-near-term", "#tasks-short-term", "#tasks-long-term",
    ],
  },
  { name: "todo", tag: "#task-todo", aliases: ["#tasks-todo"] },
  { name: "today", tag: "#task-today", aliases: ["#tasks-today"] },
  { name: "done", tag: "#task-done", aliases: ["#tasks-done"] },
];

/** Every tag a filter on `tag` must find: itself and, for a task list, its older tags. */
export function tagSpellings(tag: string): readonly string[] {
  const list = TASK_LISTS.find((l) => l.tag === tag.toLowerCase());
  return [tag, ...(list?.aliases ?? [])];
}
