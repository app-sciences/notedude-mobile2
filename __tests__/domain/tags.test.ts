import { appendTag, extractTagNames, extractTags, hasExactTag, isArchived } from "@/domain/tags";
import type { Note } from "@/domain/types";

const note = (id: string, content: string, updatedAt: number, extra: Partial<Note> = {}): Note => ({
  id, content, createdAt: updatedAt, updatedAt, pinned: false, ...extra,
});

describe("extractTagNames", () => {
  it("finds tags in order, lowercased and without repeats", () => {
    expect(extractTagNames("Call Sam #Work about #tasks-today and #work again")).toEqual(["#work", "#tasks-today"]);
  });
  it("returns nothing for text without tags", () => {
    expect(extractTagNames("no tags here, just a # sign")).toEqual([]);
  });
});

describe("hasExactTag", () => {
  it("matches a whole tag only, ignoring case", () => {
    expect(hasExactTag("Notes #Work.", "#work")).toBe(true);
    expect(hasExactTag("Notes #workshop", "#work")).toBe(false);
    expect(hasExactTag("Notes #work-stuff", "#work")).toBe(false);
  });
});

describe("isArchived", () => {
  it("is true only when the note carries #archived", () => {
    expect(isArchived({ content: "old #archived" })).toBe(true);
    expect(isArchived({ content: "old #archived-ish" })).toBe(false);
  });
});

describe("appendTag", () => {
  it("adds a tag with one space and never twice", () => {
    expect(appendTag("Buy milk", "#tasks-inbox")).toBe("Buy milk #tasks-inbox");
    expect(appendTag("", "#ideas")).toBe("#ideas");
    expect(appendTag("Line\n", "#ideas")).toBe("Line\n#ideas");
    expect(appendTag("Buy milk #tasks-inbox", "#tasks-inbox")).toBe("Buy milk #tasks-inbox");
  });
});

describe("extractTags", () => {
  it("orders tags by the newest note carrying them, then by name, with counts", () => {
    const notes = [
      note("a", "one #work #ideas", 100),
      note("b", "two #ideas", 300),
      note("c", "three #reading #alpha", 200),
    ];
    expect(extractTags(notes)).toEqual([
      { tag: "#ideas", lastUsed: 300, count: 2 },
      { tag: "#alpha", lastUsed: 200, count: 1 },
      { tag: "#reading", lastUsed: 200, count: 1 },
      { tag: "#work", lastUsed: 100, count: 1 },
    ]);
  });
});
