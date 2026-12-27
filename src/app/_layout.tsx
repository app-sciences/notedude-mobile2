import { FiraCode_400Regular, FiraCode_500Medium, useFonts } from "@expo-google-fonts/fira-code";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { deleteAccountFiles, platformDeps } from "@/account/platform";
import { loadFirebase } from "@/firebase/available";
import { AccountProvider } from "@/store/account";
import { FirebaseAccountProvider } from "@/store/firebaseAccount";
import { NotesSpace } from "@/store/space";
import { StatusProvider } from "@/store/status";
import { useTheme } from "@/ui/theme";

/** Null in Expo Go, which signs in through the notedude server instead (spec §3.5). */
const firebase = loadFirebase();

function Account({ children }: { children: ReactNode }) {
  if (!firebase) return <AccountProvider deps={platformDeps}>{children}</AccountProvider>;
  return (
    <FirebaseAccountProvider firebase={firebase} deleteAccountFiles={deleteAccountFiles}>
      {children}
    </FirebaseAccountProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ FiraCode_400Regular, FiraCode_500Medium });
  const c = useTheme();
  if (!fontsLoaded) return null;
  return (
    <SafeAreaProvider>
      <StatusProvider>
        <Account>
          <NotesSpace>
            <StatusBar style="auto" />
            <Stack
              screenOptions={{
                contentStyle: { backgroundColor: c.bg },
                headerStyle: { backgroundColor: c.bg },
                headerTintColor: c.accentText,
                headerTitleStyle: { color: c.text },
                headerShadowVisible: false,
              }}
            >
              <Stack.Screen name="index" options={{ headerShown: false, title: "Notes" }} />
              <Stack.Screen name="note/[id]" options={{ title: "", headerBackTitle: "Notes" }} />
              <Stack.Screen name="record" options={{ presentation: "fullScreenModal", headerShown: false, gestureEnabled: false }} />
              <Stack.Screen name="account" options={{ presentation: "modal", title: "Account" }} />
              <Stack.Screen name="oauth" options={{ headerShown: false }} />
            </Stack>
          </NotesSpace>
        </Account>
      </StatusProvider>
    </SafeAreaProvider>
  );
}
