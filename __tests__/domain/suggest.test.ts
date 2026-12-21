import { suggestTags } from "@/domain/suggest";

const usage = ["#tasks-today", "#ideas", "#travel", "#work", "#status"].map((tag, i) => ({
  tag, lastUsed: 100 - i, count: 1,
}));

describe("suggestTags", () => {
  it("shows every tag, most recent first, for a bare #", () => {
    expect(suggestTags(usage, "#")).toEqual(["#tasks-today", "#ideas", "#travel", "#work", "#status"]);
  });
  it("puts tags that start with the letters before tags that contain them", () => {
    expect(suggestTags(usage, "#ta")).toEqual(["#tasks-today", "#status"]);
  });
  it("ignores case and leaves out excluded tags", () => {
    expect(suggestTags(usage, "#T", ["#tasks-today"])).toEqual(["#travel", "#status"]);
  });
  it("limits the list when asked", () => {
    expect(suggestTags(usage, "#", [], 2)).toEqual(["#tasks-today", "#ideas"]);
  });
});
