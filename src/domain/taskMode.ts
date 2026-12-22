// The Tasks button (spec §4.5): one button that shows today, then todo, then backlog, then nothing.
import { TASK_LISTS, type TaskList } from "./taskLists";
import type { Filter } from "./types";

const byName = (name: string): TaskList => {
  const list = TASK_LISTS.find((l) => l.name === name);
  if (!list) throw new Error(`no task list named ${name}`);
  return list;
};

/** The lists the Tasks button steps through, in order. done is not one of them. */
export const TASK_CYCLE: readonly TaskList[] = [byName("today"), byName("todo"), byName("backlog")];

/** The cycle list a tag means, through its current tag or an older one. */
function cycleListOf(tag: string): TaskList | undefined {
  const t = tag.toLowerCase();
  return TASK_CYCLE.find((l) => l.tag === t || l.aliases.includes(t));
}

/** The list being shown: the first picked tag that means one of the cycle's lists. */
export function activeTaskList(tags: readonly string[]): TaskList | undefined {
  for (const tag of tags) {
    const list = cycleListOf(tag);
    if (list) return list;
  }
  return undefined;
}

/**
 * Show `list`, or no list for null. The new list's tag goes where the first list tag sat (or last, if
 * none was picked); any other list tag is dropped. Other tags and the typed words stay.
 */
export function showTaskList(filter: Filter, list: TaskList | null): Filter {
  const tags: string[] = [];
  let placed = false;
  for (const tag of filter.tags) {
    if (!cycleListOf(tag)) tags.push(tag);
    else if (!placed && list) {
      tags.push(list.tag);
      placed = true;
    }
  }
  if (list && !placed) tags.push(list.tag);
  return { ...filter, tags };
}

/** One tap of the Tasks button: today → todo → backlog → off. */
export function nextTaskList(filter: Filter): Filter {
  const current = activeTaskList(filter.tags);
  const i = current ? TASK_CYCLE.indexOf(current) : -1;
  return showTaskList(filter, TASK_CYCLE[i + 1] ?? null);
}

/** The mode line while a list shows; it explains what the next tap does. */
export function taskModeText(list: TaskList, count: number): string {
  const next = TASK_CYCLE[TASK_CYCLE.indexOf(list) + 1];
  return `${list.name} · ${count} ${count === 1 ? "task" : "tasks"} · ☑ again ${next ? `for ${next.name}` : "to close"}`;
}
