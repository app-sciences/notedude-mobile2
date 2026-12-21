import { fireEvent, render, screen } from "@testing-library/react-native";

import { TagSheetView } from "@/components/TagSheetView";

const usage = [
  { tag: "#ideas", lastUsed: 3, count: 4 },
  { tag: "#work", lastUsed: 2, count: 3 },
  { tag: "#travel", lastUsed: 1, count: 1 },
];
// Pretend each picked tag halves the notes.
const countFor = (picked: readonly string[]) => Math.floor(8 / 2 ** picked.length);

describe("TagSheetView", () => {
  it("picks several tags with checkmarks and shows the live count", async () => {
    const onApply = jest.fn();
    await render(<TagSheetView usage={usage} initialPicked={["#ideas"]} countFor={countFor} onApply={onApply} />);
    expect(screen.getByTestId("sheet-row-#ideas")).toHaveProp("accessibilityState", { checked: true });
    expect(screen.getByText("Show 4 notes")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("sheet-row-#work"));
    expect(screen.getByText("Show 2 notes")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("sheet-apply"));
    expect(onApply).toHaveBeenCalledWith(["#ideas", "#work"]);
  });

  it("unpicks on a second tap and clears all", async () => {
    await render(<TagSheetView usage={usage} initialPicked={["#ideas", "#work"]} countFor={countFor} onApply={jest.fn()} />);
    await fireEvent.press(screen.getByTestId("sheet-row-#work"));
    expect(screen.getByTestId("sheet-row-#work")).toHaveProp("accessibilityState", { checked: false });
    await fireEvent.press(screen.getByTestId("sheet-clear"));
    expect(screen.getByText("Show all notes")).toBeTruthy();
  });

  it("narrows the list with the filter box, with or without #", async () => {
    await render(<TagSheetView usage={usage} initialPicked={[]} countFor={countFor} onApply={jest.fn()} />);
    await fireEvent.changeText(screen.getByTestId("sheet-filter"), "#tr");
    expect(screen.getByTestId("sheet-row-#travel")).toBeTruthy();
    expect(screen.queryByTestId("sheet-row-#work")).toBeNull();
  });
});
