import { fireEvent, render, screen } from "@testing-library/react-native";

import { ListenView } from "@/components/ListenView";
import { NoteTagBar } from "@/components/NoteTagBar";

describe("NoteTagBar", () => {
  it("shows a # key and recent tags when not typing a tag", async () => {
    const onHash = jest.fn();
    const onPickTag = jest.fn();
    await render(<NoteTagBar completing={false} tags={["#ideas"]} onHash={onHash} onPickTag={onPickTag} />);
    await fireEvent.press(screen.getByLabelText("Type a tag"));
    expect(onHash).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("Add #ideas"));
    expect(onPickTag).toHaveBeenCalledWith("#ideas");
  });

  it("shows completions, without the # key, while typing a tag", async () => {
    const onPickTag = jest.fn();
    await render(<NoteTagBar completing tags={["#tasks-today"]} onHash={jest.fn()} onPickTag={onPickTag} />);
    expect(screen.queryByLabelText("Type a tag")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Complete #tasks-today"));
    expect(onPickTag).toHaveBeenCalledWith("#tasks-today");
  });
});

describe("ListenView", () => {
  const words = ["Okay", "for", "the", "demo"].map((text, i) => ({ text, startMs: i * 400, endMs: i * 400 + 300 }));

  it("jumps to a word on tap", async () => {
    const onWordPress = jest.fn();
    await render(<ListenView words={words} current={1} onWordPress={onWordPress} />);
    await fireEvent.press(screen.getByTestId("word-3"));
    expect(onWordPress).toHaveBeenCalledWith(3);
  });

  it("highlights the word being spoken", async () => {
    await render(<ListenView words={words} current={1} onWordPress={jest.fn()} />);
    const style = (id: string) => [screen.getByTestId(id).props.style].flat().filter(Boolean);
    expect(style("word-1").some((s) => s.backgroundColor)).toBe(true);
    expect(style("word-2").some((s) => s.backgroundColor)).toBe(false);
  });
});
