import { fireEvent, render, screen } from "@testing-library/react-native";

import { TagChipRow } from "@/components/TagChipRow";

describe("TagChipRow", () => {
  it("adds a tag on tap and shows picked chips as selected", async () => {
    const onPress = jest.fn();
    await render(<TagChipRow tags={["#work", "#ideas"]} picked={["#ideas"]} onPress={onPress} />);

    await fireEvent.press(screen.getByTestId("chip-#work"));
    expect(onPress).toHaveBeenCalledWith("#work");

    expect(screen.getByTestId("chip-#ideas")).toHaveProp("accessibilityState", { selected: true });
    expect(screen.getByTestId("chip-#work")).toHaveProp("accessibilityState", { selected: false });
  });

  it("keeps the order it is given, picked or not, with no extra chips", async () => {
    await render(<TagChipRow tags={["#b", "#a", "#c"]} picked={["#c"]} onPress={jest.fn()} />);
    const ids = screen.getAllByRole("button").map((b) => b.props.testID);
    expect(ids).toEqual(["chip-#b", "chip-#a", "chip-#c"]);
  });

  it("draws a divider between the recent tags and the A-to-Z rest", async () => {
    await render(<TagChipRow tags={["#b", "#a", "#c"]} recentCount={2} picked={[]} onPress={jest.fn()} />);
    expect(screen.getByTestId("chip-divider")).toBeTruthy();
  });

  it("draws no divider when every tag is recent", async () => {
    await render(<TagChipRow tags={["#b", "#a"]} recentCount={2} picked={[]} onPress={jest.fn()} />);
    expect(screen.queryByTestId("chip-divider")).toBeNull();
  });

  it("says so when there are no tags to show", async () => {
    await render(<TagChipRow tags={[]} picked={[]} onPress={jest.fn()} emptyLabel="no tag like that yet" />);
    expect(screen.getByText("no tag like that yet")).toBeTruthy();
  });
});
