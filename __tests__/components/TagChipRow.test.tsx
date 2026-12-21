import { fireEvent, render, screen } from "@testing-library/react-native";

import { TagChipRow } from "@/components/TagChipRow";

describe("TagChipRow", () => {
  it("adds a tag on tap and opens all tags from the # chip", async () => {
    const onPress = jest.fn();
    const onOpenAll = jest.fn();
    await render(<TagChipRow tags={["#work", "#ideas"]} picked={["#ideas"]} onPress={onPress} onOpenAll={onOpenAll} />);

    await fireEvent.press(screen.getByTestId("chip-#work"));
    expect(onPress).toHaveBeenCalledWith("#work");

    expect(screen.getByTestId("chip-#ideas")).toHaveProp("accessibilityState", { selected: true });
    expect(screen.getByTestId("chip-#work")).toHaveProp("accessibilityState", { selected: false });

    await fireEvent.press(screen.getByLabelText("All tags"));
    expect(onOpenAll).toHaveBeenCalled();
  });

  it("keeps the order it is given, picked or not", async () => {
    await render(<TagChipRow tags={["#b", "#a", "#c"]} picked={["#c"]} onPress={jest.fn()} onOpenAll={jest.fn()} />);
    const ids = screen.getAllByRole("button").map((b) => b.props.testID);
    expect(ids).toEqual(["chip-#b", "chip-#a", "chip-#c", "chip-all-tags"]);
  });
});
