import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { Alert } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import Home from "@/app/index";
import type { Note } from "@/domain/types";
import { AccountProvider } from "@/store/account";
import { FilterProvider } from "@/store/filter";
import { NotesContext, NotesProvider, useNotes, type NotesApi } from "@/store/notes";
import { StatusProvider } from "@/store/status";

import { fakeAccount } from "../../jest/fakeAccount";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() } }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const note = (id: string, content: string, t: number): Note => ({ id, content, createdAt: t, updatedAt: t, pinned: false });
const NOTES = [
  note("sam", "Call Sam\n#task-today #work", 500),
  note("pricing", "Pricing page\n#work", 400),
  note("old", "Old list\n#travel #archived", 100),
  note("bike", "Bike service\n#task-done", 50),
];

let api: NotesApi;
/** The store as Home sees it; `locked` is a store that can't delete. */
function Store({ locked, children }: { locked: boolean; children: React.ReactNode }) {
  const real = useNotes();
  const value = { ...real, canDelete: () => !locked };
  // eslint-disable-next-line react-hooks/globals
  api = value;
  return <NotesContext.Provider value={value}>{children}</NotesContext.Provider>;
}

const renderHome = (locked = false) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <StatusProvider>
        <AccountProvider deps={fakeAccount().deps}>
          <NotesProvider initial={NOTES}>
            <Store locked={locked}>
              <FilterProvider>
                <Home />
              </FilterProvider>
            </Store>
          </NotesProvider>
        </AccountProvider>
      </StatusProvider>
    </SafeAreaProvider>,
  );

const swipe = (id: string, direction: "left" | "right") => fireEvent(screen.getByTestId(`swipe-${id}`), "swipe", direction);
const text = (id: string) => api.getNote(id)?.content;
const row = (id: string) => screen.queryByTestId(`note-${id}`);

/** Answers the question the app is asking. */
const answer = async (button: "Cancel" | "Delete") => {
  const [title, , buttons] = alert.mock.lastCall!;
  expect(title).toBe("Delete this note?");
  await act(async () => buttons!.find((b) => b.text === button)!.onPress!());
};
const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
beforeEach(() => alert.mockClear());

describe("swipes on a row (spec §4.6)", () => {
  it("archives a note on a right swipe, with undo", async () => {
    await renderHome();
    await swipe("pricing", "right");
    expect(row("pricing")).toBeNull();
    expect(text("pricing")).toBe("Pricing page\n#work #archived");
    expect(screen.getByText("archived “Pricing page”")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("mode-undo"));
    expect(text("pricing")).toBe("Pricing page\n#work");
    expect(row("pricing")).toBeTruthy();
  });

  it("asks on a left swipe, and Cancel keeps the note", async () => {
    await renderHome();
    await swipe("sam", "left");
    expect(alert.mock.lastCall![1]).toBe("Call Sam");
    await answer("Cancel");
    expect(row("sam")).toBeTruthy();
    expect(screen.queryByTestId("mode-undo")).toBeNull();
  });

  it("deletes once confirmed, with undo, tasks too", async () => {
    await renderHome();
    await swipe("sam", "left");
    expect(text("sam")).toBeDefined();
    await answer("Delete");
    expect(text("sam")).toBeUndefined();
    await fireEvent.press(screen.getByTestId("mode-undo"));
    expect(text("sam")).toBe("Call Sam\n#task-today #work");
  });

  it("only opens the buttons on a task's right swipe", async () => {
    await renderHome();
    await swipe("sam", "right");
    expect(text("sam")).toBe("Call Sam\n#task-today #work");
    const buttons = within(screen.getByTestId("swipe-task-sam")).getAllByRole("button");
    expect(buttons.map((b) => b.props.accessibilityLabel)).toEqual(["Done", "Move to another list", "Archive"]);
  });

  it("marks a task done", async () => {
    await renderHome();
    await fireEvent.press(within(screen.getByTestId("swipe-task-sam")).getByLabelText("Done"));
    expect(text("sam")).toBe("Call Sam\n#task-done #work");
    expect(screen.getByText("done: “Call Sam”")).toBeTruthy();
  });

  it("moves a task: the buttons turn into the lists, then back", async () => {
    await renderHome();
    await fireEvent.press(within(screen.getByTestId("swipe-task-sam")).getByLabelText("Move to another list"));
    const lists = within(screen.getByTestId("swipe-lists-sam"));
    expect(lists.getByLabelText("today, already here")).toBeDisabled();
    await fireEvent.press(lists.getByLabelText("Move to backlog"));
    expect(text("sam")).toBe("Call Sam\n#task #work");
    expect(screen.getByTestId("swipe-task-sam")).toBeTruthy();
  });

  it("offers no Done on a task that is done", async () => {
    await renderHome();
    expect(within(screen.getByTestId("swipe-task-bike")).queryByLabelText("Done")).toBeNull();
  });

  it("keeps a note its store can't delete on a left swipe and says why", async () => {
    await renderHome(true);
    await swipe("pricing", "left");
    expect(row("pricing")).toBeTruthy();
    expect(screen.getByText("can’t delete from the phone yet · archive it instead")).toBeTruthy();
    expect(screen.queryByTestId("mode-undo")).toBeNull();
  });

  it("gives screen readers the same actions", async () => {
    await renderHome();
    const names = (id: string) => row(id)!.props.accessibilityActions.map((a: { name: string }) => a.name);
    expect(names("sam")).toEqual(["done", "move-todo", "move-backlog", "archive", "delete"]);
    expect(names("pricing")).toEqual(["archive", "delete"]);
    await fireEvent(row("sam")!, "accessibilityAction", { nativeEvent: { actionName: "done" } });
    expect(text("sam")).toBe("Call Sam\n#task-done #work");
  });
});
