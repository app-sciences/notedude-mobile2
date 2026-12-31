import { TASK_LISTS } from "@/domain/taskLists";
import { DONE_LIST, moveToList, taskListOf } from "@/domain/taskMove";

const named = (name: string) => TASK_LISTS.find((l) => l.name === name)!;

describe("moving a task (spec §4.6)", () => {
  it("knows which list a note is on, older tags and done included", () => {
    expect(taskListOf("Call Sam\n#work #task-today")?.name).toBe("today");
    expect(taskListOf("Call Sam #tasks-shortterm")?.name).toBe("backlog");
    expect(taskListOf("Call Sam #Task-Done")?.name).toBe("done");
  });

  it("doesn't take other notes for tasks", () => {
    expect(taskListOf("Pricing #work")).toBeUndefined();
    expect(taskListOf("Multitasking #tasks-acme #taskforce")).toBeUndefined();
  });

  it("swaps the tag where it sat and leaves the rest alone", () => {
    expect(moveToList("Call Sam\n#task-today #work", DONE_LIST)).toBe("Call Sam\n#task-done #work");
    expect(moveToList("Call Sam #tasks-nearterm, then Jen", named("today"))).toBe("Call Sam #task-today, then Jen");
  });

  it("drops a second task tag", () => {
    expect(moveToList("Call Sam\n#task #work #tasks-today", named("todo"))).toBe("Call Sam\n#task-todo #work");
  });
});
