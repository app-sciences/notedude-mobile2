import { matchesTerms } from "@/domain/query";
import { TASK_LISTS, tagSpellings } from "@/domain/taskLists";

describe("task lists", () => {
  it("are backlog, todo, today and done, and backlog is the bare #task", () => {
    expect(TASK_LISTS.map((l) => [l.name, l.tag])).toEqual([
      ["backlog", "#task"], ["todo", "#task-todo"], ["today", "#task-today"], ["done", "#task-done"],
    ]);
  });

  it("find notes under their older tags, each in one list only", () => {
    for (const list of TASK_LISTS) {
      for (const alias of list.aliases) {
        const found = TASK_LISTS.filter((l) => matchesTerms(`Call Sam ${alias}`, [l.tag]));
        expect(found).toEqual([list]);
      }
    }
  });

  it("don't widen any other tag, or an older tag picked by itself", () => {
    expect(tagSpellings("#work")).toEqual(["#work"]);
    expect(matchesTerms("Call Sam #task", ["#tasks-inbox"])).toBe(false);
    expect(matchesTerms("Call Sam #tasks", ["#task"])).toBe(false);
    expect(matchesTerms("Call Sam #task-today", ["#task"])).toBe(false);
  });
});
