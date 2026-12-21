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
  note("sam", "Call Sam\n#tasks-today #work", 500),
  note("pricing", "Pricing page\n#work", 400),
  note("lisbon", "Lisbon trip\n#travel #ideas", 300),
  note("topics", "Topics demo\n#ideas", 200),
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
    expect(listed()).toEqual(["note-sam", "note-pricing", "note-lisbon", "note-topics"]);
    expect(screen.getByText("on this phone · 4 notes")).toBeTruthy();
  });

  it("stacks tag chips: two tags show notes that have both", async () => {
    await renderHome();
    await fireEvent.press(screen.getByTestId("chip-#work"));
    expect(listed()).toEqual(["note-sam", "note-pricing"]);
    await fireEvent.press(screen.getByTestId("chip-#tasks-today"));
    expect(listed()).toEqual(["note-sam"]);
    expect(screen.getByTestId("token-#work")).toBeTruthy();
    expect(screen.getByTestId("token-#tasks-today")).toBeTruthy();
    expect(screen.getByText("all of #work #tasks-today · 1 note")).toBeTruthy();
  });

  it("removes a tag from its chip in the search field", async () => {
    await renderHome();
    await fireEvent.press(screen.getByTestId("chip-#ideas"));
    await fireEvent.press(screen.getByLabelText("Remove #ideas"));
    expect(listed()).toHaveLength(4);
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
    expect(listed()).toHaveLength(4);
  });
});
