import {
  Camera,
  GeoJSONSource,
  Images,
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
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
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
import { markerColors } from "@client/features/map/colors";
import {
  linesToGeoJSON,
  markersToGeoJSON,
  pointToGeoJSON,
  type LngLat,
  type MapLine,
  type MapMarker,
} from "@client/features/map/overlays";
import {
  NO_SHADOWS,
  shadowHour as shadowHourAt,
  shadowsToGeoJSON,
  SHADOWS_MIN_ZOOM,
  sunAtHour,
  treeShadowAt,
} from "@client/features/map/shadows";
import {
  CLUSTER_ZOOM_TO,
  SELECT_GROW_MS,
  tapVerify,
  verifyItemsAt,
  verifyToGeoJSON,
  type VerifyTree,
} from "@client/features/map/treesToVerify";
import {
  BUILDINGS,
  OVERLAY,
  TREES,
  treeShadowPaint,
  TREE_TAP_LAYERS,
  glyphsUrl,
  treeTilesUrl,
} from "@client/features/map/style";
import { useDemoMode } from "@client/features/demo/mode";
import {
  describeTree,
  treeFromFeature,
  type MapTree,
} from "@client/features/map/trees";
import TreeCrownA from "@client/public/map/tree-crown-a.png";
import TreeNotchA from "@client/public/map/tree-notch-a.png";
import TreeCrownB from "@client/public/map/tree-crown-b.png";
import TreeNotchB from "@client/public/map/tree-notch-b.png";
import TreeCrownC from "@client/public/map/tree-crown-c.png";
import TreeNotchC from "@client/public/map/tree-notch-c.png";
import TreeCrownD from "@client/public/map/tree-crown-d.png";
import TreeNotchD from "@client/public/map/tree-notch-d.png";
import LandSpeckles from "@client/public/map/land-speckles.png";
import { API_URL } from "@/lib/api";
import { LANG, t } from "@/lib/i18n";
import { colors } from "@/theme/colors";
import { lastPoint } from "./lastView";
import { MARKER_IMAGES } from "./markerImages";
import { SelectedTree, UserLabel } from "./SelectedTree";
import { MAP_COLORS, splitStyle } from "./style";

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
 *   filters  which of building shadows, trees, parks, fountains and benches
 *            to show (all on)
 *   shadowHour  whose building shadows to draw: a clock hour on the day
 *            routing scores (a route's shade_hour), null for none; the
 *            hour of a walk now when left out
 *   showsUser  the system location dot (needs location permission)
 */

export type { LngLat, MapLine, MapMarker, VerifyTree };

/** The trees waiting to be verified (client/features/map/treesToVerify.ts). */
export type VerifyLayer = {
  trees: readonly VerifyTree[];
  /** Merge crowded trees into pills, as on the home screen; off on a walk. */
  cluster?: boolean;
  /** On a walk: the next tree on the way, large and yellow. */
  next?: string | null;
  /** A tapped tree, once it has grown into its yellow disc. */
  onSelect?: (tree: VerifyTree) => void;
};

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
  shadowHour?: number | null;
  showsUser?: boolean;
  /** Follow the person, turning the map with their heading. */
  follow?: boolean;
  onLinePress?: (id: string) => void;
  callouts?: MapCallout[];
  onCalloutPress?: (id: string) => void;
  /** A tap on the map itself, not on a line or marker. */
  onPress?: (point: LngLat) => void;
  onMarkerPress?: (id: string) => void;
  /** Trees waiting to be verified: pills, badges, the next tree. */
  verify?: VerifyLayer;
  /**
   * Our own location dot with its halo (Figma 723:6019), for a screen
   * that tracks the person itself; `showsUser` is the system's.
   */
  user?: LngLat | null;
  /** Beside our dot: the distance left on a walk. */
  userLabel?: string | null;
  /** Once the map comes to rest: what it shows, [west, south, east, north]. */
  onViewChange?: (view: {
    bounds: [number, number, number, number];
    zoom: number;
  }) => void;
  children?: ReactNode;
};

/** Following our own dot: how far in, as walking turn by turn wants. */
const FOLLOW_ZOOM = 17;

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
    shadowHour,
    showsUser = false,
    follow = false,
    onLinePress,
    callouts,
    onCalloutPress,
    onPress,
    onMarkerPress,
    verify,
    user,
    userLabel,
    onViewChange,
    children,
  },
  ref,
) {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const demo = useDemoMode();
  const { base, overlay } = useMemo(
    () =>
      splitStyle(scheme, LANG, treeTilesUrl(API_URL), demo, glyphsUrl(API_URL)),
    [scheme, demo],
  );
  const camera = useRef<CameraRef>(null);
  const map = useRef<MapRef>(null);
  const shadows = useShadows(map, shadowHour, filters?.shadows !== false);
  // The street tree last tapped, shown in a card over it.
  const [tappedTree, setTree] = useState<MapTree | null>(null);
  // Demo mode off: its tree's card goes with it.
  const tree = tappedTree?.demo && !demo ? null : tappedTree;

  // The trees to verify: clustered for the zoom, in quarter-zoom steps.
  const [zoom, setZoom] = useState<number | null>(null);
  const [selected, setSelected] = useState<VerifyTree | null>(null);
  const colors = markerColors(MAP_COLORS[scheme]);
  const verifyItems = useMemo(() => {
    if (!verify || filters?.trees === false || zoom === null) return [];
    return verifyItemsAt(verify, zoom, selected?.id);
  }, [verify, filters?.trees, zoom, selected?.id]);
  const verifyData = useMemo(
    () =>
      verifyToGeoJSON(verifyItems, colors, {
        onRoute: !verify?.cluster,
        next: verify?.next ?? null,
        selected: selected?.id ?? null,
      }),
    // colors follow the scheme.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [verifyItems, scheme, verify?.cluster, verify?.next, selected?.id],
  );
  // Our own dot (`user`) is followed by moving the camera to it: the
  // system's tracking would bring back the system's dot.
  const userKey = user ? `${user[0]},${user[1]}` : null;
  const following = useRef(false);
  useEffect(() => {
    if (!follow || !user) {
      following.current = false;
      return;
    }
    // In to walking distance on the first fix; after that, only along.
    camera.current?.easeTo({
      center: user,
      ...(following.current ? {} : { zoom: FOLLOW_ZOOM }),
      duration: 500,
    });
    following.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follow, userKey]);
  // Open the card once the tree has grown, and let the tree go: the card
  // covers the map, and coming back finds it as it was.
  useEffect(() => {
    if (!selected) return;
    const timer = setTimeout(() => {
      verify?.onSelect?.(selected);
      setSelected(null);
    }, SELECT_GROW_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);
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
        onRegionDidChange={(event) => {
          const { zoom, bounds } = event.nativeEvent;
          setZoom(Math.floor(zoom * 4) / 4);
          onViewChange?.({ bounds: [...bounds], zoom });
          shadows.onViewChange(event.nativeEvent);
        }}
        onDidFinishLoadingMap={async () => {
          const zoom = await map.current?.getZoom();
          const bounds = await map.current?.getBounds();
          if (zoom === undefined || !bounds) return;
          setZoom(Math.floor(zoom * 4) / 4);
          onViewChange?.({ bounds: [...bounds], zoom });
        }}
        onDidFinishRenderingMapFully={shadows.onRendered}
        onPress={async (event) => {
          // Taps on a source with its own onPress come with features.
          if ("features" in event.nativeEvent) return;
          setSelected(null);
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
          trackUserLocation={
            follow && user === undefined ? "course" : undefined
          }
        />
        <GeoJSONSource id={OVERLAY.shadowsSource} data={shadows.data}>
          {overlay.shadows.map(({ layer, beforeId }) => (
            <Layer key={layer.id} {...({ ...layer, beforeId } as LayerProps)} />
          ))}
        </GeoJSONSource>
        <Images images={TREE_IMAGES} />
        {overlay.patterned.map(({ layer, beforeId }) => (
          <Layer
            key={layer.id}
            {...({
              ...layer,
              beforeId,
              // The tile itself, not its name: the layer then loads it and
              // sets the pattern once it is in. A named image from <Images>
              // starts as a blank placeholder, which a background pattern
              // keeps.
              paint: { "background-pattern": LandSpeckles },
            } as unknown as LayerProps)}
          />
        ))}
        {overlay.toggleable.map(({ filter, layer, beforeId }) => {
          // The trees' shadows fall where the buildings' do, at the same
          // hour, and go with them.
          const treeShadow = layer.id === TREES.shadow;
          const hidden =
            filters?.[filter] === false ||
            (treeShadow && filters?.shadows === false);
          return (
            <Layer
              key={layer.id}
              {...({
                ...layer,
                beforeId,
                layout: {
                  ...("layout" in layer ? layer.layout : undefined),
                  visibility: hidden ? "none" : "visible",
                },
                ...(treeShadow
                  ? {
                      paint: {
                        ...layer.paint,
                        ...treeShadowPaint(treeShadowAt(shadows.hour)),
                      },
                    }
                  : {}),
              } as LayerProps)}
            />
          );
        })}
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
        <Images images={MARKER_IMAGES} />
        {user !== undefined ? (
          <GeoJSONSource id={OVERLAY.userSource} data={pointToGeoJSON(user)}>
            {overlay.user.map((layer) => (
              <Layer key={layer.id} {...(layer as LayerProps)} />
            ))}
          </GeoJSONSource>
        ) : null}
        <GeoJSONSource
          id={OVERLAY.verifySource}
          data={verifyData}
          onPress={(event) => {
            const id = event.nativeEvent.features[0]?.properties?.id;
            if (typeof id !== "string") return;
            const tap = tapVerify(verifyItems, id);
            if (tap?.type === "zoom") {
              const [west, south, east, north] = tap.bounds;
              camera.current?.flyTo({
                center: [(west + east) / 2, (south + north) / 2],
                zoom: CLUSTER_ZOOM_TO,
                duration: 600,
              });
            } else if (tap?.type === "select" && verify?.onSelect) {
              setTree(null);
              setSelected(tap.tree);
            }
          }}
        >
          {overlay.verify.map((layer) => (
            <Layer key={layer.id} {...(layer as LayerProps)} />
          ))}
        </GeoJSONSource>
        {selected ? (
          <ViewAnnotation
            key={`selected-${selected.id}`}
            id="selected-tree"
            lngLat={selected.position}
          >
            <SelectedTree stamp={selected.stamp} scheme={scheme} />
          </ViewAnnotation>
        ) : null}
        {user && userLabel ? (
          <ViewAnnotation
            id="user-label"
            lngLat={user}
            anchor="left"
            offset={[15, 0]}
          >
            <UserLabel text={userLabel} />
          </ViewAnnotation>
        ) : null}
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

/**
 * The street trees' crown and notch icons (style.ts, TREE_ICONS), drawn
 * by scripts/map-icons.py
 * into the web's public folder.
 */
const TREE_IMAGES = {
  "tree-crown-a": { source: TreeCrownA, sdf: true },
  "tree-notch-a": { source: TreeNotchA, sdf: true },
  "tree-crown-b": { source: TreeCrownB, sdf: true },
  "tree-notch-b": { source: TreeNotchB, sdf: true },
  "tree-crown-c": { source: TreeCrownC, sdf: true },
  "tree-notch-c": { source: TreeNotchC, sdf: true },
  "tree-crown-d": { source: TreeCrownD, sdf: true },
  "tree-notch-d": { source: TreeNotchD, sdf: true },
};

type ShadowView = { center: LngLat; zoom: number };

/**
 * The building shadows in view, cast from the buildings the map has drawn
 * (client/features/map/shadows.ts): worked out again, a moment after the
 * map stops or finishes drawing, and when the hour or the filter changes.
 */
function useShadows(
  map: React.RefObject<MapRef | null>,
  hourProp: number | null | undefined,
  on: boolean,
) {
  const [nowHour, setNowHour] = useState(() => shadowHourAt(new Date()));
  useEffect(() => {
    const timer = setInterval(
      () => setNowHour(shadowHourAt(new Date())),
      60_000,
    );
    return () => clearInterval(timer);
  }, []);
  const hour = hourProp === undefined ? nowHour : hourProp;

  const [data, setData] = useState(NO_SHADOWS);
  const view = useRef<ShadowView | null>(null);
  // What the shadows on the map were cast from, so a redraw that changes
  // nothing (such as the one drawing them) does not cast again.
  const castFrom = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef({ hour, on });
  useLayoutEffect(() => {
    latest.current = { hour, on };
  });

  const cast = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const { hour: h, on: visible } = latest.current;
      if (!view.current) {
        const state = await map.current?.getViewState().catch(() => null);
        if (state) view.current = { center: state.center, zoom: state.zoom };
      }
      const here = view.current;
      if (h === null || !visible || !here || here.zoom < SHADOWS_MIN_ZOOM) {
        castFrom.current = "";
        setData((now) => (now.features.length ? NO_SHADOWS : now));
        return;
      }
      const buildings = await map.current
        ?.queryRenderedFeatures({ layers: [BUILDINGS.layer] })
        .catch(() => undefined);
      if (!buildings) return;
      // Still the same view and hour as when this started?
      if (view.current !== here || latest.current.hour !== h) return;
      const key = `${h}|${here.zoom}|${here.center.join()}|${buildings.length}`;
      if (key === castFrom.current) return;
      castFrom.current = key;
      const sun = sunAtHour(h, here.center);
      setData(shadowsToGeoJSON(buildings, sun, here.center[1]));
    }, 150);
  }, [map]);

  useEffect(() => {
    cast();
  }, [hour, on, cast]);
  useEffect(() => () => clearTimeout(timer.current), []);

  return {
    data,
    hour,
    onViewChange: (next: { center: LngLat; zoom: number }) => {
      view.current = { center: next.center, zoom: next.zoom };
      cast();
    },
    /** Tiles that came in after the move have buildings to cast too. */
    onRendered: () => cast(),
  };
}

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
