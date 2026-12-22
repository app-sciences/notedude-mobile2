import { suggestTags, tagGroups } from "@/domain/suggest";

/** Tags in recency order: the first was used last. */
const usageOf = (tags: string[]) => tags.map((tag, i) => ({ tag, lastUsed: 1000 - i, count: 1 }));

describe("tagGroups (chip row order, spec §4.1)", () => {
  const usage = usageOf(["#task-today", "#ideas", "#travel", "#work", "#status", "#zebra", "#alpha", "#beta"]);

  it("puts the five most recently used tags first, then the rest A to Z", () => {
    expect(tagGroups(usage, null)).toEqual({
      tags: ["#task-today", "#ideas", "#travel", "#work", "#status", "#alpha", "#beta", "#zebra"],
      recentCount: 5,
    });
  });

  it("has only a recent group when there are five tags or fewer", () => {
    expect(tagGroups(usageOf(["#b", "#a"]), null)).toEqual({ tags: ["#b", "#a"], recentCount: 2 });
    expect(tagGroups([], null)).toEqual({ tags: [], recentCount: 0 });
  });

  it("gives the same order for a bare #", () => {
    expect(tagGroups(usage, "#")).toEqual(tagGroups(usage, null));
  });

  it("leaves out picked tags before choosing the recent five", () => {
    expect(tagGroups(usage, null, ["#ideas"])).toEqual({
      tags: ["#task-today", "#travel", "#work", "#status", "#zebra", "#alpha", "#beta"],
      recentCount: 5,
    });
  });
});

describe("tagGroups while typing (spec §4.3)", () => {
  // Recency order. Tags containing "ta": tax, data, taco, beta, tango, meta, tar, iota, tab.
  const usage = usageOf(["#work", "#tax", "#data", "#taco", "#beta", "#tango", "#meta", "#alpha", "#tar", "#iota", "#tab"]);

  it("keeps tags that contain the letters: five most recent, then starting-with A to Z, then containing A to Z", () => {
    expect(tagGroups(usage, "#ta")).toEqual({
      tags: ["#tax", "#data", "#taco", "#beta", "#tango", "#tab", "#tar", "#iota", "#meta"],
      recentCount: 5,
    });
  });

  it("ignores case", () => {
    expect(tagGroups(usage, "#TA")).toEqual(tagGroups(usage, "#ta"));
  });

  it("offers #archived last when asked and it matches", () => {
    expect(tagGroups(usageOf(["#work", "#travel"]), "#ar", [], { archived: true }).tags).toEqual(["#archived"]);
    expect(tagGroups(usageOf(["#work", "#travel"]), "#", [], { archived: true }).tags).toEqual([
      "#work", "#travel", "#archived",
    ]);
    expect(tagGroups(usageOf(["#work"]), "#ar", [], { archived: false }).tags).toEqual([]);
    expect(tagGroups(usageOf(["#work"]), "#ar", ["#archived"], { archived: true }).tags).toEqual([]);
  });

  it("does not offer #archived in the idle row", () => {
    expect(tagGroups(usageOf(["#work"]), null, [], { archived: true }).tags).toEqual(["#work"]);
  });
});

describe("suggestTags (note tag bar)", () => {
  const usage = usageOf(["#task-today", "#ideas", "#travel", "#work", "#status"]);

  it("uses the same order and leaves out excluded tags", () => {
    expect(suggestTags(usage, "#t", ["#task-today"])).toEqual(["#travel", "#status"]);
  });

  it("limits the list when asked", () => {
    expect(suggestTags(usage, "#", [], 2)).toEqual(["#task-today", "#ideas"]);
  });
});
