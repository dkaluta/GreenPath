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
import { Linking, Pressable, Platform, StyleSheet, View } from "react-native";
import { Text } from "@/theme/type";
import { PaperGrain, type PaperGrainHandle } from "@/components/PaperGrain";

import { cameraGrainMap, followGrain } from "@client/features/map/grain";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DEFAULT_CENTER, DEFAULT_ZOOM } from "@client/features/map/defaults";
import { PLACE_GLIDE, ROUTE_GLIDE } from "@client/features/map/glide";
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
  CLUSTER_ZOOM_TO,
  crownFilter,
  findTree,
  tapVerify,
  verifyItemsAt,
  verifyToGeoJSON,
  type VerifyTree,
} from "@client/features/map/treesToVerify";
import {
  CROWN_LAYERS,
  OVERLAY,
  PARK_MARKER,
  rareFilter,
  TREE_TAP_LAYERS,
  TREES,
  glyphsUrl,
  SHADOW_LAYERS,
  treeShadowPaint,
  treeTilesUrl,
} from "@client/features/map/style";
import { useDemoMode } from "@client/features/demo/mode";
import { pickTree } from "@client/features/map/tapped";
import { describeTree, type MapTree } from "@client/features/map/trees";
import TreeCrownA from "@client/public/map/tree-crown-a.png";
import TreeCrownB from "@client/public/map/tree-crown-b.png";
import TreeCrownC from "@client/public/map/tree-crown-c.png";
import TreeCrownD from "@client/public/map/tree-crown-d.png";
import { API_URL } from "@/lib/api";
import { LANG, t } from "@/lib/i18n";
import { SymbolView } from "expo-symbols";
import { TreeBadge } from "@/components/Brand";
import { colors, radii } from "@/theme/colors";
import { lastPoint } from "./lastView";
import { MARKER_IMAGES } from "./markerImages";
import { MapCredit } from "./MapCredit";
import { raised } from "./raise";
import { SelectedTree, TreePulse, UserLabel } from "./SelectedTree";
import { MAP_COLORS, splitStyle } from "./style";
import { useVerifiedRareTrees } from "./useVerifiedRareTrees";
import { crownWidthPx, MIN_CROWN_M } from "@client/features/map/crown";
import { NEXT_PX, SELECTED_PX } from "@client/features/map/markerIcons";
import { useTreeShadow } from "@client/features/map/useTreeShadow";
import { useWeatherNow } from "@/lib/weather";

/** The map's grain without the overlay blend (Android): 0.33 overlaid is about 0.06 plain. */
const PLAIN_GRAIN = { blend: false, opacity: 0.06 } as const;

/** The colours the trees to verify are drawn in (markerIcons.ts). */
const MARKER_COLORS = markerColors(MAP_COLORS);

/*
 * The map, MapLibre Native under React Native: the same tiles and style as
 * the web map (see ./style.ts), drawn natively, always in the light
 * colours. Screens pass plain data, the web's MapLine and MapMarker:
 *
 *   lines    routes, one line per shaded or sunny stretch
 *            (client/features/routes/lines.ts makes them from a route)
 *   markers  the destination, trees
 *   fit      points to keep in view; the camera moves when they change
 *   padding  room taken by sheets and bars over the map, in points
 *   start    where to open when there is nothing to fit yet (a route's
 *            start); else where the person last was, else Givatayim
 *   showsUser  the system location dot (needs location permission)
 *   credit   the map's (i) in the bottom start corner, above
 *            `padding.bottom` (MapCredit); false where the screen places
 *            it itself (with the handle's showCredits)
 *
 * The map lies flat and cannot be tilted, as the Figma draws it, and, as
 * on the web, draws the tree crowns without their shadows.
 */

/**
 * A filter every tree passes. It names a property, as MapLibre Native on the
 * iPhone refuses a bare `true`.
 */
const EVERY_TREE: ["!=", ["get", string], string] = ["!=", ["get", "id"], ""];

export type { LngLat, MapLine, MapMarker, VerifyTree };

/** The trees waiting to be verified (client/features/map/treesToVerify.ts). */
export type VerifyLayer = {
  trees: readonly VerifyTree[];
  /** Merge crowded trees into pills, as on the home screen; off on a walk. */
  cluster?: boolean;
  /** The tree the person has reached or is checking, large and yellow. */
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
  /** Opens MapLibre's credits dialog, for an (i) the screen places itself. */
  showCredits: () => void;
};

export type MapViewProps = {
  lines?: MapLine[];
  markers?: MapMarker[];
  fit?: LngLat[];
  padding?: MapPadding;
  /**
   * How far above the screen's middle the middle of the visible map is, in
   * points, with a sheet over its lower part. Points flown to are drawn
   * there, and as the sheet settles higher or lower the map slides along,
   * at the same zoom.
   */
  raise?: number;
  start?: LngLat;
  showsUser?: boolean;
  credit?: boolean;
  /** Follow the person, turning the map with their heading. */
  follow?: boolean;
  onLinePress?: (id: string) => void;
  callouts?: MapCallout[];
  onCalloutPress?: (id: string) => void;
  /** A tap on the map itself, not on a line or marker. */
  onPress?: (point: LngLat) => void;
  onMarkerPress?: (id: string) => void;
  /**
   * Offers "walk here" on the card of a tapped tree, with the name the
   * card shows.
   */
  onWalkTo?: (point: LngLat, name: string) => void;
  /** A tapped tree's card opened: a screen with a card of its own closes it. */
  onTreeCard?: () => void;
  /** A tap where nothing opens: closes a box of the screen's own. */
  onEmptyPress?: () => void;
  /** The tree a card of the screen's is about; it closes the map's own. */
  openTree?: string | null;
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

/** As long as the sheet takes to settle. */
const SLIDE_MS = 450;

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
    raise = 0,
    start,
    showsUser = false,
    credit = true,
    follow = false,
    onLinePress,
    callouts,
    onCalloutPress,
    onPress,
    onMarkerPress,
    onWalkTo,
    onTreeCard,
    onEmptyPress,
    openTree = null,
    verify,
    user,
    userLabel,
    onViewChange,
    children,
  },
  ref,
) {
  const demo = useDemoMode();
  const { base, overlay } = useMemo(
    () => splitStyle(LANG, treeTilesUrl(API_URL), demo, glyphsUrl(API_URL)),
    [demo],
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
  // Where the map is, where a move of ours under way will end, and whether
  // a finger is moving it instead.
  const now = useRef<{
    center: LngLat;
    zoom: number;
    bearing: number;
  } | null>(null);
  const going = useRef<{ center: LngLat; zoom: number } | null>(null);
  const touched = useRef(false);
  const look = ({
    center: [lng, lat],
    zoom,
    bearing,
  }: {
    center: readonly number[];
    zoom: number;
    bearing: number;
  }) => {
    if (lng !== undefined && lat !== undefined)
      now.current = { center: [lng, lat], zoom, bearing };
  };
  // The street tree last tapped, shown in a card over it.
  const [shown, setTapped] = useState<MapTree | null>(null);
  // One card at a time: the screen's own opened, so this one closes.
  const [lastOpen, setLastOpen] = useState(openTree);
  if (openTree !== lastOpen) {
    setLastOpen(openTree);
    if (openTree) setTapped(null);
  }
  // Demo mode off: its tree's card goes with it.
  const tapped = shown?.demo && !demo ? null : shown;

  // The trees to verify: clustered for the zoom, in quarter-zoom steps.
  const [zoom, setZoom] = useState<number | null>(null);
  const [selected, setSelected] = useState<VerifyTree | null>(null);
  const verifyItems = useMemo(() => {
    if (!verify || zoom === null) return [];
    return verifyItemsAt(verify, zoom, selected?.id);
  }, [verify, zoom, selected?.id]);
  const verifyData = useMemo(
    () =>
      verifyToGeoJSON(verifyItems, MARKER_COLORS, {
        onRoute: !verify?.cluster,
        next: verify?.next ?? null,
        selected: selected?.id ?? null,
      }),
    [verifyItems, verify?.cluster, verify?.next, selected?.id],
  );
  // A tree shown as its own badge has no crown under it. A filter that
  // lets every crown through, not none, so clearing it takes effect.
  const crowns = useMemo(
    () => crownFilter(verifyItems) ?? EVERY_TREE,
    [verifyItems],
  );
  // The yellow tree sends out a ring, but not while it is tapped.
  const pulsing =
    verify?.next && verify.next !== selected?.id
      ? findTree(verifyItems, verify.next)
      : null;
  /** A tree's yellow disc, no smaller than its crown. */
  const discSize = (tree: VerifyTree, least: number) =>
    Math.max(
      least,
      crownWidthPx(tree.crownM ?? MIN_CROWN_M, (zoom ?? 0) + ZOOM_STEP / 2),
    );
  // The rare trees they have verified, the only ones shown as rare.
  const rareTrees = useVerifiedRareTrees();
  // The trees' shadows, where the sun is now and as dark as it is clear.
  const shadow = useTreeShadow(useWeatherNow(lastPoint()));
  const shadowPaint = useMemo(
    () => treeShadowPaint(shadow.offset, shadow.strength),
    [shadow],
  );
  // Kept between renders: handed over anew, even unchanged, each filter
  // makes the map go through its trees again, which holds up the sheet and
  // the buttons on it as they settle.
  const ownLayers = useMemo(
    () =>
      overlay.own.map(({ layer, beforeId }) => {
        const filter = CROWN_LAYERS.includes(layer.id)
          ? crowns
          : layer.id === TREES.rare
            ? rareFilter(rareTrees)
            : null;
        const paint = SHADOW_LAYERS.includes(layer.id)
          ? { ...layer.paint, ...shadowPaint }
          : null;
        return (
          <Layer
            key={layer.id}
            {...({
              ...layer,
              ...(paint ? { paint } : {}),
              ...(filter ? { filter } : {}),
              beforeId,
            } as LayerProps)}
          />
        );
      }),
    [overlay, crowns, rareTrees, shadowPaint],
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
    camera.current
      ?.setStop({
        center: user,
        ...(following.current ? {} : { zoom: FOLLOW_ZOOM }),
        duration: 500,
        easing: "ease",
      })
      // Refused while the map is being put up or taken down, as when a walk
      // gets a new route: the next fix starts over.
      .catch(() => {
        following.current = false;
      });
    following.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follow, userKey]);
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

  const fitTo = (points: LngLat[], duration: number = ROUTE_GLIDE.duration) => {
    const bounds = boundsOf(points);
    if (!bounds) return;
    camera.current
      ?.setStop({ bounds, padding: inset, duration, easing: "fly" })
      // Refused while the map is still being put up; onDidFinishLoadingMap
      // does it then.
      .catch(() => {});
  };
  const raisedBy = useRef(raise);
  const flyTo = (center: LngLat, zoom: number, duration: number) => {
    const to = {
      center: raised(center, raise, zoom, now.current?.bearing),
      zoom,
    };
    going.current = to;
    raisedBy.current = raise;
    camera.current?.flyTo({ ...to, duration });
  };

  /** Glides a tapped tree or park to the middle of what is free. */
  const glideTo = (center: LngLat, atLeast = 0) => {
    if (!now.current) return;
    const zoom = Math.max(now.current.zoom, atLeast);
    // What a screen raises its map by, else the middle of its padding.
    const by = raise || (inset.bottom - inset.top) / 2;
    const to = { center: raised(center, by, zoom, now.current.bearing), zoom };
    going.current = to;
    raisedBy.current = raise;
    camera.current?.easeTo({
      ...to,
      duration: PLACE_GLIDE.duration,
      easing: "ease",
    });
  };

  // Open the card once the tree has grown, and let the tree go: the card
  // covers the map, and coming back finds it as it was.
  useEffect(() => {
    if (!selected) return;
    glideTo(selected.position, 16);
    const timer = setTimeout(() => {
      verify?.onSelect?.(selected);
      setSelected(null);
    }, PLACE_GLIDE.duration);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  // The sheet settles at another height: slide along with it. A sheet that
  // turns back halfway counts from where the map was going, so it ends
  // where it started. Nothing moves under a finger on the map.
  useEffect(() => {
    const by = raise - raisedBy.current;
    if (by === 0 || !now.current || touched.current) return;
    raisedBy.current = raise;
    const { center, zoom } = going.current ?? now.current;
    const to = {
      center: raised(center, by, zoom, now.current.bearing),
      zoom,
    };
    going.current = to;
    camera.current?.easeTo({ ...to, duration: SLIDE_MS });
  }, [raise]);

  useImperativeHandle(ref, () => ({
    showCredits: () => void map.current?.showAttribution(),
    flyTo: (center, zoom = 16) => flyTo(center, zoom, 800),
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
    return {
      center: raised(center, raise, DEFAULT_ZOOM),
      zoom: DEFAULT_ZOOM,
      pitch: 0,
    };
  });

  // Move when the points to show change, not on every render.
  const loaded = useRef(false);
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
        // Our own (i) opens its credits (MapCredit); the rest are in
        // MapControls, as Apple Maps keeps its own.
        attribution={false}
        compass
        compassPosition={{ top: inset.top, right: safe.right + 12 }}
        // Flat, as the Figma draws it: no tilting.
        touchPitch={false}
        ref={map}
        // The trees to verify regroup while the map zooms, not only once
        // it stops: otherwise they keep their size over a shrinking map,
        // then snap into pills. setZoom only re-renders on a new step.
        onRegionWillChange={(event) => {
          if (!event.nativeEvent.userInteraction) return;
          touched.current = true;
          going.current = null;
        }}
        onRegionIsChanging={(event) => {
          look(event.nativeEvent);
          moveGrain(event.nativeEvent);
          setZoom(Math.floor(event.nativeEvent.zoom / ZOOM_STEP) * ZOOM_STEP);
        }}
        onRegionDidChange={(event) => {
          look(event.nativeEvent);
          touched.current = false;
          going.current = null;
          moveGrain(event.nativeEvent);
          const { zoom, bounds } = event.nativeEvent;
          setZoom(Math.floor(zoom / ZOOM_STEP) * ZOOM_STEP);
          onViewChange?.({ bounds: [...bounds], zoom });
        }}
        onDidFinishLoadingMap={async () => {
          // The view it opened with, and moves since, are lost on a map that
          // had no size yet: a route found by then would never be framed.
          if (!loaded.current && fit?.length && !follow) fitTo(fit, 0);
          loaded.current = true;
          // The map may be gone by now (a screen that closed as it loaded).
          const zoom = await map.current?.getZoom().catch(() => undefined);
          const bounds = await map.current?.getBounds().catch(() => undefined);
          if (zoom === undefined || !bounds) return;
          setZoom(Math.floor(zoom / ZOOM_STEP) * ZOOM_STEP);
          onViewChange?.({ bounds: [...bounds], zoom });
        }}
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
          // With a card open, a tap only closes it, as in Apple Maps. A tap
          // on a card's × or button also reaches the map, at what the card
          // is about; were it to look there, the card would open again.
          if (tapped !== null) {
            setTapped(null);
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
          const tree = pickTree(features);
          setTapped(tree);
          if (tree) {
            onTreeCard?.();
            glideTo(tree.position);
            return;
          }
          onEmptyPress?.();
          // A park comes to the middle, near enough to see its trees.
          const [park] =
            (await map.current?.queryRenderedFeatures(
              [
                [x - 14, y - 14],
                [x + 14, y + 14],
              ],
              { layers: [PARK_MARKER] },
            )) ?? [];
          if (park?.geometry.type === "Point")
            glideTo(park.geometry.coordinates as LngLat, 16.5);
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
        {ownLayers}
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
              flyTo(
                [(west + east) / 2, (south + north) / 2],
                CLUSTER_ZOOM_TO,
                PLACE_GLIDE.duration,
              );
            } else if (tap?.type === "select" && verify?.onSelect) {
              setTapped(null);
              setSelected(tap.tree);
            }
          }}
        >
          {overlay.verify.map((layer) => (
            <Layer key={layer.id} {...(layer as LayerProps)} />
          ))}
        </GeoJSONSource>
        {pulsing ? (
          <ViewAnnotation
            key={`pulse-${pulsing.id}`}
            id="tree-pulse"
            lngLat={pulsing.position}
            // Under the other views, the distance left above all: the
            // iPhone's map would stack them by latitude, from 0 to 180.
            style={{ zIndex: -1 }}
          >
            <TreePulse size={discSize(pulsing, NEXT_PX)} />
          </ViewAnnotation>
        ) : null}
        {selected ? (
          <ViewAnnotation
            key={`selected-${selected.id}`}
            id="selected-tree"
            lngLat={selected.position}
          >
            <SelectedTree size={discSize(selected, SELECTED_PX)} />
          </ViewAnnotation>
        ) : null}
        {user && userLabel ? (
          <ViewAnnotation
            // Put up again after a new pulse: Android stacks by age.
            key={`user-label-${pulsing?.id ?? ""}`}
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
        {tapped ? (
          <ViewAnnotation
            key={`tapped-${tapped.position.join(",")}`}
            id="tapped"
            lngLat={tapped.position}
            anchor="bottom"
          >
            <TreeCard
              tree={tapped}
              rareTrees={rareTrees}
              onClose={() => setTapped(null)}
              onWalk={walkTo(tapped.position)}
              onVerify={(id) => {
                setTapped(null);
                router.push({
                  pathname: "/check",
                  params: { tree: id },
                });
              }}
            />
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
      {credit ? (
        <MapCredit
          onPress={() => void map.current?.showAttribution()}
          style={{
            position: "absolute",
            bottom: (padding?.bottom ?? 0) + 6,
            left: (padding?.left ?? 0) + safe.left + 10,
          }}
        />
      ) : null}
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

/** The trees regroup, and `zoom` moves, in steps this large. */
const ZOOM_STEP = 0.25;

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

/** A card over the map: a title, a close button, and what comes below. */
function MapCard({
  title,
  badge,
  onClose,
  onWalk,
  link,
  action,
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
  rareTrees,
}: {
  tree: MapTree;
  /** The rare trees they have verified: only these say they are rare. */
  rareTrees: readonly string[];
  onClose: () => void;
  onWalk?: (name: string) => void;
  /** Starts "report a tree" with it chosen; only demo trees offer it. */
  onVerify?: (id: string) => void;
}) {
  const { title, latin, rare, facts, url } = describeTree(
    tree,
    t.map.tree,
    LANG,
    rareTrees,
  );
  const id = tree.demo ? tree.id : null;
  return (
    <MapCard
      title={title}
      // The map's one tree drawing (markerIcons.ts).
      badge={<TreeBadge />}
      onClose={onClose}
      onWalk={onWalk}
      link={url ? { label: t.map.tree.page, url } : null}
      action={
        id && onVerify
          ? { label: t.map.tree.verify, onPress: () => onVerify(id) }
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
    // White over the map.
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
