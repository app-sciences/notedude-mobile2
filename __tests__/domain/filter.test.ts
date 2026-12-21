import {
  EMPTY_FILTER, addTag, backspace, completePartial, isFilterEmpty, partialTag, removeTag, setText, toggleTag,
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
    expect(completePartial({ tags: ["#a"], text: "call #ta" }, "#tasks-today")).toEqual({
      tags: ["#a", "#tasks-today"], text: "call ",
    });
  });

  it("knows when it is empty", () => {
    expect(isFilterEmpty(EMPTY_FILTER)).toBe(true);
    expect(isFilterEmpty({ tags: [], text: "  " })).toBe(true);
    expect(isFilterEmpty({ tags: ["#a"], text: "" })).toBe(false);
  });
});
