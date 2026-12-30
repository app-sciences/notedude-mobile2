// Which task list a note is on, and moving it to another (spec §4.6). A list is a tag in the text.
import { TASK_LISTS, type TaskList } from "./taskLists";

/** The task list a tag means, through its current tag or an older one. done counts. */
function listOfTag(tag: string): TaskList | undefined {
  const t = tag.toLowerCase();
  return TASK_LISTS.find((l) => l.tag === t || l.aliases.includes(t));
}

/** The list a note is on: the first task tag in its text. Undefined for a note that isn't a task. */
export function taskListOf(content: string): TaskList | undefined {
  for (const tag of content.match(/#[\w-]+/g) ?? []) {
    const list = listOfTag(tag);
    if (list) return list;
  }
  return undefined;
}

/** The text with its first task tag swapped for `list`'s, in place, and any other task tag removed. */
export function moveToList(content: string, list: TaskList): string {
  let placed = false;
  return content.replace(/([ \t]?)(#[\w-]+)/g, (whole: string, space: string, tag: string) => {
    if (!listOfTag(tag)) return whole;
    if (placed) return "";
    placed = true;
    return `${space}${list.tag}`;
  });
}

export const DONE_LIST: TaskList = TASK_LISTS.find((l) => l.name === "done")!;
