import { completeTagAt, insertAtCaret, partialTagAt } from "@/domain/editor";

describe("partialTagAt", () => {
  it("finds # and letters right before the cursor", () => {
    expect(partialTagAt("Buy milk #ta", 12)).toEqual({ start: 9, query: "#ta" });
    expect(partialTagAt("#", 1)).toEqual({ start: 0, query: "#" });
  });
  it("needs the # to start a word", () => {
    expect(partialTagAt("a#ta", 4)).toBeNull();
  });
  it("is null when the cursor is not inside a tag", () => {
    expect(partialTagAt("Buy milk #tasks ", 16)).toBeNull();
    expect(partialTagAt("Buy milk", 8)).toBeNull();
  });
  it("looks only at the text before the cursor", () => {
    expect(partialTagAt("Buy #ta milk", 7)).toEqual({ start: 4, query: "#ta" });
  });
});

describe("completeTagAt", () => {
  it("replaces the partial tag and adds a space", () => {
    expect(completeTagAt("Buy milk #ta", 12, "#tasks-today")).toEqual({
      text: "Buy milk #tasks-today ", caret: 22,
    });
  });
  it("does not double a space that is already there", () => {
    expect(completeTagAt("Buy #ta milk", 7, "#tasks-today")).toEqual({
      text: "Buy #tasks-today milk", caret: 17,
    });
  });
});

describe("insertAtCaret", () => {
  it("inserts a tag as its own word", () => {
    expect(insertAtCaret("Buy milk", 8, "#ideas")).toEqual({ text: "Buy milk #ideas ", caret: 16 });
    expect(insertAtCaret("", 0, "#ideas")).toEqual({ text: "#ideas ", caret: 7 });
  });
  it("inserts a bare # ready for letters", () => {
    expect(insertAtCaret("Buy milk", 8, "#")).toEqual({ text: "Buy milk #", caret: 10 });
    expect(insertAtCaret("Buy milk ", 9, "#")).toEqual({ text: "Buy milk #", caret: 10 });
  });
});
