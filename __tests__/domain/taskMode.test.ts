import { activeTaskList, nextTaskList, showTaskList, taskModeText, TASK_CYCLE } from "@/domain/taskMode";

const named = (name: string) => TASK_CYCLE.find((l) => l.name === name)!;

describe("task list cycle (spec §4.5)", () => {
  it("cycles today, todo, backlog", () => {
    expect(TASK_CYCLE.map((l) => l.name)).toEqual(["today", "todo", "backlog"]);
  });

  it("finds the shown list from a picked tag, older tags included", () => {
    expect(activeTaskList(["#work", "#task-todo"])?.name).toBe("todo");
    expect(activeTaskList(["#tasks-today"])?.name).toBe("today");
    expect(activeTaskList(["#tasks-shortterm"])?.name).toBe("backlog");
    expect(activeTaskList(["#work"])).toBeUndefined();
  });

  it("does not count done as a shown list", () => {
    expect(activeTaskList(["#task-done"])).toBeUndefined();
  });

  it("first tap adds today's tag after the other tags and keeps the words", () => {
    expect(nextTaskList({ tags: ["#work"], text: "call" })).toEqual({ tags: ["#work", "#task-today"], text: "call" });
  });

  it("goes today, todo, backlog, then off", () => {
    let f = nextTaskList({ tags: [], text: "" });
    expect(f.tags).toEqual(["#task-today"]);
    f = nextTaskList(f);
    expect(f.tags).toEqual(["#task-todo"]);
    f = nextTaskList(f);
    expect(f.tags).toEqual(["#task"]);
    f = nextTaskList(f);
    expect(f.tags).toEqual([]);
  });

  it("puts the new list's tag where the old one sat, replacing an older spelling", () => {
    expect(showTaskList({ tags: ["#tasks-today", "#work"], text: "" }, named("backlog"))).toEqual({
      tags: ["#task", "#work"],
      text: "",
    });
  });

  it("drops a second list tag when switching, and removes all of them when turned off", () => {
    const f = { tags: ["#task-today", "#work", "#task"], text: "x" };
    expect(showTaskList(f, named("todo")).tags).toEqual(["#task-todo", "#work"]);
    expect(showTaskList(f, null)).toEqual({ tags: ["#work"], text: "x" });
  });

  it("leaves done alone when switching lists", () => {
    expect(showTaskList({ tags: ["#task-done"], text: "" }, named("today")).tags).toEqual(["#task-done", "#task-today"]);
  });

  it("explains the cycle in the mode line", () => {
    expect(taskModeText(named("today"), 3)).toBe("today · 3 tasks · ☑ again for todo");
    expect(taskModeText(named("todo"), 1)).toBe("todo · 1 task · ☑ again for backlog");
    expect(taskModeText(named("backlog"), 0)).toBe("backlog · 0 tasks · ☑ again to close");
  });
});
