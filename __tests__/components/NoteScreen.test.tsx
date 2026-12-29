// The note screen saves only what was typed here: a note left open is never written back over a
// change made elsewhere meanwhile (spec §3.2).
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactElement } from "react";

import NoteScreen from "@/app/note/[id]";
import type { Note } from "@/domain/types";
import { NotesContext, type NotesApi } from "@/store/notes";
import { StatusProvider } from "@/store/status";

jest.mock("expo-router", () => {
  const Screen = () => null;
  return {
    router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
    useLocalSearchParams: () => ({ id: "n1" }),
    Stack: { Screen },
  };
});
jest.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
jest.mock("@/store/player", () => ({
  useRecordingPlayer: () => ({
    playing: false,
    currentMs: 0,
    durationMs: 0,
    rate: 1,
    toggle: jest.fn(),
    seekMs: jest.fn(),
    seekFraction: jest.fn(),
    cycleRate: jest.fn(),
  }),
}));

const NOTE: Note = { id: "n1", content: "Groceries #home", createdAt: 1, updatedAt: 1, pinned: false };

function api(notes: Note[], updateNote: jest.Mock): NotesApi {
  return {
    space: "account",
    recordingsFolder: ["account", "recordings"],
    notes,
    loaded: true,
    pending: 0,
    accountMismatch: false,
    canDelete: () => false,
    refresh: jest.fn(),
    getNote: (id: string) => notes.find((n) => n.id === id),
    createNote: jest.fn(),
    updateNote,
    restoreNote: jest.fn(),
    deleteNote: jest.fn(),
  } as unknown as NotesApi;
}

function wrap(notes: Note[], updateNote: jest.Mock): ReactElement {
  return (
    <StatusProvider>
      <NotesContext.Provider value={api(notes, updateNote)}>
        <NoteScreen />
      </NotesContext.Provider>
    </StatusProvider>
  );
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe("NoteScreen", () => {
  it("doesn't save a note that was only opened", async () => {
    const updateNote = jest.fn();
    const view = await render(wrap([NOTE], updateNote));
    await act(async () => jest.advanceTimersByTime(1000));
    view.unmount();
    expect(updateNote).not.toHaveBeenCalled();
  });

  it("shows a change made elsewhere and never writes the old text back", async () => {
    const updateNote = jest.fn();
    const view = await render(wrap([NOTE], updateNote));
    const edited = { ...NOTE, content: "Groceries: milk, eggs #home", updatedAt: 2 };
    await view.rerender(wrap([edited], updateNote));
    await act(async () => jest.advanceTimersByTime(1000));
    expect(screen.getByTestId("note-input").props.value).toBe(edited.content);
    view.unmount();
    expect(updateNote).not.toHaveBeenCalledWith("n1", NOTE.content);
    expect(updateNote).not.toHaveBeenCalled();
  });

  it("saves what was typed, and keeps it when the note changes elsewhere before it's saved", async () => {
    const updateNote = jest.fn();
    const view = await render(wrap([NOTE], updateNote));
    await fireEvent.changeText(screen.getByTestId("note-input"), "Groceries and bread #home");
    const edited = { ...NOTE, content: "Groceries: milk #home", updatedAt: 2 };
    await view.rerender(wrap([edited], updateNote));
    expect(screen.getByTestId("note-input").props.value).toBe("Groceries and bread #home");
    await act(async () => jest.advanceTimersByTime(1000));
    expect(updateNote).toHaveBeenCalledWith("n1", "Groceries and bread #home");
  });
});
