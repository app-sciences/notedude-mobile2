import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { Alert } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import AccountScreen from "@/app/account";
import Home from "@/app/index";
import { SESSION_KEY } from "@/account/session";
import { AccountProvider } from "@/store/account";
import { NotesSpace } from "@/store/space";
import { StatusProvider } from "@/store/status";

import { fakeAccount, sampleNote } from "../../jest/fakeAccount";
import { SERVER, serverNote } from "../../jest/fakeServer";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() } }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const SAMPLE = [sampleNote("demo1", "Sample: groceries\n#home", 200), sampleNote("demo2", "Sample: trip ideas\n#travel", 100)];

function renderApp(account: ReturnType<typeof fakeAccount>, screenEl = <Home />) {
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <StatusProvider>
        <AccountProvider deps={account.deps}>
          <NotesSpace sendDelayMs={0}>{screenEl}</NotesSpace>
        </AccountProvider>
      </StatusProvider>
    </SafeAreaProvider>,
  );
}

const listed = () => within(screen.getByTestId("note-list")).queryAllByTestId(/^note-/).map((n) => n.props.testID);

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem("notedude:notes:v1", JSON.stringify(SAMPLE));
});

describe("signed out: sample notes (spec §3.5)", () => {
  it("says the notes are samples, offers Sign in, and talks to no server", async () => {
    const account = fakeAccount();
    await renderApp(account);
    await waitFor(() => expect(listed()).toEqual(["note-demo1", "note-demo2"]));
    expect(screen.getByText("sample notes")).toBeTruthy();
    expect(screen.getByTestId("sign-in")).toBeTruthy();
    expect(screen.getByText("sample notes on this phone · 2 notes")).toBeTruthy();
    expect(account.calls).toEqual([]);
  });
});

describe("signing in (spec §3.5, §5.1)", () => {
  it("shows your account's notes and never sends a sample note", async () => {
    const account = fakeAccount([serverNote("r1", "Real note\n#work", 5_000_000)]);
    await renderApp(account);
    await waitFor(() => expect(screen.getByTestId("sign-in")).toBeTruthy());
    await fireEvent.press(screen.getByTestId("sign-in"));
    await waitFor(() => expect(listed()).toEqual(["note-r1"]));
    expect(screen.getByTestId("account")).toBeTruthy();
    expect(screen.queryByTestId("sign-in")).toBeNull();
    expect(screen.getByText("your notes · 1 note")).toBeTruthy();
    expect(account.toolCalls().map((t) => t.name)).toEqual(["list_notes"]);
    expect(JSON.parse((await AsyncStorage.getItem("notedude:notes:v1"))!)).toEqual(SAMPLE);
  });

  it("stays on the sample notes, quietly, when the sheet is closed", async () => {
    const account = fakeAccount();
    account.open.mockResolvedValueOnce({ type: "cancel" } as never);
    await renderApp(account);
    await waitFor(() => expect(screen.getByTestId("sign-in")).toBeTruthy());
    await fireEvent.press(screen.getByTestId("sign-in"));
    await waitFor(() => expect(account.open).toHaveBeenCalled());
    expect(screen.getByTestId("sign-in")).toBeTruthy();
    expect(account.store.data.has(SESSION_KEY)).toBe(false);
  });

  it("starts with your notes when a sign-in is saved", async () => {
    const account = fakeAccount([serverNote("r1", "Real note", 5_000_000)]);
    account.store.data.set(
      SESSION_KEY,
      JSON.stringify({
        server: SERVER, clientId: "client-1", redirectUri: "exp://x/--/oauth", tokenEndpoint: `${SERVER}/oauth/token`,
        tokens: { accessToken: "at", refreshToken: "rt", expiresAt: Date.now() + 3_600_000 },
      }),
    );
    await renderApp(account);
    await waitFor(() => expect(listed()).toEqual(["note-r1"]));
    expect(screen.getByTestId("account")).toBeTruthy();
  });
});

async function signedIn(account: ReturnType<typeof fakeAccount>, el = <AccountScreen />) {
  account.store.data.set(
    SESSION_KEY,
    JSON.stringify({
      server: SERVER, clientId: "client-1", redirectUri: "exp://x/--/oauth", tokenEndpoint: `${SERVER}/oauth/token`,
      revocationEndpoint: `${SERVER}/oauth/revoke`,
      tokens: { accessToken: "at", refreshToken: "rt", expiresAt: Date.now() + 3_600_000 },
    }),
  );
  await renderApp(account, el);
}

describe("the Account sheet and signing out (spec §3.5, §5.1)", () => {
  it("signs out at once when everything has reached the account, and forgets the account's copy", async () => {
    const account = fakeAccount([serverNote("r1", "Real note", 5_000_000)]);
    await signedIn(account);
    await waitFor(() => expect(screen.getByText("Signed in to notedude")).toBeTruthy());
    expect(screen.getByText(/notedude\.test/)).toBeTruthy();
    await waitFor(() => expect(account.toolCalls().length).toBe(1));
    await fireEvent.press(screen.getByTestId("sign-out"));
    await waitFor(() => expect(account.store.data.has(SESSION_KEY)).toBe(false));
    expect(account.calls.some((c) => c.url === `${SERVER}/oauth/revoke`)).toBe(true);
    expect(await AsyncStorage.getItem("notedude:account:notes:v1")).toBeNull();
    expect(account.deps.deleteAccountFiles).toHaveBeenCalled();
    expect(JSON.parse((await AsyncStorage.getItem("notedude:notes:v1"))!)).toEqual(SAMPLE);
  });

  it("ends the newest sign-in on the server, after the phone renewed it", async () => {
    const account = fakeAccount();
    await signedIn(account);
    await waitFor(() => expect(screen.getByTestId("sign-out")).toBeTruthy());
    // A renewal saved new tokens in the Keychain since the app started.
    const saved = JSON.parse(account.store.data.get(SESSION_KEY)!);
    account.store.data.set(SESSION_KEY, JSON.stringify({ ...saved, tokens: { ...saved.tokens, refreshToken: "rt-renewed" } }));
    await fireEvent.press(screen.getByTestId("sign-out"));
    await waitFor(() => expect(account.store.data.has(SESSION_KEY)).toBe(false));
    const revoke = account.calls.find((c) => c.url === `${SERVER}/oauth/revoke`)!;
    expect(new URLSearchParams(revoke.body).get("token")).toBe("rt-renewed");
  });

  it("asks first when changes haven't reached the account yet", async () => {
    await AsyncStorage.setItem("notedude:account:notes:v1", JSON.stringify([
      { id: "r1", content: "Edited", createdAt: 1, updatedAt: 2, pinned: false, remoteId: "r1", remoteUpdatedAt: 1 },
    ]));
    await AsyncStorage.setItem("notedude:account:outbox:v1", JSON.stringify([{ kind: "update", id: "r1" }]));
    const account = fakeAccount();
    const offline = account.deps.fetchFn;
    // The account can't be reached, so the change keeps waiting.
    (account.deps as { fetchFn: unknown }).fetchFn = async (url: string, init?: object) =>
      url.endsWith("/mcp") ? Promise.reject(new TypeError("Network request failed")) : offline(url, init as never);
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    await signedIn(account);
    await waitFor(() => expect(screen.getByText("1 change waiting to reach your account")).toBeTruthy());
    await fireEvent.press(screen.getByTestId("sign-out"));
    expect(alert).toHaveBeenCalledWith(
      "1 change hasn't reached your account yet. Sign out anyway?",
      undefined,
      expect.any(Array),
    );
    expect(account.store.data.has(SESSION_KEY)).toBe(true);
    const buttons = alert.mock.calls[0]![2] as { text: string; onPress?: () => void }[];
    await act(async () => buttons.find((b) => b.text === "Sign out")!.onPress!());
    await waitFor(() => expect(account.store.data.has(SESSION_KEY)).toBe(false));
    alert.mockRestore();
  });
});
