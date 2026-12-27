import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, render, waitFor } from "@testing-library/react-native";

import type { CloudNotes } from "@/firebase/types";
import { CloudNotesProvider, localPartKey } from "@/store/cloudNotes";
import { useNotes, type NotesApi } from "@/store/notes";
import { StatusProvider, useStatus } from "@/store/status";

import { cloudNote, fakeCloud } from "../../jest/fakeFirebase";

async function mount(cloud: CloudNotes) {
  const seen: { api: NotesApi; message: string | undefined } = { api: null as never, message: undefined };
  function Probe() {
    seen.api = useNotes();
    seen.message = useStatus().flash?.message;
    return null;
  }
  const view = await render(
    <StatusProvider>
      <CloudNotesProvider uid="u1" cloud={cloud}>
        <Probe />
      </CloudNotesProvider>
    </StatusProvider>,
  );
  await waitFor(() => expect(cloud.subscribe).toBeDefined());
  await act(async () => {});
  return { seen, unmount: view.unmount };
}
const texts = (api: NotesApi) => api.notes.map((n) => n.content);

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe("your notes from Firestore (spec §5.2)", () => {
  it("shows the account's notes and follows changes made elsewhere", async () => {
    const fake = fakeCloud([cloudNote("a", "One", 1)]);
    const { seen } = await mount(fake.cloud);
    expect(texts(seen.api)).toEqual(["One"]);
    await act(async () => fake.elsewhere((n) => [...n, cloudNote("b", "Two", 2)]));
    expect(texts(seen.api)).toEqual(["One", "Two"]);
    expect(seen.api.pending).toBe(0);
  });

  it("keeps loading while there is only an empty cache", async () => {
    const fake = fakeCloud([], { offline: true });
    const { seen } = await mount(fake.cloud);
    expect(seen.api.loaded).toBe(false);
    await act(async () => fake.online());
    expect(seen.api.loaded).toBe(true);
  });

  it("sends a new note once it has words, under the id the phone gave it", async () => {
    const fake = fakeCloud();
    const { seen } = await mount(fake.cloud);
    let id = "";
    await act(async () => { id = seen.api.createNote("\n#work"); });
    expect(fake.queue).toHaveLength(0);
    await act(async () => seen.api.updateNote(id, "Call Sam\n#work"));
    expect(fake.queue).toMatchObject([{ kind: "create", id, content: "Call Sam\n#work" }]);
    expect(seen.api.pending).toBe(1);
    await act(async () => fake.queue[0]!.confirm());
    expect(seen.api.pending).toBe(0);
    expect(texts(seen.api)).toEqual(["Call Sam\n#work"]);
  });

  it("keeps a wordless voice note and its recording on the phone across a restart", async () => {
    const recording = { uri: "file:///r.m4a", durationMs: 1000 };
    const first = await mount(fakeCloud().cloud);
    let id = "";
    await act(async () => { id = first.seen.api.createNote("\n#work", recording); });
    await first.unmount();
    const fake = fakeCloud();
    const { seen } = await mount(fake.cloud);
    expect(seen.api.getNote(id)?.recording).toEqual(recording);
    expect(fake.queue).toHaveLength(0);
    await act(async () => seen.api.updateNote(id, "Idea\n#work"));
    await act(async () => fake.queue[0]!.confirm());
    expect(seen.api.getNote(id)?.recording).toEqual(recording);
  });

  it("offline edits show at once and a restart doesn't send a waiting note twice", async () => {
    const fake = fakeCloud([cloudNote("a", "One", 1)], { offline: true });
    const first = await mount(fake.cloud);
    await act(async () => { first.seen.api.createNote("New"); });
    await act(async () => first.seen.api.updateNote("a", "One more"));
    expect(texts(first.seen.api).sort()).toEqual(["New", "One more"]);
    expect(first.seen.api.pending).toBe(2);
    await first.unmount();
    const { seen } = await mount(fake.cloud);
    expect(texts(seen.api).sort()).toEqual(["New", "One more"]);
    expect(fake.queue).toHaveLength(2);
  });

  it("sends a note Firestore lost track of after a restart", async () => {
    const note = { id: "d1", content: "Kept", createdAt: 1, updatedAt: 1, pinned: false };
    await AsyncStorage.setItem(localPartKey("u1"), JSON.stringify({ drafts: [note], recordings: {} }));
    const fake = fakeCloud();
    await mount(fake.cloud);
    expect(fake.queue).toMatchObject([{ kind: "create", id: "d1", content: "Kept" }]);
  });

  it("keeps a refused new note on the phone and tries again only after an edit", async () => {
    const fake = fakeCloud();
    const { seen } = await mount(fake.cloud);
    let id = "";
    await act(async () => { id = seen.api.createNote("New"); });
    await act(async () => fake.queue[0]!.refuse("permission-denied"));
    expect(texts(seen.api)).toEqual(["New"]);
    expect(seen.message).toMatch(/kept on this phone/);
    expect(fake.queue).toHaveLength(0);
    await act(async () => seen.api.updateNote(id, "New again"));
    expect(fake.queue).toMatchObject([{ kind: "create", id, content: "New again" }]);
  });

  it("keeps a refused edit as a phone copy", async () => {
    const fake = fakeCloud([cloudNote("a", "One", 1)]);
    const { seen } = await mount(fake.cloud);
    await act(async () => seen.api.updateNote("a", "One, edited"));
    await act(async () => fake.queue[0]!.refuse("permission-denied"));
    expect(texts(seen.api).sort()).toEqual(["One", "One, edited (phone copy)"]);
    expect(fake.queue).toHaveLength(0);
  });

  it("brings back a note deleted elsewhere with the text of the last edit", async () => {
    const fake = fakeCloud([cloudNote("a", "One", 1)]);
    const { seen } = await mount(fake.cloud);
    await act(async () => seen.api.updateNote("a", "One b"));
    await act(async () => seen.api.updateNote("a", "One bc"));
    await act(async () => fake.elsewhere(() => []));
    const [first, second] = fake.queue;
    await act(async () => first!.refuse("not-found"));
    await act(async () => second!.refuse("not-found"));
    expect(fake.queue).toMatchObject([{ kind: "create", id: "a", content: "One bc" }]);
    expect(texts(seen.api)).toEqual(["One bc"]);
  });

  it("never empties or deletes a note in the account", async () => {
    const fake = fakeCloud([cloudNote("a", "One", 1)]);
    const { seen } = await mount(fake.cloud);
    await act(async () => seen.api.updateNote("a", "  "));
    await act(async () => seen.api.deleteNote("a"));
    expect(seen.api.canDelete("a")).toBe(false);
    expect(fake.queue).toHaveLength(0);
    expect(texts(seen.api)).toEqual(["One"]);
  });

  it("doesn't send a note the security rules would refuse as too long", async () => {
    const fake = fakeCloud([cloudNote("a", "One", 1)]);
    const { seen } = await mount(fake.cloud);
    await act(async () => seen.api.updateNote("a", "x".repeat(100_001)));
    expect(fake.queue).toHaveLength(0);
    expect(seen.message).toMatch(/too long/);
  });

  it("undoes a delete of a note that never left the phone", async () => {
    const { seen } = await mount(fakeCloud().cloud);
    let id = "";
    await act(async () => { id = seen.api.createNote("\n#work"); });
    const note = seen.api.getNote(id)!;
    await act(async () => seen.api.deleteNote(id));
    expect(seen.api.notes).toHaveLength(0);
    await act(async () => seen.api.restoreNote(note));
    expect(texts(seen.api)).toEqual(["\n#work"]);
  });
});
