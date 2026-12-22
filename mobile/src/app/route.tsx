import {
  PILOT_AREA,
  walkTimeSchema,
  type RouteRequest,
  type WalkTarget,
} from "@shared/schemas/route";
import { routeAccessNotes } from "@client/features/access/words";
import { useQuery } from "@tanstack/react-query";
import { router, Stack, useIsFocused, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import * as Haptics from "expo-haptics";
import { Share, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { routeLines } from "@client/features/routes/lines";
import { splitRoutes } from "@client/features/routes/reference";
import { OUTSIDE_CODES, outsideText } from "@client/features/routes/outside";
import { shareUrl } from "@client/features/routes/share";
import { SITE_URL } from "@shared/app";
import { walkTime } from "@shared/sun";
import { shadowHour } from "@client/features/map/shadows";
import { ApiRequestError, getCoverage, getRoutes } from "@/lib/api";
import { fill, t } from "@/lib/i18n";
import { parsePoint, parseWalk } from "@/lib/params";
import { words } from "@/lib/words";
import { handOffView, type Bounds } from "@/map/handoff";
import { useLocation } from "@/map/location";
import {
  MapView,
  type LngLat,
  type MapCallout,
  type MapHandle,
  type MapMarker,
} from "@/map/MapView";
import { AboveSheet, useSheetTop } from "@/components/AboveSheet";
import { MapControls } from "@/components/MapControls";
import { sideInsets } from "@/lib/insets";
import { handOff } from "@/navigation/handoff";
import { calloutPoints } from "@/routes/callouts";
import { plannedOrigin, type PlannedOrigin } from "@/routes/origin";
import { RouteSheet, SHEET_LOW, type SheetState } from "@/routes/RouteSheet";

/**
 * Screen 3, choose a route. Params as on the web: `to` (and `name`) for a
 * destination, or `walk` ("minutes:30") for a free walk; `from`, else the
 * person's location, else the middle of Givatayim; `at` (ISO 8601 with an
 * offset) for when the walk starts, else now.
 *
 * The routes are drawn on the map, the chosen one yellow with its sunny
 * stretches amber on top and the others green; tapping a line or a row
 * chooses it. The short route is a thin grey line and one sentence under
 * the rows, for comparison only.
 */
export default function RouteScreen() {
  const params = useLocalSearchParams<{
    from?: string;
    to?: string;
    walk?: string;
    name?: string;
    at?: string;
    hills?: string;
  }>();
  const name = params.name?.trim();
  const from = parsePoint(params.from);
  const to = parsePoint(params.to);
  const walk = parseWalk(params.walk);
  const location = useLocation(!from);
  const insets = useSafeAreaInsets();
  const map = useRef<MapHandle>(null);
  // What the map shows, for home to keep on closing (handoff.ts).
  const shown = useRef<Bounds | null>(null);

  // The location once, not each fix: a new start every few metres planned
  // the walk again, and the chosen route went (routes/origin.ts).
  const [planned, setPlanned] = useState<PlannedOrigin | null>(null);
  const nextPlanned = from ? null : plannedOrigin(planned, location);
  if (nextPlanned !== planned) setPlanned(nextPlanned);
  const origin =
    from ??
    nextPlanned?.point ??
    (location.status === "asking" ? null : PILOT_AREA.center);

  // The shade is for the hour the walk starts: `at`, else when this screen
  // opened.
  const [at] = useState(() =>
    params.at && walkTimeSchema.safeParse(params.at).success
      ? params.at
      : walkTime(),
  );
  // Step-free, for strollers and walkers: the switch in the sheet, or
  // `hills=gentle` in a shared link.
  const [gentle, setGentle] = useState(params.hills === "gentle");
  const hills = gentle ? "gentle" : "avoid";
  // A new object each render is fine: React Query compares keys by value.
  const request: RouteRequest | null = !origin
    ? null
    : walk
      ? { kind: "free", from: origin, target: walk, at, hills }
      : to
        ? { kind: "destination", from: origin, to, at, hills }
        : null;

  const query = useQuery({
    queryKey: ["routes", request],
    queryFn: ({ signal }) => getRoutes(request!, signal),
    enabled: request !== null,
    staleTime: 10 * 60 * 1000,
  });

  // To say which end of the walk is outside the cities, if it is.
  const coverage = useQuery({
    queryKey: ["coverage"],
    queryFn: ({ signal }) => getCoverage(signal),
    staleTime: 60 * 60 * 1000,
  });

  const routes = useMemo(() => query.data?.routes ?? [], [query.data]);
  const [chosenId, setChosenId] = useState<string | null>(null);
  // המסלול הירוק first, as Apple Maps leads with its suggested route; the
  // names still come from the server's order (shadiest first).
  // The short route is there to compare with, not to choose
  // (client/features/routes/reference.ts): no row, no callout.
  const { choices, reference } = useMemo(() => splitRoutes(routes), [routes]);
  const described = useMemo(() => {
    const all = words
      .describeRoutes(routes)
      .filter((o) => o.route !== reference);
    return [
      ...all.filter((o) => o.name === "green"),
      ...all.filter((o) => o.name !== "green"),
    ];
  }, [routes, reference]);
  // המסלול הירוק unless the person picks another, as Apple Maps starts on
  // its suggested route.
  const green = described.find((o) => o.name === "green")?.route;
  const selected =
    choices.find((r) => r.id === chosenId) ?? green ?? choices[0];
  const callouts = useMemo<MapCallout[]>(() => {
    if (choices.length < 2) return [];
    const points = calloutPoints(choices);
    return described.map((o) => ({
      id: o.route.id,
      position: points.get(o.route.id)!,
      title: words.formatDuration(o.route.duration_s),
      subtitle: t.route.names[o.name],
      chosen: o.route === selected,
    }));
  }, [choices, described, selected]);
  const lines = useMemo(
    () => routeLines(choices, selected, reference),
    [choices, selected, reference],
  );
  const markers = useMemo<MapMarker[]>(() => {
    const end = selected?.geometry.coordinates.at(-1);
    // Step-free: each note about the pavement by the way, at its tree.
    const trees = new Map<string, MapMarker>();
    for (const note of selected ? routeAccessNotes(selected) : [])
      trees.set(note.tree_id, {
        id: `access:${note.tree_id}`,
        position: [note.lng, note.lat],
        kind: "access",
      });
    return [
      ...trees.values(),
      ...(end
        ? [{ id: "end", position: end, kind: "destination" as const }]
        : []),
    ];
  }, [selected]);
  const fit = useMemo<LngLat[]>(
    () => routes.flatMap((route) => route.geometry.coordinates),
    [routes],
  );

  // Present the sheet once this screen is in place: iOS will not present
  // it while another sheet (walk setup) is still closing, and that one
  // can take longer than the push to slide away.
  const focused = useIsFocused();
  const [settled, setSettled] = useState(false);
  /** What to do once the sheet is down: iOS moves no screen under a sheet. */
  const [leaving, setLeaving] = useState<"back" | "navigate" | null>(null);
  useEffect(() => {
    if (!focused) return;
    const timer = setTimeout(() => setSettled(true), 800);
    return () => {
      clearTimeout(timer);
      setSettled(false);
      setLeaving(null);
    };
  }, [focused]);
  const [sheetHeight, setSheetHeight] = useState(SHEET_LOW);
  const { height } = useWindowDimensions();
  const sheetTop = useSheetTop(SHEET_LOW);

  const state: SheetState =
    !request || query.isPending
      ? { kind: "loading", text: !request ? t.route.locating : t.route.loading }
      : query.isError
        ? {
            kind: "error",
            text:
              query.error instanceof ApiRequestError &&
              OUTSIDE_CODES.includes(query.error.code)
                ? outsideText(t.route, request, coverage.data, query.error.code)
                : t.route.error,
            onRetry: () => void query.refetch(),
          }
        : {
            kind: "routes",
            options: described,
            selected,
            shadeHour: query.data?.shade_hour ?? null,
            comparison:
              selected && reference
                ? words.formatComparison(selected, reference)
                : null,
            onChoose: (route) => {
              void Haptics.selectionAsync();
              setChosenId(route.id);
            },
          };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <MapView
        ref={map}
        lines={lines}
        markers={markers}
        fit={fit}
        start={origin ? [origin.lng, origin.lat] : undefined}
        // The building shadows of the hour routing scores the walk at.
        shadowHour={query.data?.shade_hour ?? shadowHour(new Date(at))}
        // The cards' height, whatever the sheet's: as in Apple Maps, the
        // map stays still while the sheet moves.
        padding={{ top: insets.top, bottom: SHEET_LOW }}
        callouts={callouts}
        onCalloutPress={(id) => {
          void Haptics.selectionAsync();
          setChosenId(id);
        }}
        showsUser={location.status === "found"}
        onViewChange={(view) => {
          shown.current = view.bounds;
        }}
        onLinePress={(id) => {
          const route = choices.find((r) => id.startsWith(`${r.id}:`));
          if (route) {
            void Haptics.selectionAsync();
            setChosenId(route.id);
          }
        }}
      />
      <AboveSheet top={sheetTop.top} interactive={sheetHeight < height * 0.6}>
        <MapControls
          credits
          style={{
            position: "absolute",
            bottom: 12,
            right: 16 + sideInsets(insets).right,
          }}
          onLocate={
            location.status === "found"
              ? () =>
                  map.current?.flyTo([location.point.lng, location.point.lat])
              : undefined
          }
        />
      </AboveSheet>
      <RouteSheet
        title={
          walk
            ? fill(t.route.freeHeading, { length: walkLength(walk) })
            : name
              ? fill(t.route.toPlace, { name })
              : t.route.destinationHeading
        }
        presented={focused && settled && !leaving}
        onClose={() => {
          // As Apple Maps: the routes go, the map stays where it is.
          handOffView(shown.current);
          setLeaving("back");
        }}
        onDismiss={() => {
          if (leaving === "back") router.back();
          if (leaving === "navigate" && selected && request) {
            handOff({
              route: selected,
              request,
              discovery:
                described.find((o) => o.route === selected)?.name ===
                "discovery",
            });
            router.push("/navigate");
          }
        }}
        ends={{
          from: from ? t.route.sharedStart : t.walk.yourLocation,
          to: walk ? null : (name ?? t.route.destinationHeading),
        }}
        free={Boolean(walk)}
        gentle={{ on: gentle, onChange: setGentle }}
        onGo={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          setLeaving("navigate");
        }}
        onShare={
          origin && (to || walk)
            ? () =>
                // The web's link, with this start and the chosen route, so
                // it opens the same walk and its preview shows it.
                void Share.share({
                  url: shareUrl(SITE_URL, {
                    to,
                    name,
                    walk,
                    start: null,
                    origin,
                    hills,
                    routeId: selected?.id,
                  }),
                })
            : undefined
        }
        state={state}
        onTopChange={sheetTop.onTopChange}
        onDetentChange={(detent) =>
          setSheetHeight(
            typeof detent === "object" && "height" in detent
              ? detent.height
              : detent === "large"
                ? height * 0.9
                : height / 2,
          )
        }
      />
    </View>
  );
}

/** "30 דק׳", "2 ק״מ": the length asked for, for the heading. */
function walkLength(walk: WalkTarget) {
  const { number, unit } = words.formatWalkValue(walk.unit, walk.value);
  return `${number} ${unit}`;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
