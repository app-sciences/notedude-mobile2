import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, render, waitFor } from "@testing-library/react-native";

import { ConflictError, SignedOutError, ToolError } from "@/account/mcpClient";
import type { Note } from "@/domain/types";
import { AccountNotesProvider, type NotesBackend } from "@/store/accountNotes";
import { useNotes, type NotesApi } from "@/store/notes";
import { StatusProvider } from "@/store/status";

const remote = (id: string, content: string, at: number): Note => ({
  id, content, createdAt: at, updatedAt: at, pinned: false, remoteId: id, remoteUpdatedAt: at,
});

interface FakeBackend {
  notes: Note[];
  listAllNotes: jest.Mock<Promise<Note[]>, []>;
  createNote: jest.Mock<Promise<Note>, [string]>;
  updateNote: jest.Mock<Promise<Note>, [string, string, number]>;
  getNote: jest.Mock<Promise<Note>, [string]>;
  deleteNote: jest.Mock<Promise<void>, [string, number]>;
}

function fakeBackend(notes: Note[] = []): FakeBackend {
  let serial = 100;
  const backend: FakeBackend = {
    notes: [...notes],
    listAllNotes: jest.fn(async () => backend.notes),
    createNote: jest.fn(async (content: string) => remote(`s${serial}`, content, serial++ * 1000)),
    updateNote: jest.fn(async (id: string, content: string, _expected: number) => remote(id, content, serial++ * 1000)),
    getNote: jest.fn(async (id: string) => backend.notes.find((n: Note) => n.id === id)!),
    deleteNote: jest.fn(async (id: string, _expected: number) => {
      backend.notes = backend.notes.filter((n) => n.id !== id);
    }),
  };
  return backend;
}

async function mount(backend: NotesBackend, onSignedOut = jest.fn()) {
  const api: { current: NotesApi | null } = { current: null };
  function Probe() {
    api.current = useNotes();
    return null;
  }
  await render(
    <StatusProvider>
      <AccountNotesProvider backend={backend} sendDelayMs={0} retryMs={[10]} onSignedOut={onSignedOut}>
        <Probe />
      </AccountNotesProvider>
    </StatusProvider>,
  );
  await waitFor(() => expect(api.current?.loaded).toBe(true));
  return api as { current: NotesApi };
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe("your notes on the phone (spec §3.5, §5.1)", () => {
  it("shows the account's notes and never seeds sample notes", async () => {
    const backend = fakeBackend([remote("r1", "Real note\n#work", 5000)]);
    const api = await mount(backend);
    await waitFor(() => expect(api.current.notes.map((n) => n.content)).toEqual(["Real note\n#work"]));
    expect(await AsyncStorage.getItem("notedude:notes:v1")).toBeNull();
  });

  it("sends a new note only once it has text, once", async () => {
    const backend = fakeBackend();
    const api = await mount(backend);
    let id = "";
    await act(async () => {
      id = api.current.createNote("\n#work");
    });
    expect(backend.createNote).not.toHaveBeenCalled();
    await act(async () => api.current.updateNote(id, "Call Sam\n#work"));
    await waitFor(() => expect(backend.createNote).toHaveBeenCalledTimes(1));
    expect(backend.createNote).toHaveBeenCalledWith("Call Sam\n#work");
    await waitFor(() => expect(api.current.getNote(id)?.remoteId).toBe("s100"));
    expect(api.current.pending).toBe(0);
  });

  it("keeps a voice note with only the search's tags on the phone until it has words", async () => {
    const backend = fakeBackend();
    const api = await mount(backend);
    let id = "";
    await act(async () => {
      id = api.current.createNote("\n#work", { uri: "file:///rec.m4a", durationMs: 4000 });
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(backend.createNote).not.toHaveBeenCalled();
    expect(api.current.pending).toBe(1);
    await act(async () => api.current.updateNote(id, "Groceries\n#work"));
    await waitFor(() => expect(backend.createNote).toHaveBeenCalledWith("Groceries\n#work"));
  });

  it("keeps recordings made while signed in apart from the sample ones", async () => {
    const api = await mount(fakeBackend());
    expect(api.current.recordingsFolder).toEqual(["account", "recordings"]);
  });

  it("sends nothing for a blank new note that is dropped", async () => {
    const backend = fakeBackend();
    const api = await mount(backend);
    await act(async () => {
      const id = api.current.createNote("");
      api.current.deleteNote(id);
    });
    expect(backend.createNote).not.toHaveBeenCalled();
    expect(api.current.pending).toBe(0);
  });

  it("sends an edit with the version it started from", async () => {
    const backend = fakeBackend([remote("r1", "Old", 5000)]);
    const api = await mount(backend);
    await waitFor(() => expect(api.current.notes).toHaveLength(1));
    await act(async () => api.current.updateNote("r1", "New"));
    await waitFor(() => expect(backend.updateNote).toHaveBeenCalledWith("r1", "New", 5000));
  });

  it("undoes a change that was already sent, without making a phone copy", async () => {
    const backend = fakeBackend([remote("r1", "Call Sam\n#task", 5000)]);
    const api = await mount(backend);
    await waitFor(() => expect(api.current.notes).toHaveLength(1));
    const before = api.current.getNote("r1")!;
    await act(async () => api.current.updateNote("r1", "Call Sam\n#task-done"));
    await waitFor(() => expect(api.current.pending).toBe(0));
    const sent = api.current.getNote("r1")!.remoteUpdatedAt!;
    expect(sent).not.toBe(5000);
    await act(async () => api.current.restoreNote(before));
    await waitFor(() => expect(backend.updateNote).toHaveBeenLastCalledWith("r1", "Call Sam\n#task", sent));
  });

  it("never empties an account note", async () => {
    const backend = fakeBackend([remote("r1", "Keep me", 5000)]);
    const api = await mount(backend);
    await waitFor(() => expect(api.current.notes).toHaveLength(1));
    await act(async () => api.current.updateNote("r1", "   "));
    await new Promise((r) => setTimeout(r, 20));
    expect(backend.updateNote).not.toHaveBeenCalled();
  });

  it("keeps both versions when the note changed elsewhere meanwhile", async () => {
    const backend = fakeBackend([remote("r1", "Plan v1", 5000)]);
    const api = await mount(backend);
    await waitFor(() => expect(api.current.notes).toHaveLength(1));
    backend.notes = [remote("r1", "Plan v2 from the web", 6000)];
    backend.updateNote.mockRejectedValueOnce(new ConflictError("Note r1 changed since you read it"));
    await act(async () => api.current.updateNote("r1", "Plan phone edit"));
    await waitFor(() => expect(backend.createNote).toHaveBeenCalledWith("Plan phone edit (phone copy)"));
    const contents = api.current.notes.map((n) => n.content).sort();
    expect(contents).toEqual(["Plan phone edit (phone copy)", "Plan v2 from the web"]);
  });

  it("never writes to a different account than the phone's copy came from", async () => {
    await AsyncStorage.setItem("notedude:account:notes:v1", JSON.stringify([remote("mine", "Mine", 1000)]));
    await AsyncStorage.setItem("notedude:account:outbox:v1", JSON.stringify([{ kind: "update", id: "mine" }]));
    const backend = fakeBackend([remote("theirs", "Someone else's", 2000)]);
    const api = await mount(backend);
    await waitFor(() => expect(backend.listAllNotes).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(backend.updateNote).not.toHaveBeenCalled();
    expect(api.current.accountMismatch).toBe(true);
    expect(api.current.notes.map((n) => n.id)).toEqual(["mine"]);
  });

  it("sends nothing before the account has been read, and sends once it answers again", async () => {
    await AsyncStorage.setItem("notedude:account:notes:v1", JSON.stringify([remote("r1", "Edited offline", 1000)]));
    await AsyncStorage.setItem("notedude:account:outbox:v1", JSON.stringify([{ kind: "update", id: "r1" }]));
    const backend = fakeBackend([remote("r1", "Old", 1000)]);
    backend.listAllNotes.mockRejectedValueOnce(new TypeError("Network request failed"));
    await mount(backend);
    expect(backend.updateNote).not.toHaveBeenCalled();
    await waitFor(() => expect(backend.listAllNotes).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(backend.updateNote).toHaveBeenCalledWith("r1", "Edited offline", 1000));
  });

  it("shows the phone's copy and holds changes while the sign-in has ended", async () => {
    await AsyncStorage.setItem("notedude:account:notes:v1", JSON.stringify([remote("r1", "Kept", 1000)]));
    const api: { current: NotesApi | null } = { current: null };
    function Probe() {
      api.current = useNotes();
      return null;
    }
    await render(
      <StatusProvider>
        <AccountNotesProvider backend={null} sendDelayMs={0} onSignedOut={jest.fn()}>
          <Probe />
        </AccountNotesProvider>
      </StatusProvider>,
    );
    await waitFor(() => expect(api.current?.loaded).toBe(true));
    await act(async () => api.current!.updateNote("r1", "Kept, edited"));
    expect(api.current!.pending).toBe(1);
    expect(JSON.parse((await AsyncStorage.getItem("notedude:account:outbox:v1"))!)).toEqual([{ kind: "update", id: "r1" }]);
  });

  it("tells the app when the sign-in has ended", async () => {
    const backend = fakeBackend();
    backend.listAllNotes.mockRejectedValueOnce(new SignedOutError());
    const onSignedOut = jest.fn();
    await mount(backend, onSignedOut);
    await waitFor(() => expect(onSignedOut).toHaveBeenCalled());
  });

  describe("deleting", () => {
    const two = () => fakeBackend([remote("r1", "Old idea", 5000), remote("r2", "Keep", 4000)]);
    const shown = (api: { current: NotesApi }) => api.current.notes.map((n) => n.id);

    it("deletes in the account, with the version the phone had, after the undo time", async () => {
      const backend = two();
      const api = await mount(backend);
      await waitFor(() => expect(shown(api)).toEqual(["r1", "r2"]));
      await act(async () => api.current.deleteNote("r1", { fileGraceMs: 150 }));
      expect(shown(api)).toEqual(["r2"]);
      await act(async () => api.current.refresh());
      expect(shown(api)).toEqual(["r2"]);
      expect(backend.deleteNote).not.toHaveBeenCalled();
      await waitFor(() => expect(backend.deleteNote).toHaveBeenCalledWith("r1", 5000));
      await waitFor(() => expect(api.current.pending).toBe(0));
      expect(shown(api)).toEqual(["r2"]);
    });

    it("sends nothing when it is undone", async () => {
      const backend = two();
      const api = await mount(backend);
      await waitFor(() => expect(shown(api)).toHaveLength(2));
      const before = api.current.getNote("r1")!;
      await act(async () => api.current.deleteNote("r1", { fileGraceMs: 60 }));
      await act(async () => api.current.restoreNote(before));
      await act(async () => new Promise((r) => setTimeout(r, 120)));
      expect(backend.deleteNote).not.toHaveBeenCalled();
      expect(backend.updateNote).not.toHaveBeenCalled();
      expect(shown(api)).toContain("r1");
    });

    it("still deletes after the app was closed during the undo time", async () => {
      const backend = two();
      await AsyncStorage.setItem("notedude:account:notes:v1", JSON.stringify([remote("r2", "Keep", 4000)]));
      const op = { kind: "delete", id: "r1", remoteId: "r1", remoteUpdatedAt: 5000, after: 1, edited: false };
      await AsyncStorage.setItem("notedude:account:outbox:v1", JSON.stringify([op]));
      const api = await mount(backend);
      await waitFor(() => expect(backend.deleteNote).toHaveBeenCalledWith("r1", 5000));
      expect(shown(api)).toEqual(["r2"]);
    });

    it.each([
      ["changed elsewhere", new ConflictError("changed")],
      ["the server can't delete", new ToolError("refused")],
    ])("puts the note back when %s", async (_why, error) => {
      const backend = two();
      const api = await mount(backend);
      await waitFor(() => expect(shown(api)).toHaveLength(2));
      backend.deleteNote.mockRejectedValueOnce(error);
      await act(async () => api.current.deleteNote("r1"));
      await waitFor(() => expect(backend.deleteNote).toHaveBeenCalled());
      await waitFor(() => expect(shown(api)).toEqual(["r1", "r2"]));
      expect(api.current.pending).toBe(0);
    });

    it("tries again when the account can't be reached", async () => {
      const backend = two();
      const api = await mount(backend);
      await waitFor(() => expect(shown(api)).toHaveLength(2));
      backend.deleteNote.mockRejectedValueOnce(new Error("offline"));
      await act(async () => api.current.deleteNote("r1"));
      await waitFor(() => expect(backend.deleteNote).toHaveBeenCalledTimes(2));
      expect(shown(api)).toEqual(["r2"]);
    });
  });
});
