import { useColorScheme } from "react-native";

export interface Palette {
  readonly bg: string;
  readonly surface: string;
  readonly surface2: string;
  readonly border: string;
  readonly text: string;
  readonly text2: string;
  readonly text3: string;
  readonly accent: string;
  readonly accentText: string;
  readonly accentBg: string;
  readonly onAccent: string;
  readonly rec: string;
  readonly ok: string;
  readonly highlight: string;
}

const dark: Palette = {
  bg: "#0e0e0d",
  surface: "#161615",
  surface2: "#1f1f1d",
  border: "#2a2a27",
  text: "#ecece8",
  text2: "#a3a39b",
  text3: "#8b8b84",
  accent: "#8d8ad4",
  accentText: "#a6a3e6",
  accentBg: "#2c2b58",
  onAccent: "#15142b",
  rec: "#ff7a6b",
  ok: "#8fbf8c",
  highlight: "#3a3880",
};

const light: Palette = {
  bg: "#f7f7f4",
  surface: "#ffffff",
  surface2: "#efefea",
  border: "#e2e2dc",
  text: "#1b1b19",
  text2: "#5c5c56",
  text3: "#6b6b64",
  accent: "#5b58a8",
  accentText: "#4b4896",
  accentBg: "#e6e5f6",
  onAccent: "#ffffff",
  rec: "#d4483a",
  ok: "#3f7a3c",
  highlight: "#d9d7f5",
};

export const fonts = {
  mono: "FiraCode_400Regular",
  monoMedium: "FiraCode_500Medium",
};

export function useTheme(): Palette {
  return useColorScheme() === "light" ? light : dark;
}
