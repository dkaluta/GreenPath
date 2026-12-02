import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  NativeUserLocation,
  type CameraRef,
  type LayerProps,
  type MapRef,
  ViewAnnotation,
} from "@maplibre/maplibre-react-native";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Linking,
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  DEFAULT_CENTER,
  DEFAULT_ZOOM,
  type MapFilters,
} from "@client/features/map/defaults";
import {
  linesToGeoJSON,
  markersToGeoJSON,
  type LngLat,
  type MapLine,
  type MapMarker,
} from "@client/features/map/overlays";
import {
  OVERLAY,
  TREE_TAP_LAYERS,
  treeTilesUrl,
} from "@client/features/map/style";
import { useDemoMode } from "@client/features/demo/mode";
import {
  describeTree,
  treeFromFeature,
  type MapTree,
} from "@client/features/map/trees";
import { API_URL } from "@/lib/api";
import { LANG, t } from "@/lib/i18n";
import { colors } from "@/theme/colors";
import { lastPoint } from "./lastView";
import { splitStyle } from "./style";

/*
 * The map, MapLibre Native under React Native: the same tiles and style as
 * the web map (see ./style.ts), drawn natively, in light or dark with the
 * phone. Screens pass plain data, the web's MapLine and MapMarker:
 *
 *   lines    routes, one line per shaded or sunny stretch
 *            (client/features/routes/lines.ts makes them from a route)
 *   markers  the destination, trees
 *   fit      points to keep in view; the camera moves when they change
 *   padding  room taken by sheets and bars over the map, in points
 *   start    where to open when there is nothing to fit yet (a route's
 *            start); else where the person last was, else Givatayim
 *   filters  which of trees, parks, fountains and benches to show (all on)
 *   showsUser  the system location dot (needs location permission)
 */

export type { LngLat, MapLine, MapMarker };

export type MapPadding = {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
};

/** A time bubble on a route, as Apple Maps shows for each choice. */
export type MapCallout = {
  id: string;
  position: LngLat;
  title: string;
  subtitle: string;
  /** The chosen route's bubble is filled. */
  chosen: boolean;
};

export type MapHandle = {
  /** Moves to a point at street level. */
  flyTo: (center: LngLat, zoom?: number) => void;
  /** Fits the points in view. */
  fitTo: (points: LngLat[]) => void;
};

export type MapViewProps = {
  lines?: MapLine[];
  markers?: MapMarker[];
  fit?: LngLat[];
  padding?: MapPadding;
  start?: LngLat;
  filters?: Partial<MapFilters>;
  showsUser?: boolean;
  /** Follow the person, turning the map with their heading. */
  follow?: boolean;
  onLinePress?: (id: string) => void;
  callouts?: MapCallout[];
  onCalloutPress?: (id: string) => void;
  /** A tap on the map itself, not on a line or marker. */
  onPress?: (point: LngLat) => void;
  onMarkerPress?: (id: string) => void;
  children?: ReactNode;
};

const EMPTY: MapLine[] = [];
const NO_MARKERS: MapMarker[] = [];

export const MapView = forwardRef<MapHandle, MapViewProps>(function MapView(
  {
    lines = EMPTY,
    markers = NO_MARKERS,
    fit,
    padding,
    start,
    filters,
    showsUser = false,
    follow = false,
    onLinePress,
    callouts,
    onCalloutPress,
    onPress,
    onMarkerPress,
    children,
  },
  ref,
) {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const demo = useDemoMode();
  const { base, overlay } = useMemo(
    () => splitStyle(scheme, LANG, treeTilesUrl(API_URL), demo),
    [scheme, demo],
  );
  const camera = useRef<CameraRef>(null);
  const map = useRef<MapRef>(null);
  // The street tree last tapped, shown in a card over it.
  const [tappedTree, setTree] = useState<MapTree | null>(null);
  // Demo mode off: its tree's card goes with it.
  const tree = tappedTree?.demo && !demo ? null : tappedTree;
  // Screens pass the room their own bars and sheets take; the side safe
  // areas are added here, since on the iPhone Duo the status bar can run
  // down a side. Both are physical sides, as MapLibre wants them.
  const safe = useSafeAreaInsets();
  const inset = useMemo(
    () => ({
      top: (padding?.top ?? 0) + 24,
      bottom: (padding?.bottom ?? 0) + 24,
      left: (padding?.left ?? 0) + safe.left + 24,
      right: (padding?.right ?? 0) + safe.right + 24,
    }),
    [
      padding?.top,
      padding?.bottom,
      padding?.left,
      padding?.right,
      safe.left,
      safe.right,
    ],
  );

  const fitTo = (points: LngLat[]) => {
    const bounds = boundsOf(points);
    if (!bounds) return;
    camera.current?.fitBounds(bounds, { padding: inset, duration: 600 });
  };

  useImperativeHandle(ref, () => ({
    flyTo: (center, zoom = 16) =>
      camera.current?.flyTo({ center, zoom, duration: 800 }),
    fitTo,
  }));

  // Open where the map is about to be, so it does not fly in from afar.
  const [initialView] = useState(() => {
    const bounds = fit?.length ? boundsOf(fit) : null;
    if (bounds) return { bounds, padding: inset };
    const here = lastPoint();
    const center: LngLat =
      start ?? (here ? [here.lng, here.lat] : DEFAULT_CENTER);
    return { center, zoom: DEFAULT_ZOOM };
  });

  // Move when the points to show change, not on every render.
  const fitKey = fit?.length ? JSON.stringify(boundsOf(fit)) : "";
  useEffect(() => {
    if (fit?.length && !follow) fitTo(fit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, follow, inset]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={base as never}
        logo={false}
        // The credits are in MapControls, as Apple Maps keeps its own.
        attribution={false}
        compass
        compassPosition={{ top: inset.top, right: safe.right + 12 }}
        ref={map}
        onPress={async (event) => {
          // Taps on a source with its own onPress come with features.
          if ("features" in event.nativeEvent) return;
          const [lng, lat] = event.nativeEvent.lngLat;
          // A screen that uses taps (placing a pin, say) gets them all;
          // elsewhere a tap on a street tree says what it is.
          if (onPress) {
            onPress([lng, lat]);
            return;
          }
          if (filters?.trees === false) {
            setTree(null);
            return;
          }
          const [x, y] = event.nativeEvent.point;
          // Crowns are small from afar: look a finger's width around.
          const features = await map.current?.queryRenderedFeatures(
            [
              [x - 14, y - 14],
              [x + 14, y + 14],
            ],
            { layers: [...TREE_TAP_LAYERS] },
          );
          const hit = features?.find((f) => f.geometry.type === "Point");
          setTree(
            hit?.geometry.type === "Point"
              ? treeFromFeature(
                  hit.properties,
                  hit.geometry.coordinates as LngLat,
                )
              : null,
          );
        }}
      >
        <Camera
          ref={camera}
          initialViewState={initialView}
          trackUserLocation={follow ? "course" : undefined}
        />
        {overlay.toggleable.map(({ filter, layer, beforeId }) => (
          <Layer
            key={layer.id}
            {...({
              ...layer,
              beforeId,
              layout: {
                ...("layout" in layer ? layer.layout : undefined),
                visibility: filters?.[filter] === false ? "none" : "visible",
              },
            } as LayerProps)}
          />
        ))}
        <GeoJSONSource
          id={OVERLAY.linesSource}
          data={linesToGeoJSON(lines)}
          onPress={(event) => {
            const id = event.nativeEvent.features[0]?.properties?.id;
            if (typeof id === "string") onLinePress?.(id);
          }}
        >
          {overlay.lines.map((layer) => (
            <Layer key={layer.id} {...(layer as LayerProps)} />
          ))}
        </GeoJSONSource>
        <GeoJSONSource
          id={OVERLAY.markersSource}
          data={markersToGeoJSON(markers)}
          onPress={
            onMarkerPress
              ? (event) => {
                  const id = event.nativeEvent.features[0]?.properties?.id;
                  if (typeof id === "string") onMarkerPress(id);
                }
              : undefined
          }
        >
          {overlay.markers.map((layer) => (
            <Layer key={layer.id} {...(layer as LayerProps)} />
          ))}
        </GeoJSONSource>
        {callouts?.map((callout) => (
          <ViewAnnotation
            key={callout.id}
            id={`callout-${callout.id}`}
            lngLat={callout.position}
            anchor="bottom"
            onPress={() => onCalloutPress?.(callout.id)}
          >
            <Callout callout={callout} />
          </ViewAnnotation>
        ))}
        {tree ? (
          <ViewAnnotation
            key={`tree-${tree.position.join(",")}`}
            id="tree"
            lngLat={tree.position}
            anchor="bottom"
          >
            <TreeCard
              tree={tree}
              onClose={() => setTree(null)}
              onVerify={(id) => {
                setTree(null);
                router.push({ pathname: "/contribute", params: { tree: id } });
              }}
            />
          </ViewAnnotation>
        ) : null}
        {showsUser ? (
          <NativeUserLocation mode={follow ? "course" : "default"} />
        ) : null}
      </Map>
      {children}
    </View>
  );
});

/** [west, south, east, north] around the points, or null. */
function boundsOf(points: LngLat[]): [number, number, number, number] | null {
  if (points.length === 0) return null;
  let [west, south] = points[0];
  let [east, north] = points[0];
  for (const [lng, lat] of points) {
    west = Math.min(west, lng);
    east = Math.max(east, lng);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  return [west, south, east, north];
}

/** A tapped street tree: its species, and its page in the national database. */
function TreeCard({
  tree,
  onClose,
  onVerify,
}: {
  tree: MapTree;
  onClose: () => void;
  /** Starts "report a tree" with it chosen; only demo trees offer it. */
  onVerify: (id: string) => void;
}) {
  const { title, latin, facts, url } = describeTree(tree, t.map.tree, LANG);
  return (
    <View style={treeStyles.card}>
      <View style={treeStyles.header}>
        <Text style={treeStyles.title} numberOfLines={2}>
          {title}
        </Text>
        <Pressable
          onPress={onClose}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t.map.tree.close}
        >
          <Text style={treeStyles.close}>×</Text>
        </Pressable>
      </View>
      {latin ? <Text style={treeStyles.latin}>{latin}</Text> : null}
      <Text style={treeStyles.facts}>{facts}</Text>
      {url ? (
        <Pressable
          onPress={() => void Linking.openURL(url)}
          accessibilityRole="link"
          hitSlop={8}
        >
          <Text style={treeStyles.link}>{t.map.tree.page}</Text>
        </Pressable>
      ) : null}
      {tree.demo && tree.id ? (
        <Pressable
          onPress={() => tree.id && onVerify(tree.id)}
          accessibilityRole="button"
          hitSlop={8}
          style={treeStyles.verify}
        >
          <Text style={treeStyles.verifyText}>{t.map.tree.verify}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const treeStyles = StyleSheet.create({
  card: {
    width: 240,
    gap: 4,
    padding: 12,
    marginBottom: 10,
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: colors.background,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  title: {
    flex: 1,
    color: colors.label,
    fontSize: 16,
    fontWeight: "700",
    textAlign: "left",
  },
  close: { color: colors.secondaryLabel, fontSize: 20, lineHeight: 20 },
  latin: {
    color: colors.secondaryLabel,
    fontSize: 13,
    fontStyle: "italic",
    textAlign: "left",
  },
  facts: { color: colors.secondaryLabel, fontSize: 13, textAlign: "left" },
  verify: {
    alignSelf: "flex-start",
    marginTop: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.leaf,
  },
  verifyText: { color: "#ffffff", fontSize: 14, fontWeight: "600" },
  link: {
    marginTop: 4,
    color: colors.leaf,
    fontSize: 14,
    fontWeight: "600",
    textAlign: "left",
  },
});

function Callout({ callout }: { callout: MapCallout }) {
  return (
    <View
      style={[calloutStyles.bubble, callout.chosen && calloutStyles.chosen]}
      accessibilityRole="button"
      accessibilityLabel={`${callout.subtitle}, ${callout.title}`}
      accessibilityState={{ selected: callout.chosen }}
    >
      <Text
        style={[calloutStyles.title, callout.chosen && calloutStyles.onChosen]}
      >
        {callout.title}
      </Text>
      <Text
        style={[
          calloutStyles.subtitle,
          callout.chosen && calloutStyles.onChosen,
        ]}
        numberOfLines={1}
      >
        {callout.subtitle}
      </Text>
    </View>
  );
}

const calloutStyles = StyleSheet.create({
  bubble: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderCurve: "continuous",
    backgroundColor: colors.background,
    marginBottom: 6,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  chosen: { backgroundColor: colors.leaf },
  title: {
    color: colors.label,
    fontSize: 15,
    fontWeight: "700",
    textAlign: "left",
  },
  subtitle: {
    color: colors.leaf,
    fontSize: 13,
    fontWeight: "600",
    textAlign: "left",
  },
  onChosen: { color: "#ffffff" },
});
