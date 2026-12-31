// AsyncStorage has no native module under Jest: use the package's in-memory mock.
jest.mock("@react-native-async-storage/async-storage", () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

// Swiping needs the phone's UI thread, which Jest doesn't have. The app uses only these two parts of
// Reanimated (its own mock doesn't load under jest-expo with SDK 58); for the row see the stand-in.
jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: { View: jest.requireActual("react-native").View },
  useAnimatedStyle: (style: () => object) => style(),
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("react-native-gesture-handler/ReanimatedSwipeable", () => require("./fakeSwipeable"));
