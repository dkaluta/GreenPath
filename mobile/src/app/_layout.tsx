import "@/lib/intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { useColorScheme } from "react-native";
import { directionReady, fixDirection } from "@/lib/direction";
import { t } from "@/lib/i18n";
import { brand } from "@/theme/colors";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1 } },
});

export default function RootLayout() {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  useEffect(fixDirection, []);
  // The app restarts once to switch direction; draw nothing until then.
  if (!directionReady) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerTintColor: brand[scheme].tint,
          headerBackButtonDisplayMode: "minimal",
        }}
      >
        <Stack.Screen
          name="index"
          options={{ title: t.appName, headerShown: false }}
        />
      </Stack>
    </QueryClientProvider>
  );
}
