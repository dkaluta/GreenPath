import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { directionReady, fixDirection } from "@/lib/direction";
import { t } from "@/lib/i18n";
import { colors } from "@/theme/colors";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1 } },
});

export default function RootLayout() {
  useEffect(fixDirection, []);
  // The app restarts once to switch direction; draw nothing until then.
  if (!directionReady) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerTintColor: colors.tint as string,
          headerBackButtonDisplayMode: "minimal",
        }}
      >
        <Stack.Screen name="index" options={{ title: t.appName }} />
      </Stack>
    </QueryClientProvider>
  );
}
