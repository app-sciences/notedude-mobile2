import {
  EMPTY_FILTER, addTag, backspace, completePartial, isFilterEmpty, partialTag, removeTag, setText, startTag, toggleTag,
} from "@/domain/filter";

describe("filter model", () => {
  it("adds tags without replacing, lowercased, once", () => {
    let f = addTag(EMPTY_FILTER, "#Work");
    f = addTag(f, "#ideas");
    f = addTag(f, "#work");
    expect(f.tags).toEqual(["#work", "#ideas"]);
  });

  it("toggles and removes tags", () => {
    let f = toggleTag(EMPTY_FILTER, "#work");
    f = toggleTag(f, "#ideas");
    f = toggleTag(f, "#work");
    expect(f.tags).toEqual(["#ideas"]);
    expect(removeTag(f, "#ideas").tags).toEqual([]);
  });

  it("backspace in an empty field removes the last tag only", () => {
    const f = { tags: ["#work", "#ideas"], text: "" };
    expect(backspace(f).tags).toEqual(["#work"]);
    expect(backspace({ ...f, text: "x" })).toEqual({ ...f, text: "x" });
  });

  it("turns a typed #tag into a chip when a space follows it", () => {
    expect(setText(EMPTY_FILTER, "call #Work ")).toEqual({ tags: ["#work"], text: "call " });
    expect(setText(EMPTY_FILTER, "call #wor")).toEqual({ tags: [], text: "call #wor" });
  });

  it("finds the tag being typed at the end", () => {
    expect(partialTag("call #ta")).toBe("#ta");
    expect(partialTag("#")).toBe("#");
    expect(partialTag("call #ta ")).toBeNull();
    expect(partialTag("call")).toBeNull();
    expect(partialTag("email@x#y")).toBeNull();
  });

  it("completes the tag being typed into a chip", () => {
    expect(completePartial({ tags: ["#a"], text: "call #ta" }, "#task-today")).toEqual({
      tags: ["#a", "#task-today"], text: "call ",
    });
  });

  it("knows when it is empty", () => {
    expect(isFilterEmpty(EMPTY_FILTER)).toBe(true);
    expect(isFilterEmpty({ tags: [], text: "  " })).toBe(true);
    expect(isFilterEmpty({ tags: ["#a"], text: "" })).toBe(false);
  });

  describe("the # button (spec §4.3)", () => {
    it("types # into an empty field", () => {
      expect(startTag(EMPTY_FILTER)).toEqual({ tags: [], text: "#" });
    });
    it("adds a space before # after a word", () => {
      expect(startTag({ tags: ["#work"], text: "milk" })).toEqual({ tags: ["#work"], text: "milk #" });
      expect(startTag({ tags: [], text: "milk " })).toEqual({ tags: [], text: "milk #" });
    });
    it("does nothing when a bare # is already being typed", () => {
      expect(startTag({ tags: [], text: "milk #" })).toEqual({ tags: [], text: "milk #" });
    });
    it("keeps a tag being typed as a chip, then starts the next one", () => {
      expect(startTag({ tags: [], text: "call #wo" })).toEqual({ tags: ["#wo"], text: "call #" });
    });
  });
});
