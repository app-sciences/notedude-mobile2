import { filterTerms, matchesTerms, visibleNotes } from "@/domain/query";
import { EMPTY_FILTER } from "@/domain/filter";
import type { Note } from "@/domain/types";

const note = (id: string, content: string, t: number, extra: Partial<Note> = {}): Note => ({
  id, content, createdAt: t, updatedAt: t, pinned: false, ...extra,
});

describe("matchesTerms (same rules as the web app)", () => {
  it("needs every term to match", () => {
    expect(matchesTerms("Lisbon trip #travel #ideas", ["#travel", "#ideas"])).toBe(true);
    expect(matchesTerms("Lisbon trip #travel", ["#travel", "#ideas"])).toBe(false);
  });
  it("matches words anywhere, ignoring case", () => {
    expect(matchesTerms("Call Sam about the proposal", ["sam", "PROP"])).toBe(true);
  });
  it("matches tags as whole tags", () => {
    expect(matchesTerms("Plan #workshop", ["#work"])).toBe(false);
  });
  it("matches everything with no terms", () => {
    expect(matchesTerms("anything", [])).toBe(true);
  });
});

describe("filterTerms", () => {
  it("combines picked tags and typed words", () => {
    expect(filterTerms({ tags: ["#work"], text: "  call   sam " })).toEqual(["#work", "call", "sam"]);
  });
  it("ignores a tag still being typed at the end", () => {
    expect(filterTerms({ tags: [], text: "call #wo" })).toEqual(["call"]);
    expect(filterTerms({ tags: [], text: "#" })).toEqual([]);
  });
});

describe("visibleNotes", () => {
  const notes = [
    note("old", "Old idea #ideas", 100),
    note("pinned", "Running note #log", 50, { pinned: true }),
    note("new", "New idea #ideas #work", 300),
    note("gone", "Gone #ideas #archived", 400),
  ];

  it("with no filter: pinned first, then newest created, archived hidden", () => {
    expect(visibleNotes(notes, EMPTY_FILTER).map((n) => n.id)).toEqual(["pinned", "new", "old"]);
  });

  it("with a filter: matching notes, newest edited first", () => {
    const ids = visibleNotes(notes, { tags: ["#ideas"], text: "" }).map((n) => n.id);
    expect(ids).toEqual(["new", "old"]);
  });

  it("two tags mean notes that have both", () => {
    expect(visibleNotes(notes, { tags: ["#ideas", "#work"], text: "" }).map((n) => n.id)).toEqual(["new"]);
  });

  it("shows archived notes only when #archived is picked", () => {
    expect(visibleNotes(notes, { tags: ["#archived"], text: "" }).map((n) => n.id)).toEqual(["gone"]);
  });
});
