import { FiraCode_400Regular, FiraCode_500Medium, useFonts } from "@expo-google-fonts/fira-code";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { FilterProvider } from "@/store/filter";
import { NotesProvider } from "@/store/notes";
import { StatusProvider } from "@/store/status";
import { useTheme } from "@/ui/theme";

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ FiraCode_400Regular, FiraCode_500Medium });
  const c = useTheme();
  if (!fontsLoaded) return null;
  return (
    <SafeAreaProvider>
      <NotesProvider>
        <FilterProvider>
          <StatusProvider>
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
              <Stack.Screen
                name="tags"
                options={{
                  presentation: "formSheet",
                  headerShown: false,
                  sheetAllowedDetents: [0.7, 1],
                  sheetGrabberVisible: true,
                  sheetCornerRadius: 24,
                }}
              />
            </Stack>
          </StatusProvider>
        </FilterProvider>
      </NotesProvider>
    </SafeAreaProvider>
  );
}
