import { FiraCode_400Regular, FiraCode_500Medium, useFonts } from "@expo-google-fonts/fira-code";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { platformDeps } from "@/account/platform";
import { AccountProvider } from "@/store/account";
import { NotesSpace } from "@/store/space";
import { StatusProvider } from "@/store/status";
import { useTheme } from "@/ui/theme";

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ FiraCode_400Regular, FiraCode_500Medium });
  const c = useTheme();
  if (!fontsLoaded) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusProvider>
          <AccountProvider deps={platformDeps}>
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
          </AccountProvider>
        </StatusProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
