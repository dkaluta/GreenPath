import { PILOT_AREA, type RouteRequest } from "@shared/schemas/route";
import { useQuery } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { routeLines } from "@client/features/routes/lines";
import { ApiRequestError, getRoutes } from "@/lib/api";
import { t } from "@/lib/i18n";
import { parsePoint, parseWalk } from "@/lib/params";
import { words } from "@/lib/words";
import { useLocation } from "@/map/location";
import { MapView, type LngLat, type MapMarker } from "@/map/MapView";
import { colors } from "@/theme/colors";

/**
 * Screen 3, choose a route. Params as on the web: `to` (and `name`) for a
 * destination, or `walk` ("minutes:30") for a free walk; `from`, else the
 * person's location, else the middle of Givatayim.
 *
 * The routes are drawn on the map, the chosen one in its shaded and sunny
 * stretches and the others faded; tapping a line or a row chooses it.
 */
export default function RouteScreen() {
  const params = useLocalSearchParams<{
    from?: string;
    to?: string;
    walk?: string;
  }>();
  const from = parsePoint(params.from);
  const to = parsePoint(params.to);
  const walk = parseWalk(params.walk);
  const location = useLocation(!from);
  const insets = useSafeAreaInsets();

  const origin =
    from ??
    (location.status === "found"
      ? location.point
      : location.status === "asking"
        ? null
        : PILOT_AREA.center);

  // A new object each render is fine: React Query compares keys by value.
  const request: RouteRequest | null = !origin
    ? null
    : walk
      ? { kind: "free", from: origin, target: walk }
      : to
        ? { kind: "destination", from: origin, to }
        : null;

  const query = useQuery({
    queryKey: ["routes", request],
    queryFn: ({ signal }) => getRoutes(request!, signal),
    enabled: request !== null,
    staleTime: 10 * 60 * 1000,
  });

  const routes = useMemo(() => query.data?.routes ?? [], [query.data]);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const selected = routes.find((r) => r.id === chosenId) ?? routes[0];
  const described = useMemo(() => words.describeRoutes(routes), [routes]);
  const lines = useMemo(() => routeLines(routes, selected), [routes, selected]);
  const markers = useMemo<MapMarker[]>(() => {
    const end = selected?.geometry.coordinates.at(-1);
    return end ? [{ id: "end", position: end, kind: "destination" }] : [];
  }, [selected]);
  const fit = useMemo<LngLat[]>(
    () => routes.flatMap((route) => route.geometry.coordinates),
    [routes],
  );

  const panelHeight = 96 * Math.max(routes.length, 1) + 32;

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title: walk ? t.actions.freeWalk : t.screens.route.title,
          headerTransparent: true,
        }}
      />
      <MapView
        lines={lines}
        markers={markers}
        fit={fit}
        padding={{ top: insets.top + 44, bottom: panelHeight }}
        showsUser={location.status === "found"}
        onLinePress={(id) => {
          const route = routes.find((r) => id.startsWith(`${r.id}:`));
          if (route) setChosenId(route.id);
        }}
      />
      <View style={[styles.panel, { paddingBottom: insets.bottom + 12 }]}>
        {!request || query.isPending ? (
          <View style={styles.status}>
            <ActivityIndicator />
            <Text style={styles.muted}>
              {!request ? t.route.locating : t.route.loading}
            </Text>
          </View>
        ) : query.isError ? (
          <Text style={styles.error}>
            {query.error instanceof ApiRequestError &&
            query.error.code === "outside_pilot_area"
              ? t.route.outsideArea
              : t.route.error}
          </Text>
        ) : (
          described.map((option) => {
            const route = option.route;
            const chosen = route === selected;
            return (
              <Pressable
                key={route.id}
                onPress={() => setChosenId(route.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: chosen }}
                style={[styles.option, chosen && styles.chosen]}
              >
                <View style={styles.optionText}>
                  <Text style={styles.name}>{t.route.names[option.name]}</Text>
                  <Text style={styles.muted}>{option.detail}</Text>
                </View>
                <View style={styles.numbers}>
                  <Text style={styles.time}>
                    {words.formatDuration(route.duration_s)}
                  </Text>
                  <Text style={styles.shade}>
                    {words.formatShade(route.shade)}
                  </Text>
                </View>
              </Pressable>
            );
          })
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  panel: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 12,
    paddingHorizontal: 12,
    gap: 8,
    backgroundColor: colors.groupedBackground,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderCurve: "continuous",
  },
  status: { flexDirection: "row", gap: 8, padding: 16, alignItems: "center" },
  option: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: colors.cell,
    borderWidth: 2,
    borderColor: "transparent",
  },
  chosen: { borderColor: colors.leaf },
  optionText: { flex: 1, gap: 2 },
  name: {
    color: colors.label,
    fontSize: 17,
    fontWeight: "600",
    textAlign: "left",
  },
  muted: { color: colors.secondaryLabel, fontSize: 14, textAlign: "left" },
  numbers: { alignItems: "flex-end", gap: 2 },
  time: { color: colors.label, fontSize: 17, fontWeight: "600" },
  shade: { color: colors.secondaryLabel, fontSize: 14 },
  error: { color: colors.danger, fontSize: 15, padding: 16, textAlign: "left" },
});
