import { fireEvent, render, screen } from "@testing-library/react-native";

import { SearchField } from "@/components/SearchField";

const handlers = () => ({
  onChangeText: jest.fn(),
  onRemoveTag: jest.fn(),
  onBackspaceEmpty: jest.fn(),
  onClear: jest.fn(),
});

describe("SearchField", () => {
  it("shows picked tags as chips that remove themselves on tap", async () => {
    const h = handlers();
    await render(<SearchField filter={{ tags: ["#work", "#ideas"], text: "" }} {...h} />);
    await fireEvent.press(screen.getByLabelText("Remove #ideas"));
    expect(h.onRemoveTag).toHaveBeenCalledWith("#ideas");
  });

  it("removes the last tag on backspace in an empty field, not while there is text", async () => {
    const h = handlers();
    const { rerender } = await render(<SearchField filter={{ tags: ["#work"], text: "" }} {...h} />);
    await fireEvent(screen.getByTestId("search-input"), "keyPress", { nativeEvent: { key: "Backspace" } });
    expect(h.onBackspaceEmpty).toHaveBeenCalledTimes(1);

    await rerender(<SearchField filter={{ tags: ["#work"], text: "sam" }} {...h} />);
    await fireEvent(screen.getByTestId("search-input"), "keyPress", { nativeEvent: { key: "Backspace" } });
    expect(h.onBackspaceEmpty).toHaveBeenCalledTimes(1);
  });

  it("offers Clear only when there is something to clear", async () => {
    const h = handlers();
    const { rerender } = await render(<SearchField filter={{ tags: [], text: "" }} {...h} />);
    expect(screen.queryByLabelText("Clear search")).toBeNull();
    await rerender(<SearchField filter={{ tags: [], text: "sam" }} {...h} />);
    await fireEvent.press(screen.getByLabelText("Clear search"));
    expect(h.onClear).toHaveBeenCalled();
  });
});
