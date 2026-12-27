import { editedFields, newNoteDoc, readNoteDoc } from "@/firebase/noteDoc";

describe("the Firestore note document (spec §5.2)", () => {
  it("writes exactly the fields the security rules allow, with their types", () => {
    const doc = newNoteDoc({ content: "Call Sam #task", createdAt: 5 }, "SERVER_TIME");
    expect(doc).toEqual({ content: "Call Sam #task", pinned: false, tagPinned: false, createdAt: 5, updatedAt: "SERVER_TIME" });
  });

  it("an edit leaves pins and the creation time alone", () => {
    expect(editedFields("New text", "SERVER_TIME")).toEqual({ content: "New text", updatedAt: "SERVER_TIME" });
  });

  it("reads times stored as milliseconds or as a Firestore timestamp", () => {
    const at = { toMillis: () => 7_000 };
    expect(readNoteDoc("n1", { content: "Hi", pinned: true, tagPinned: false, createdAt: 5_000, updatedAt: at }, true)).toEqual({
      id: "n1", content: "Hi", pinned: true, createdAt: 5_000, updatedAt: 7_000, waiting: true,
    });
  });

  it("survives a document with missing fields", () => {
    expect(readNoteDoc("n1", {}, false)).toMatchObject({ content: "", pinned: false, createdAt: 0, updatedAt: 0 });
  });
});
