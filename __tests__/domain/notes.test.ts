import { formatDuration, formatWhen, inheritedContent, isBlankNote, noteSnippet, noteTitle } from "@/domain/notes";
import { wordIndexAt } from "@/domain/words";

describe("noteTitle and noteSnippet", () => {
  it("uses the first and second non-empty lines", () => {
    expect(noteTitle("\n  Call Sam  \n\nAbout March\nmore")).toBe("Call Sam");
    expect(noteSnippet("\n  Call Sam  \n\nAbout March\nmore")).toBe("About March");
  });
  it("names empty notes", () => {
    expect(noteTitle("")).toBe("New note");
    expect(noteSnippet("Only a title")).toBe("");
  });
  it("calls an empty voice note a voice note", () => {
    expect(noteTitle("", true)).toBe("Voice note");
  });
});

describe("formatWhen", () => {
  const now = new Date(2026, 11, 21, 15, 0).getTime();
  const at = (d: number, h: number, m = 0, y = 2026, mo = 11) => new Date(y, mo, d, h, m).getTime();
  it("is relative within a day", () => {
    expect(formatWhen(now - 20_000, now)).toBe("now");
    expect(formatWhen(now - 5 * 60_000, now)).toBe("5m");
    expect(formatWhen(at(21, 11), now)).toBe("4h");
    expect(formatWhen(at(20, 16), now)).toBe("23h");
  });
  it("uses the weekday within a week, then the date", () => {
    expect(formatWhen(at(17, 9), now)).toBe("Thu");
    expect(formatWhen(at(2, 9), now)).toBe("2 Dec");
    expect(formatWhen(at(2, 9, 0, 2025), now)).toBe("2 Dec 2025");
  });
});

describe("formatDuration", () => {
  it("shows m:ss and h:mm:ss", () => {
    expect(formatDuration(42_400)).toBe("0:42");
    expect(formatDuration(725_000)).toBe("12:05");
    expect(formatDuration(3_723_000)).toBe("1:02:03");
  });
});

describe("wordIndexAt", () => {
  const words = [
    { text: "Okay", startMs: 0, endMs: 300 },
    { text: "for", startMs: 400, endMs: 550 },
    { text: "the", startMs: 600, endMs: 700 },
  ];
  it("finds the word being spoken", () => {
    expect(wordIndexAt(words, 0)).toBe(0);
    expect(wordIndexAt(words, 450)).toBe(1);
    expect(wordIndexAt(words, 580)).toBe(1);
    expect(wordIndexAt(words, 5000)).toBe(2);
  });
  it("is -1 before the first word and for no words", () => {
    expect(wordIndexAt([{ text: "x", startMs: 100, endMs: 200 }], 50)).toBe(-1);
    expect(wordIndexAt([], 50)).toBe(-1);
  });
});

describe("inheritedContent", () => {
  it("puts picked tags under an empty title line, never #archived", () => {
    expect(inheritedContent(["#work", "#archived", "#ideas"])).toBe("\n#work #ideas");
    expect(inheritedContent([])).toBe("");
  });
});

describe("isBlankNote", () => {
  it("is blank with only tags or nothing, unless it has a recording", () => {
    expect(isBlankNote("\n#work #ideas", false)).toBe(true);
    expect(isBlankNote("  ", false)).toBe(true);
    expect(isBlankNote("Buy milk #work", false)).toBe(false);
    expect(isBlankNote("", true)).toBe(false);
  });
});
