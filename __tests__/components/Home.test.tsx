import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import Home from "@/app/index";
import type { Note } from "@/domain/types";
import { FilterProvider } from "@/store/filter";
import { NotesProvider } from "@/store/notes";
import { StatusProvider } from "@/store/status";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() } }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const note = (id: string, content: string, t: number): Note => ({ id, content, createdAt: t, updatedAt: t, pinned: false });
const NOTES = [
  note("sam", "Call Sam\n#task-today #work", 500),
  note("pricing", "Pricing page\n#work", 400),
  note("lisbon", "Lisbon trip\n#travel #ideas", 300),
  note("topics", "Topics demo\n#ideas", 200),
  note("bike", "Bike service\n#task", 150),
  note("old", "Old list\n#travel #archived", 100),
];

function renderHome() {
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <NotesProvider initial={NOTES}>
        <FilterProvider>
          <StatusProvider>
            <Home />
          </StatusProvider>
        </FilterProvider>
      </NotesProvider>
    </SafeAreaProvider>,
  );
}

const listed = () => within(screen.getByTestId("note-list")).queryAllByTestId(/^note-/).map((n) => n.props.testID);

describe("Home", () => {
  it("lists active notes and hides archived ones", async () => {
    await renderHome();
    expect(listed()).toEqual(["note-sam", "note-pricing", "note-lisbon", "note-topics", "note-bike"]);
    expect(screen.getByText("on this phone · 5 notes")).toBeTruthy();
  });

  it("stacks tag chips: two tags show notes that have both", async () => {
    await renderHome();
    await fireEvent.press(screen.getByTestId("chip-#travel"));
    expect(listed()).toEqual(["note-lisbon"]);
    await fireEvent.press(screen.getByTestId("chip-#ideas"));
    expect(listed()).toEqual(["note-lisbon"]);
    await fireEvent.press(screen.getByTestId("chip-#travel"));
    expect(listed()).toEqual(["note-lisbon", "note-topics"]);
    await fireEvent.press(screen.getByTestId("chip-#work"));
    expect(listed()).toEqual([]);
    expect(screen.getByTestId("token-#ideas")).toBeTruthy();
    expect(screen.getByTestId("token-#work")).toBeTruthy();
    expect(screen.getByText("all of #ideas #work · 0 notes")).toBeTruthy();
  });

  it("removes a tag from its chip in the search field", async () => {
    await renderHome();
    await fireEvent.press(screen.getByTestId("chip-#ideas"));
    await fireEvent.press(screen.getByLabelText("Remove #ideas"));
    expect(listed()).toHaveLength(5);
  });

  it("turns the chip row into suggestions while typing #, and a pick becomes a tag chip", async () => {
    await renderHome();
    await fireEvent.changeText(screen.getByTestId("search-input"), "#tr");
    const row = screen.getByTestId("tag-chip-row");
    expect(within(row).queryByTestId("chip-#work")).toBeNull();
    await fireEvent.press(within(row).getByTestId("chip-#travel"));
    expect(screen.getByTestId("token-#travel")).toBeTruthy();
    expect(screen.getByTestId("search-input").props.value).toBe("");
    expect(listed()).toEqual(["note-lisbon"]);
  });

  it("filters by typed words as well", async () => {
    await renderHome();
    await fireEvent.changeText(screen.getByTestId("search-input"), "lisbon");
    expect(listed()).toEqual(["note-lisbon"]);
    await fireEvent.press(screen.getByLabelText("Clear search"));
    expect(listed()).toHaveLength(5);
  });

  it("has no tag sheet: no All tags chip", async () => {
    await renderHome();
    expect(screen.queryByLabelText("All tags")).toBeNull();
  });

  it("orders the chip row: five most recent tags, then A to Z", async () => {
    const many = [
      note("a", "#e1 #e2 #e3", 900),
      note("b", "#e4 #e5", 800),
      note("c", "#zz #aa #mm", 100),
    ];
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <NotesProvider initial={many}>
          <FilterProvider>
            <StatusProvider>
              <Home />
            </StatusProvider>
          </FilterProvider>
        </NotesProvider>
      </SafeAreaProvider>,
    );
    const row = screen.getByTestId("tag-chip-row");
    const ids = within(row).getAllByRole("button").map((b) => b.props.testID);
    expect(ids).toEqual(["chip-#e1", "chip-#e2", "chip-#e3", "chip-#e4", "chip-#e5", "chip-#aa", "chip-#mm", "chip-#zz"]);
    expect(within(row).getByTestId("chip-divider")).toBeTruthy();
  });

  describe("the # button (spec §4.3)", () => {
    it("sits left of the search field and types # so the row shows every tag", async () => {
      await renderHome();
      await fireEvent.press(screen.getByLabelText("Pick a tag"));
      expect(screen.getByTestId("search-input").props.value).toBe("#");
      const row = screen.getByTestId("tag-chip-row");
      const ids = within(row).getAllByRole("button").map((b) => b.props.testID);
      expect(ids).toEqual(["chip-#task-today", "chip-#work", "chip-#ideas", "chip-#travel", "chip-#task", "chip-#archived"]);
    });

    it("filters the row as you type, and a second tag stacks", async () => {
      await renderHome();
      await fireEvent.press(screen.getByLabelText("Pick a tag"));
      await fireEvent.changeText(screen.getByTestId("search-input"), "#wo");
      const row = screen.getByTestId("tag-chip-row");
      expect(within(row).getAllByRole("button").map((b) => b.props.testID)).toEqual(["chip-#work"]);
      await fireEvent.press(within(row).getByTestId("chip-#work"));
      await fireEvent.press(screen.getByLabelText("Pick a tag"));
      await fireEvent.press(within(screen.getByTestId("tag-chip-row")).getByTestId("chip-#task-today"));
      expect(screen.getByTestId("token-#work")).toBeTruthy();
      expect(screen.getByTestId("token-#task-today")).toBeTruthy();
      expect(listed()).toEqual(["note-sam"]);
    });
  });

  describe("the Tasks button (spec §4.5)", () => {
    const taskChips = () =>
      within(screen.getByTestId("task-chip-row")).getAllByRole("button").map((b) => b.props.testID);

    it("first tap shows today's list with three list chips, today lit", async () => {
      await renderHome();
      await fireEvent.press(screen.getByLabelText("Tasks"));
      expect(screen.getByTestId("token-#task-today")).toBeTruthy();
      expect(listed()).toEqual(["note-sam"]);
      expect(taskChips()).toEqual(["task-chip-today", "task-chip-todo", "task-chip-backlog"]);
      expect(screen.getByTestId("task-chip-today")).toHaveProp("accessibilityState", { selected: true });
      expect(screen.queryByTestId("tag-chip-row")).toBeNull();
      expect(screen.getByLabelText("Tasks")).toHaveProp("accessibilityState", { selected: true });
      expect(screen.getByLabelText("today · 1 task · Tasks again for todo")).toBeTruthy();
    });

    it("shows each list's count on its chip", async () => {
      await renderHome();
      await fireEvent.press(screen.getByLabelText("Tasks"));
      expect(within(screen.getByTestId("task-chip-today")).getByText("1")).toBeTruthy();
      expect(within(screen.getByTestId("task-chip-todo")).getByText("0")).toBeTruthy();
      expect(within(screen.getByTestId("task-chip-backlog")).getByText("1")).toBeTruthy();
    });

    it("jumps to a list from its chip", async () => {
      await renderHome();
      await fireEvent.press(screen.getByLabelText("Tasks"));
      await fireEvent.press(screen.getByTestId("task-chip-backlog"));
      expect(screen.getByTestId("token-#task")).toBeTruthy();
      expect(screen.queryByTestId("token-#task-today")).toBeNull();
      expect(listed()).toEqual(["note-bike"]);
      expect(screen.getByLabelText("backlog · 1 task · Tasks again to close")).toBeTruthy();
    });

    it("cycles today, todo, backlog, then off", async () => {
      await renderHome();
      const tasks = () => screen.getByLabelText("Tasks");
      await fireEvent.press(tasks());
      await fireEvent.press(tasks());
      expect(screen.getByTestId("token-#task-todo")).toBeTruthy();
      expect(screen.getByLabelText("todo · 0 tasks · Tasks again for backlog")).toBeTruthy();
      await fireEvent.press(tasks());
      expect(screen.getByTestId("token-#task")).toBeTruthy();
      await fireEvent.press(tasks());
      expect(screen.queryByTestId("task-chip-row")).toBeNull();
      expect(screen.getByTestId("chip-#work")).toBeTruthy();
      expect(listed()).toHaveLength(5);
      expect(tasks()).toHaveProp("accessibilityState", { selected: false });
    });

    it("keeps other picked tags, and the counts follow them", async () => {
      await renderHome();
      await fireEvent.press(screen.getByTestId("chip-#work"));
      await fireEvent.press(screen.getByLabelText("Tasks"));
      expect(screen.getByTestId("token-#work")).toBeTruthy();
      expect(listed()).toEqual(["note-sam"]);
      expect(within(screen.getByTestId("task-chip-backlog")).getByText("0")).toBeTruthy();
    });

    it("leaves the lists when the list's tag chip is removed or the field is cleared", async () => {
      await renderHome();
      await fireEvent.press(screen.getByLabelText("Tasks"));
      await fireEvent.press(screen.getByLabelText("Remove #task-today"));
      expect(screen.queryByTestId("task-chip-row")).toBeNull();
      await fireEvent.press(screen.getByLabelText("Tasks"));
      await fireEvent.press(screen.getByLabelText("Clear search"));
      expect(screen.queryByTestId("task-chip-row")).toBeNull();
      expect(listed()).toHaveLength(5);
    });

    it("shows the list chips when a list's tag is picked from the tag row", async () => {
      await renderHome();
      await fireEvent.press(screen.getByTestId("chip-#task-today"));
      expect(screen.getByTestId("task-chip-today")).toHaveProp("accessibilityState", { selected: true });
    });

    it("lets the # button add a tag while a list shows", async () => {
      await renderHome();
      await fireEvent.press(screen.getByLabelText("Tasks"));
      await fireEvent.press(screen.getByLabelText("Pick a tag"));
      expect(screen.getByTestId("tag-chip-row")).toBeTruthy();
      await fireEvent.press(within(screen.getByTestId("tag-chip-row")).getByTestId("chip-#work"));
      expect(screen.getByTestId("task-chip-row")).toBeTruthy();
      expect(listed()).toEqual(["note-sam"]);
    });
  });
});
