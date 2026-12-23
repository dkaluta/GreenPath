import {
  Camera,
  GeoJSONSource,
  Images,
  Layer,
  Map,
  NativeUserLocation,
  UserLocation,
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
  Platform,
  StyleSheet,
  useColorScheme,
  View,
} from "react-native";
import { Text } from "@/theme/type";
import { PaperGrain, type PaperGrainHandle } from "@/components/PaperGrain";

import { cameraGrainMap, followGrain } from "@client/features/map/grain";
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
  liveShadowTime,
  shadowStrength,
  treeShadowAt,
  type ShadowTime,
  type ShadowWeather,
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
  OVERLAY,
  TREES,
  treeShadowPaint,
  glyphsUrl,
  treeTilesUrl,
} from "@client/features/map/style";
import { useDemoMode } from "@client/features/demo/mode";
import {
  describeAmenity,
  type MapAmenity,
} from "@client/features/map/amenities";
import {
  pickTapped,
  tappableLayers,
  type Tapped,
} from "@client/features/map/tapped";
import { describeTree, type MapTree } from "@client/features/map/trees";
import TreeCrownA from "@client/public/map/tree-crown-a.png";
import TreeCrownB from "@client/public/map/tree-crown-b.png";
import TreeCrownC from "@client/public/map/tree-crown-c.png";
import TreeCrownD from "@client/public/map/tree-crown-d.png";
import { API_URL } from "@/lib/api";
import { LANG, t } from "@/lib/i18n";
import { stampFor } from "@client/features/map/markerIcons";
import { SymbolView } from "expo-symbols";
import { TreeBadge } from "@/components/Brand";
import { colors, radii } from "@/theme/colors";
import { lastPoint } from "./lastView";
import { MARKER_IMAGES } from "./markerImages";
import { SelectedAmenity, SelectedTree, UserLabel } from "./SelectedTree";
import { SELECTED_PX } from "@client/features/map/markerIcons";
import { MAP_COLORS, splitStyle } from "./style";

/** The map's grain without the overlay blend (Android): 0.33 overlaid is about 0.06 plain. */
const PLAIN_GRAIN = { blend: false, opacity: 0.06 } as const;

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
 *   filters  which of the trees' shade, trees, parks, fountains and
 *            benches to show (all on)
 *   shadowHour  where the trees' shadows fall: a clock hour on the day
 *            routing scores (a route's shade_hour), so the map matches the
 *            route's shade, null for none; the real sun now when left out
 *            (shadows.ts, liveShadowTime)
 *   weather  how it is outside (GET /api/weather or WeatherKit): the
 *            trees' shadows fade under clouds and go in rain
 *            (shadowStrength)
 *   showsUser  the system location dot (needs location permission)
 *
 * The map lies flat and cannot be tilted, as the Figma draws it.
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
  /** Shows exactly this area, at once: another screen's map, taken over. */
  showBounds: (bounds: [number, number, number, number]) => void;
};

export type MapViewProps = {
  lines?: MapLine[];
  markers?: MapMarker[];
  fit?: LngLat[];
  padding?: MapPadding;
  start?: LngLat;
  filters?: Partial<MapFilters>;
  shadowHour?: number | null;
  weather?: ShadowWeather;
  showsUser?: boolean;
  /** Follow the person, turning the map with their heading. */
  follow?: boolean;
  onLinePress?: (id: string) => void;
  callouts?: MapCallout[];
  onCalloutPress?: (id: string) => void;
  /** A tap on the map itself, not on a line or marker. */
  onPress?: (point: LngLat) => void;
  onMarkerPress?: (id: string) => void;
  /**
   * Offers "walk here" on the card of a tapped tree, fountain or bench,
   * with the name the card shows.
   */
  onWalkTo?: (point: LngLat, name: string) => void;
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
    weather,
    showsUser = false,
    follow = false,
    onLinePress,
    callouts,
    onCalloutPress,
    onPress,
    onMarkerPress,
    onWalkTo,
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
  // The paper grain is printed on the map: it pans and zooms with it
  // (grain.ts).
  const grain = useRef<PaperGrainHandle>(null);
  const grainCamera = useMemo(() => cameraGrainMap(), []);
  const grainStarted = useRef(false);
  const moveGrain = ({
    center,
    zoom,
  }: {
    center: readonly number[];
    zoom: number;
  }) => {
    const [lng, lat] = center;
    if (lng === undefined || lat === undefined) return;
    grainCamera.moveTo({ lng, lat }, zoom);
    if (!grainStarted.current) {
      grainStarted.current = true;
      followGrain(grainCamera, (layers) => grain.current?.moveTo(layers));
    }
  };
  const map = useRef<MapRef>(null);
  const shadowTime = useShadowTime(shadowHour);
  const strength = shadowStrength(weather);
  // The street tree, fountain or bench last tapped, shown in a card over it.
  const [shown, setTapped] = useState<Tapped | null>(null);
  // Demo mode off: its tree's card goes with it.
  const tapped =
    shown?.type === "tree" && shown.tree.demo && !demo ? null : shown;
  // A fountain or bench grows into its yellow disc before its card opens.
  const [cardOpen, setCardOpen] = useState(false);
  const cardTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(cardTimer.current), []);
  const showTapped = (next: Tapped | null) => {
    clearTimeout(cardTimer.current);
    setTapped(next);
    setCardOpen(next !== null && next.type !== "amenity");
    if (next?.type === "amenity")
      cardTimer.current = setTimeout(() => setCardOpen(true), SELECT_GROW_MS);
  };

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

  const walkTo = (point: LngLat) =>
    onWalkTo
      ? (name: string) => {
          // The card is open, so no timer is waiting.
          setTapped(null);
          onWalkTo(point, name);
        }
      : undefined;

  const fitTo = (points: LngLat[]) => {
    const bounds = boundsOf(points);
    if (!bounds) return;
    camera.current?.fitBounds(bounds, { padding: inset, duration: 600 });
  };

  useImperativeHandle(ref, () => ({
    flyTo: (center, zoom = 16) =>
      camera.current?.flyTo({ center, zoom, duration: 800 }),
    fitTo,
    showBounds: (bounds) =>
      camera.current?.fitBounds(bounds, {
        padding: { top: 0, right: 0, bottom: 0, left: 0 },
        duration: 0,
      }),
  }));

  // Open where the map is about to be, so it does not fly in from afar.
  const [initialView] = useState(() => {
    const bounds = fit?.length ? boundsOf(fit) : null;
    if (bounds) return { bounds, padding: inset, pitch: 0 };
    const here = lastPoint();
    const center: LngLat =
      start ?? (here ? [here.lng, here.lat] : DEFAULT_CENTER);
    return { center, zoom: DEFAULT_ZOOM, pitch: 0 };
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
        // Flat, as the Figma draws it: no tilting.
        touchPitch={false}
        ref={map}
        // The trees to verify regroup while the map zooms, not only once
        // it stops: otherwise they keep their size over a shrinking map,
        // then snap into pills. setZoom only re-renders on a new step.
        onRegionIsChanging={(event) => {
          moveGrain(event.nativeEvent);
          setZoom(Math.floor(event.nativeEvent.zoom * 4) / 4);
        }}
        onRegionDidChange={(event) => {
          moveGrain(event.nativeEvent);
          const { zoom, bounds } = event.nativeEvent;
          setZoom(Math.floor(zoom * 4) / 4);
          onViewChange?.({ bounds: [...bounds], zoom });
        }}
        onDidFinishLoadingMap={async () => {
          // The map may be gone by now (a screen that closed as it loaded).
          const zoom = await map.current?.getZoom().catch(() => undefined);
          const bounds = await map.current?.getBounds().catch(() => undefined);
          if (zoom === undefined || !bounds) return;
          setZoom(Math.floor(zoom * 4) / 4);
          onViewChange?.({ bounds: [...bounds], zoom });
        }}
        onPress={async (event) => {
          // Taps on a source with its own onPress come with features.
          if ("features" in event.nativeEvent) return;
          setSelected(null);
          const [lng, lat] = event.nativeEvent.lngLat;
          // A screen that uses taps (placing a pin, say) gets them all;
          // elsewhere a tap on a street tree, fountain or bench says what
          // it is.
          if (onPress) {
            onPress([lng, lat]);
            return;
          }
          // With a card open, a tap only closes it, as in Apple Maps. A tap
          // on a card's × or button also reaches the map, at what the card
          // is about; were it to look there, the card would open again.
          const layers = tappableLayers(filters);
          if (layers.length === 0 || tapped !== null) {
            showTapped(null);
            return;
          }
          const [x, y] = event.nativeEvent.point;
          // Crowns are small from afar: look a finger's width around.
          const features = await map.current?.queryRenderedFeatures(
            [
              [x - 14, y - 14],
              [x + 14, y + 14],
            ],
            { layers },
          );
          showTapped(pickTapped(features, [lng, lat]));
        }}
      >
        <Camera
          ref={camera}
          initialViewState={initialView}
          trackUserLocation={
            follow && user === undefined ? "course" : undefined
          }
        />
        <Images images={TREE_IMAGES} />
        {overlay.toggleable.map(({ filter, layer, beforeId }) => {
          // The trees' shadows are the shade: they go with "shade" (and
          // the trees).
          const treeShadow = layer.id === TREES.shadow;
          const hidden =
            filters?.[filter] === false ||
            (treeShadow && filters?.shade === false);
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
                        ...treeShadowPaint(treeShadowAt(shadowTime), strength),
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
              showTapped(null);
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
        {tapped?.type === "amenity" ? (
          <ViewAnnotation
            key={`selected-${tappedPosition(tapped).join(",")}`}
            id="selected-amenity"
            lngLat={tapped.amenity.position}
          >
            <SelectedAmenity glyph={tapped.amenity.kind} scheme={scheme} />
          </ViewAnnotation>
        ) : null}
        {tapped && cardOpen ? (
          <ViewAnnotation
            key={`tapped-${tappedPosition(tapped).join(",")}`}
            id="tapped"
            lngLat={tappedPosition(tapped)}
            anchor="bottom"
            offset={tapped.type === "amenity" ? [0, -SELECTED_PX / 2] : [0, 0]}
          >
            {tapped.type === "tree" ? (
              <TreeCard
                tree={tapped.tree}
                onClose={() => showTapped(null)}
                onWalk={walkTo(tapped.tree.position)}
                onVerify={(id) => {
                  showTapped(null);
                  router.push({
                    pathname: "/contribute",
                    params: { tree: id },
                  });
                }}
              />
            ) : (
              <AmenityCard
                amenity={tapped.amenity}
                onClose={() => showTapped(null)}
                onWalk={walkTo(tapped.amenity.position)}
              />
            )}
          </ViewAnnotation>
        ) : null}
        {/* Following a walk, the native dot, which turns with the course.
            Otherwise one drawn as map layers: the native one catches taps,
            so a tree under it (where the person stands, say, at the demo
            tree) could not be opened. */}
        {showsUser && follow ? <NativeUserLocation mode="course" /> : null}
        {showsUser && !follow ? <UserLocation accuracy /> : null}
      </Map>
      {/* On Android the overlay blend cannot see through MapLibre's GL
          surface: it came out as flat grey over the whole map. There the
          grain is drawn plainly, faint enough to darken the map about as
          much as the overlay does. */}
      <PaperGrain
        ref={grain}
        {...(Platform.OS === "android" ? PLAIN_GRAIN : {})}
      />
      {children}
    </View>
  );
});

/**
 * The street trees' crown icons (style.ts, TREE_ICONS), drawn
 * by scripts/map-icons.py
 * into the web's public folder.
 */
const TREE_IMAGES = {
  "tree-crown-a": { source: TreeCrownA, sdf: true },
  "tree-crown-b": { source: TreeCrownB, sdf: true },
  "tree-crown-c": { source: TreeCrownC, sdf: true },
  "tree-crown-d": { source: TreeCrownD, sdf: true },
};

/**
 * Where the trees' shadows are drawn for: the hour given, or else the real
 * sun, to five minutes (liveShadowTime).
 */
function useShadowTime(hour: number | null | undefined): ShadowTime {
  const [now, setNow] = useState(() => liveShadowTime());
  useEffect(() => {
    const timer = setInterval(() => {
      const next = liveShadowTime();
      setNow((last) => (last.valueOf() === next.valueOf() ? last : next));
    }, 60_000);
    return () => clearInterval(timer);
  }, []);
  return hour === undefined ? now : hour;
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

function tappedPosition(tapped: Tapped): LngLat {
  return tapped.type === "tree"
    ? tapped.tree.position
    : tapped.amenity.position;
}

/** A card over the map: a title, a close button, and what comes below. */
function MapCard({
  title,
  badge,
  onClose,
  onWalk,
  link,
  action,
  more,
  children,
}: {
  title: string;
  /** Drawn before the title, as a tree's own drawing. */
  badge?: ReactNode;
  onClose: () => void;
  onWalk?: (name: string) => void;
  link: { label: string; url: string } | null;
  /** One more button under the link, as "verify this tree". */
  action?: { label: string; onPress: () => void } | null;
  /** A second link, as a tree's stories. */
  more?: { label: string; onPress: () => void } | null;
  children?: ReactNode;
}) {
  return (
    <View style={treeStyles.card}>
      <View style={treeStyles.header}>
        {badge}
        <Text style={treeStyles.title} numberOfLines={2}>
          {title}
        </Text>
        <Pressable
          onPress={onClose}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t.map.tree.close}
          style={treeStyles.close}
        >
          <SymbolView
            name="xmark.circle.fill"
            size={24}
            tintColor={colors.tertiaryLabel}
          />
        </Pressable>
      </View>
      {children}
      {onWalk ? (
        <Pressable
          onPress={() => onWalk(title)}
          accessibilityRole="button"
          style={({ pressed }) => [
            treeStyles.walk,
            pressed && treeStyles.walkPressed,
          ]}
        >
          <Text style={treeStyles.walkLabel}>{t.map.walkHere}</Text>
        </Pressable>
      ) : null}
      {link ? (
        <Pressable
          onPress={() => void Linking.openURL(link.url)}
          accessibilityRole="link"
          hitSlop={8}
        >
          <Text style={treeStyles.link}>{link.label}</Text>
        </Pressable>
      ) : null}
      {more ? (
        <Pressable
          onPress={more.onPress}
          accessibilityRole="button"
          hitSlop={8}
        >
          <Text style={treeStyles.link}>{more.label}</Text>
        </Pressable>
      ) : null}
      {action ? (
        <Pressable
          onPress={action.onPress}
          accessibilityRole="button"
          hitSlop={8}
          style={({ pressed }) => [
            treeStyles.walk,
            pressed && treeStyles.walkPressed,
          ]}
        >
          <Text style={treeStyles.walkLabel}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A tapped street tree: its species, and its page in the national database. */
function TreeCard({
  tree,
  onClose,
  onWalk,
  onVerify,
}: {
  tree: MapTree;
  onClose: () => void;
  onWalk?: (name: string) => void;
  /** Starts "report a tree" with it chosen; only demo trees offer it. */
  onVerify?: (id: string) => void;
}) {
  const { title, latin, rare, facts, url } = describeTree(
    tree,
    t.map.tree,
    LANG,
  );
  const id = tree.demo ? tree.id : null;
  return (
    <MapCard
      title={title}
      // The tree's own drawing, as the map stamps it.
      badge={
        <TreeBadge stamp={stampFor({ latin: tree.la, hebrew: tree.he })} />
      }
      onClose={onClose}
      onWalk={onWalk}
      link={url ? { label: t.map.tree.page, url } : null}
      action={
        id && onVerify
          ? { label: t.map.tree.verify, onPress: () => onVerify(id) }
          : null
      }
      // Short notes about the tree, on a screen of their own.
      more={
        tree.id
          ? {
              label: t.stories.open,
              onPress: () =>
                router.push({
                  pathname: "/stories",
                  params: { tree: tree.id!, name: title },
                }),
            }
          : null
      }
    >
      {latin ? <Text style={treeStyles.latin}>{latin}</Text> : null}
      {rare ? (
        <View style={treeStyles.rare}>
          <Text style={treeStyles.rareText}>{`✦ ${rare}`}</Text>
        </View>
      ) : null}
      <Text style={treeStyles.facts}>{facts}</Text>
    </MapCard>
  );
}

/** A tapped drinking fountain or bench, with what OpenStreetMap says of it. */
function AmenityCard({
  amenity,
  onClose,
  onWalk,
}: {
  amenity: MapAmenity;
  onClose: () => void;
  onWalk?: (name: string) => void;
}) {
  const { title, kind, facts, url } = describeAmenity(
    amenity,
    t.map.amenity,
    LANG,
  );
  return (
    <MapCard
      title={title}
      onClose={onClose}
      onWalk={onWalk}
      link={url ? { label: t.map.amenity.page, url } : null}
    >
      {kind ? <Text style={treeStyles.facts}>{kind}</Text> : null}
      {facts ? <Text style={treeStyles.facts}>{facts}</Text> : null}
    </MapCard>
  );
}

const treeStyles = StyleSheet.create({
  card: {
    width: 260,
    gap: 4,
    padding: 12,
    marginBottom: 10,
    borderRadius: radii.card,
    borderCurve: "continuous",
    backgroundColor: colors.background,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: {
    flex: 1,
    color: colors.label,
    fontSize: 16,
    fontWeight: "700",
    textAlign: "left",
  },
  close: { minWidth: 28, minHeight: 28, alignItems: "center" },
  latin: {
    color: colors.secondaryLabel,
    fontSize: 13,
    fontStyle: "italic",
    textAlign: "left",
  },
  facts: { color: colors.secondaryLabel, fontSize: 13, textAlign: "left" },
  // A rare tree's reason, in the sun yellow and brown of a chosen tree.
  rare: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: colors.sun,
  },
  rareText: { color: colors.onSun, fontSize: 13, fontWeight: "600" },
  walk: {
    alignSelf: "flex-start",
    marginTop: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.leaf,
  },
  walkPressed: { opacity: 0.7 },
  walkLabel: { color: "#ffffff", fontSize: 14, fontWeight: "600" },
  link: {
    marginTop: 4,
    color: colors.tint,
    fontSize: 14,
    fontWeight: "600",
    textAlign: "left",
  },
});

/*
 * Labels pinned to the map grow with the text size, but only so far: at the
 * accessibility sizes they would cover the route they name. The route
 * sheet carries the same words at full size.
 */
const CALLOUT_MAX_SCALE = 1.5;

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
        maxFontSizeMultiplier={CALLOUT_MAX_SCALE}
      >
        {callout.title}
      </Text>
      <Text
        style={[
          calloutStyles.subtitle,
          callout.chosen && calloutStyles.onChosen,
        ]}
        maxFontSizeMultiplier={CALLOUT_MAX_SCALE}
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
    // White on the light map, a raised grey on the dark one (not black).
    backgroundColor: colors.cell,
    marginBottom: 6,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  // The chosen route's label in the map's brown chip.
  chosen: { backgroundColor: colors.chip },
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
  onChosen: { color: colors.onChip },
});
