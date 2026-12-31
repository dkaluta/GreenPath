import "@/lib/intl";
// localStorage for the phone, kept in SQLite: recents, and later the
// sign-in session, use it as the web does.
import "expo-sqlite/localStorage/install";
// The background task for walking navigation must exist from launch.
import "@/map/walkUpdates";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { ClassLevelUp } from "@/check/ClassLevelUp";
import { LaunchIntro } from "@/components/LaunchIntro";
import { AuthProvider } from "@/lib/auth";
import { directionReady, fixDirection } from "@/lib/direction";
// Supabase Auth, and the token on every API call.
import "@/lib/supabase";
import { t } from "@/lib/i18n";
import { colors, palette, paneColors } from "@/theme/colors";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1 } },
});

export default function RootLayout() {
  useEffect(fixDirection, []);
  // The app restarts once to switch direction; draw nothing until then.
  if (!directionReady) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        {/* Always light: there is no dark mode (app.json). */}
        <ThemeProvider value={DefaultTheme}>
          <StatusBar style="auto" />
          <Stack
            screenOptions={{
              headerTintColor: palette.tint,
              headerBackButtonDisplayMode: "minimal",
            }}
          >
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen
              name="search"
              options={{ title: t.home.searchLabel, presentation: "modal" }}
            />
            <Stack.Screen
              name="collection"
              options={{ title: t.collection.title, presentation: "modal" }}
            />
            {/* A fade, not a slide: the map seems to stay, as in Apple Maps. */}
            <Stack.Screen
              name="route"
              options={{ title: "", animation: "fade" }}
            />
            <Stack.Screen
              name="navigate"
              options={{ headerShown: false, gestureEnabled: false }}
            />
            {/* The walk is over: only its own buttons lead on. */}
            <Stack.Screen
              name="summary"
              options={{
                headerShown: false,
                gestureEnabled: false,
                animation: "fade",
              }}
            />
            {/* The camera fills the screen and stays dark. */}
            <Stack.Screen
              name="contribute"
              options={{
                headerShown: false,
                presentation: "fullScreenModal",
                gestureEnabled: false,
              }}
            />
            {/* Checking a tree: its camera, then pages of their own. */}
            <Stack.Screen
              name="check"
              options={{
                headerShown: false,
                presentation: "fullScreenModal",
                gestureEnabled: false,
              }}
            />
            <Stack.Screen
              name="signin"
              options={{
                title: t.auth.title,
                presentation: "formSheet",
                sheetAllowedDetents: [0.8, 1],
                sheetGrabberVisible: true,
                headerShown: false,
              }}
            />
            {/* The map's credits, from the iPhone's settings menu. */}
            <Stack.Screen
              name="credits"
              options={{
                title: t.map.attribution,
                presentation: "formSheet",
                sheetAllowedDetents: "fitToContents",
                // The sheet's own colour under the home indicator too.
                contentStyle: { backgroundColor: colors.paper },
                sheetGrabberVisible: true,
                headerShown: false,
              }}
            />
            {/* "עדכון חדש" on the walk: the Figma's brown card. */}
            <Stack.Screen
              name="report"
              options={{
                title: t.report.title,
                presentation: "formSheet",
                sheetAllowedDetents: "fitToContents",
                contentStyle: { backgroundColor: paneColors.brown },
                sheetGrabberVisible: true,
                headerShown: false,
              }}
            />
            <Stack.Screen
              name="walk"
              options={{
                title: t.screens.walk.title,
                presentation: "formSheet",
                // Pulled up, an area already mapped shows its challenges.
                sheetAllowedDetents: [0.56, 0.86],
                sheetGrabberVisible: true,
                headerShown: false,
              }}
            />
          </Stack>
          {/* Demo mode: a level-up for the whole class, over any screen. */}
          <ClassLevelUp />
          <LaunchIntro />
        </ThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
