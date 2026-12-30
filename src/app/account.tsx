// The Account sheet (spec §3.5): who you're signed in to, whether changes are waiting, Sign out.
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { useAccount } from "@/store/account";
import { useNotes } from "@/store/notes";
import { fonts, useTheme } from "@/ui/theme";

export function waitingText(n: number): string {
  return n === 0 ? "Everything has reached your account" : `${n} ${n === 1 ? "change" : "changes"} waiting to reach your account`;
}

export default function AccountScreen() {
  const c = useTheme();
  const account = useAccount();
  const { pending, accountMismatch } = useNotes();
  const [leaving, setLeaving] = useState(false);

  const signOut = async () => {
    setLeaving(true);
    await account.signOut();
    router.back();
  };

  const confirmSignOut = () => {
    if (pending === 0) {
      void signOut();
      return;
    }
    const what = pending === 1 ? "1 change hasn't" : `${pending} changes haven't`;
    Alert.alert(`${what} reached your account yet. Sign out anyway?`, undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => void signOut() },
    ]);
  };

  const ended = account.state === "ended";
  return (
    <View style={[styles.screen, { backgroundColor: c.bg }]}>
      <Text style={[styles.title, { color: c.text }]}>{ended ? "Your sign-in has ended" : "Signed in to notedude"}</Text>
      {account.email ? (
        <Text style={[styles.line, { color: c.text }]} testID="account-email">
          {account.email}
        </Text>
      ) : null}
      <Text style={[styles.line, { color: c.text2 }]}>
        {account.cloud
          ? "The same notes as app.notedude.app. They also work offline."
          : `Your notes come from ${account.serverHost}, the same notes as app.notedude.app.`}
      </Text>
      <Text style={[styles.line, { color: c.text2 }]} testID="account-waiting">
        {accountMismatch ? "This is a different account than the phone's copy. Nothing is sent." : waitingText(pending)}
      </Text>
      <Text style={[styles.note, { color: c.text2 }]}>
        Voice recordings stay on this phone. A voice note’s text goes to your account once it has words.
      </Text>
      {ended ? (
        <Pressable
          onPress={() => void account.signIn()}
          accessibilityRole="button"
          style={[styles.button, { borderColor: c.border }]}
          testID="account-sign-in"
        >
          <Text style={[styles.buttonText, { color: c.accentText }]}>Sign in again</Text>
        </Pressable>
      ) : null}
      <Pressable
        onPress={confirmSignOut}
        disabled={leaving}
        accessibilityRole="button"
        accessibilityHint="Forgets the sign-in and this phone's copy of your notes, and goes back to the sample notes"
        style={[styles.button, { borderColor: c.border }]}
        testID="sign-out"
      >
        <Text style={[styles.buttonText, { color: c.rec }]}>{leaving ? "Signing out…" : "Sign out"}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 24, gap: 14 },
  title: { fontFamily: fonts.monoMedium, fontSize: 20 },
  line: { fontSize: 16, lineHeight: 22 },
  note: { fontSize: 14, lineHeight: 20 },
  button: { marginTop: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  buttonText: { fontSize: 17, fontWeight: "600" },
});
