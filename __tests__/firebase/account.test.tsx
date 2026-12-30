import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import AccountScreen from "@/app/account";
import Home from "@/app/index";
import NoteScreen from "@/app/note/[id]";
import { localPartKey } from "@/store/cloudNotes";
import { FirebaseAccountProvider } from "@/store/firebaseAccount";
import { NotesSpace } from "@/store/space";
import { StatusProvider } from "@/store/status";

import { sampleNote } from "../../jest/fakeAccount";
import { cloudNote, fakeCloud, fakeFirebase } from "../../jest/fakeFirebase";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({ id: "a" }),
  Stack: { Screen: () => null },
}));
jest.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
jest.mock("@/store/player", () => ({ useRecordingPlayer: () => ({ playing: false, currentMs: 0, durationMs: 0, rate: 1 }) }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const USER = { uid: "u1", email: "lee@example.com" };
const deleteFiles = jest.fn();

const app = (firebase: ReturnType<typeof fakeFirebase>, el = <Home />) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <StatusProvider>
        <FirebaseAccountProvider firebase={firebase.services} deleteAccountFiles={deleteFiles}>
          <NotesSpace>{el}</NotesSpace>
        </FirebaseAccountProvider>
      </StatusProvider>
    </SafeAreaProvider>,
  );

beforeEach(async () => {
  deleteFiles.mockClear();
  await AsyncStorage.clear();
  await AsyncStorage.setItem("notedude:notes:v1", JSON.stringify([sampleNote("demo1", "Sample: groceries", 200)]));
});

describe("signing in with Firebase (spec §3.5)", () => {
  it("goes from sample notes to your notes and sends no sample note", async () => {
    const cloud = fakeCloud([cloudNote("a", "Real note", 1)]);
    await app(fakeFirebase(cloud));
    await waitFor(() => expect(screen.getByTestId("note-demo1")).toBeTruthy());
    await fireEvent.press(screen.getByTestId("sign-in"));
    await waitFor(() => expect(screen.getByTestId("note-a")).toBeTruthy());
    expect(screen.queryByTestId("note-demo1")).toBeNull();
    expect(screen.getByText("your notes · 1 note")).toBeTruthy();
    expect(cloud.queue).toHaveLength(0);
  });

  it("explains a build whose fingerprint isn't registered", async () => {
    const firebase = fakeFirebase(fakeCloud());
    (firebase.services.signIn as jest.Mock).mockRejectedValue(Object.assign(new Error("DEVELOPER_ERROR"), { code: "10" }));
    await app(firebase);
    await waitFor(() => expect(screen.getByTestId("sign-in")).toBeTruthy());
    await fireEvent.press(screen.getByTestId("sign-in"));
    await waitFor(() => expect(screen.getByText(/isn't registered with Firebase/)).toBeTruthy());
  });

  it("says who is signed in, and signing out clears the phone's copy after the notes stop listening", async () => {
    const firebase = fakeFirebase(fakeCloud([cloudNote("a", "Real note", 1)]), USER);
    await AsyncStorage.setItem(localPartKey("u1"), JSON.stringify({ drafts: [], recordings: {} }));
    await app(firebase, <AccountScreen />);
    await waitFor(() => expect(screen.getByTestId("account-email")).toHaveTextContent("lee@example.com"));
    await fireEvent.press(screen.getByTestId("sign-out"));
    await waitFor(() => expect(firebase.log).toEqual(["clearCopy", "signOut"]));
    expect(await AsyncStorage.getItem(localPartKey("u1"))).toBeNull();
    expect(await AsyncStorage.getItem("notedude:notes:v1")).toContain("Sample: groceries");
    expect(deleteFiles).toHaveBeenCalled();
  });

  it("says so when the sign-in ends by itself", async () => {
    const firebase = fakeFirebase(fakeCloud([cloudNote("a", "Real note", 1)]), USER);
    await app(firebase);
    await waitFor(() => expect(screen.getByTestId("note-a")).toBeTruthy());
    await act(async () => firebase.endSignIn());
    await waitFor(() => expect(screen.getByText(/your sign-in has ended/)).toBeTruthy());
  });
});

describe("an open note that changes elsewhere (spec §3.2)", () => {
  const input = () => screen.getByTestId("note-input").props.value;

  it("shows the new text and doesn't write the old one back on leaving", async () => {
    const cloud = fakeCloud([cloudNote("a", "One", 1)]);
    const view = await app(fakeFirebase(cloud, USER), <NoteScreen />);
    await waitFor(() => expect(input()).toBe("One"));
    await act(async () => cloud.elsewhere(() => [cloudNote("a", "Changed elsewhere", 2)]));
    await waitFor(() => expect(input()).toBe("Changed elsewhere"));
    await view.unmount();
    expect(cloud.cloud.update).not.toHaveBeenCalled();
  });

  it("keeps what is being typed", async () => {
    const cloud = fakeCloud([cloudNote("a", "One", 1)]);
    await app(fakeFirebase(cloud, USER), <NoteScreen />);
    await waitFor(() => expect(input()).toBe("One"));
    await fireEvent.changeText(screen.getByTestId("note-input"), "One and typing");
    await act(async () => cloud.elsewhere(() => [cloudNote("a", "Changed elsewhere", 2)]));
    expect(input()).toBe("One and typing");
    await waitFor(() => expect(cloud.queue).toMatchObject([{ kind: "update", content: "One and typing" }]));
  });
});
