import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, MapLayerMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type Ref,
} from "react";
import { useNavigate } from "react-router";
import { DIRECTION, LANG } from "../../lib/config";
import { LAND_CHANGED } from "../../lib/useStatusBarColor";
import { cx } from "../../lib/cx";
import { t } from "../../lib/i18n";
import { isDemoMode, subscribeDemoMode } from "../demo/mode";
import { readMapColors } from "./colors";
import { followGrain } from "./grain";
import { PLACE_GLIDE, ROUTE_GLIDE } from "./glide";
import { leavePicture, showPicture } from "./handover";
import { attachDesktopGestures } from "./gestures";
import {
  linesToGeoJSON,
  markersToGeoJSON,
  pointToGeoJSON,
  type LngLat,
  type MapLine,
  type MapMarker,
} from "./overlays";
import { lastView, rememberView } from "./startView";
import { useVerifiedRareTrees } from "../collection/hooks";
import { DEFAULT_CENTER, DEFAULT_ZOOM, type MapInsets } from "./defaults";
import { liveShadowTime } from "./shadows";
import {
  dayPhase,
  tintMapColors,
  underGrain,
  type DayPhase,
} from "./timeOfDay";
import {
  buildMapStyle,
  OVERLAY,
  PARK_MARKER,
  rareFilter,
  SHADOW_LAYERS,
  TREE_ICON_PIXEL_RATIO,
  TREE_TAP_LAYERS,
  TREE_ICONS,
  TREES,
  treeIconUrl,
  glyphsUrl,
  treeShadowPaint,
  treeTilesUrl,
} from "./style";
import { useTreeShadow, type TreeShadow } from "./useTreeShadow";
import { useWeather } from "../weather/useWeather";
import { pickTree } from "./tapped";
import { describeTree, type MapTree } from "./trees";
import { addMarkerImages } from "./mapImages";
import {
  attachUserLabel,
  attachVerifyLayer,
  type VerifyLayer,
} from "./verifyLayer";
import styles from "./MapView.module.css";

// MapLibre finds its worker next to its own file, which Vite moves when it
// bundles dependencies. The worker file has no imports, so hand Vite's copy
// of it to MapLibre instead.
maplibregl.setWorkerUrl(workerUrl);

/** How near a tapped park is shown, at least. */
const PARK_ZOOM = 16.5;

/** What a parent can do to the map through `ref`. */
export type MapHandle = {
  zoomIn(): void;
  zoomOut(): void;
  flyTo(center: LngLat, zoom?: number): void;
  /** Moves the map so every point is in view, clear of `insets`. */
  fitTo(points: LngLat[]): void;
  /**
   * The map as a PNG data URL, without the parts the floating panels
   * cover, for printing. Null before the map exists.
   */
  snapshot(): string | null;
  /**
   * A picture for paper: drawn on a hidden map `width` × `height` CSS
   * pixels at print resolution, always in the light style (paper is
   * light), fitted to `fit`. Lines and markers default to the map's own.
   * Null if it cannot be drawn.
   */
  printSnapshot(options: PrintSnapshotOptions): Promise<string | null>;
  /** The MapLibre map itself, for anything this API does not cover. */
  getMap(): maplibregl.Map | null;
};

export type PrintSnapshotOptions = {
  width: number;
  height: number;
  fit: LngLat[];
  lines?: readonly MapLine[];
  markers?: readonly MapMarker[];
  /** A dot, for example where the walk starts. */
  dot?: LngLat | null;
};

export type MapViewProps = {
  /** Where the map starts, and where it moves when this changes. */
  center?: LngLat;
  zoom?: number;
  /** Lines drawn over the streets, such as the stretches of a route. */
  lines?: readonly MapLine[];
  markers?: readonly MapMarker[];
  /** The location dot with its halo. Leave out to hide it. */
  userLocation?: LngLat | null;
  /** Beside the dot, on a walk: how far is left ("עוד 820 מ׳"). */
  userLabel?: string | null;
  /**
   * Trees waiting to be verified: pills and badges far out, the route's
   * trees on a walk (see verifyLayer.ts and treesToVerify.ts).
   */
  verify?: VerifyLayer;
  /** Space taken by floating panels, so fitTo() and flyTo() avoid them. */
  insets?: MapInsets;
  /**
   * Which bottom corner the map's (i) sits in (MapLibre's credit), above
   * `insets.bottom`. The other credits are in the settings.
   */
  credit?: "start" | "end";
  onMarkerClick?: (id: string) => void;
  onLineClick?: (id: string) => void;
  onMoveEnd?: (center: LngLat, zoom: number) => void;
  /** A tap on the map itself, not on a marker or line: where it landed. */
  onMapClick?: (point: LngLat) => void;
  /**
   * A box is open over the map: a tap anywhere outside it only calls this,
   * to close it. Moving the map does not.
   */
  onTapOutside?: () => void;
  /**
   * A tap where nothing opens. For a box that a tap on another tree swaps
   * for that tree's, so taps on the map keep their meaning.
   */
  onEmptyTap?: () => void;
  /**
   * Offers "walk here" on the card of a tapped tree, with the name the
   * card shows. Leave out where that makes no sense.
   */
  onWalkTo?: (point: LngLat, name: string) => void;
  /**
   * A street tree's card opened or closed, so a screen with a card of its
   * own shows one at a time. The other way round, the tree's card closes
   * when `verify.open` names a tree.
   */
  onTreeCard?: (change: TreeCardChange) => void;
  className?: string;
  ref?: Ref<MapHandle>;
};

/**
 * The GreenPath map. It fills its parent, so give the parent a size.
 *
 *     const [route] = useRoute();
 *     <MapView
 *       center={[34.81, 32.07]}
 *       lines={route.segments.map((s) => ({
 *         id: s.id,
 *         coordinates: s.coordinates,
 *         kind: s.shaded ? "shade" : "sun",
 *       }))}
 *       markers={[{ id: "to", position: dest, kind: "destination" }]}
 *       userLocation={location}
 *     />
 *
 * Change `lines` or `markers` and the map redraws them; nothing else moves.
 * The style follows the --map-* tokens and the app's theme, and the
 * labels are in the app's language.
 */
export function MapView({
  center,
  zoom,
  lines = NO_LINES,
  markers = NO_MARKERS,
  userLocation = null,
  userLabel = null,
  verify,
  insets,
  credit = "start",
  onMarkerClick,
  onLineClick,
  onMoveEnd,
  onMapClick,
  onTapOutside,
  onEmptyTap,
  onWalkTo,
  onTreeCard,
  className,
  ref,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  useLayoutEffect(() => {
    navigateRef.current = navigate;
  });
  const verifyRef = useRef<ReturnType<typeof attachVerifyLayer> | null>(null);
  const labelRef = useRef<ReturnType<typeof attachUserLabel> | null>(null);
  // The map's colours follow the time of day (timeOfDay.ts).
  const phase = useDayPhase();
  // The rare trees they have verified, the only ones shown as rare.
  const rare = useVerifiedRareTrees();

  const shadow = useTreeShadow(useWeather());
  // The latest props, for event handlers and for redrawing after a style
  // change. Refs, so the map is not rebuilt whenever a parent re-renders.
  const closeCardRef = useRef<(() => void) | null>(null);
  const latest = useRef({
    lines,
    markers,
    userLocation,
    userLabel,
    verify,
    phase,
    shadow,
    rare,
    insets,
    onMarkerClick,
    onLineClick,
    onMoveEnd,
    onMapClick,
    onTapOutside,
    onEmptyTap,
    onWalkTo,
    onTreeCard,
  });
  useLayoutEffect(() => {
    latest.current = {
      lines,
      markers,
      userLocation,
      userLabel,
      verify,
      phase,
      shadow,
      rare,
      insets,
      onMarkerClick,
      onLineClick,
      onMoveEnd,
      onMapClick,
      onTapOutside,
      onEmptyTap,
      onWalkTo,
      onTreeCard,
    };
  });

  // Create the map once. In the layout effect, so the last map's picture is
  // up before the browser paints the new screen (handover.ts).
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    enableRtlText();

    // Where the last map was left (startView.ts), unless told otherwise.
    const start = lastView();
    const map = new maplibregl.Map({
      container,
      style: liveStyle(latest.current),
      center: center ?? start?.center ?? DEFAULT_CENTER,
      zoom: zoom ?? start?.zoom ?? DEFAULT_ZOOM,
      attributionControl: false,
      // A calm, flat map, as the Figma draws it: no tilting, no turning.
      pitch: 0,
      maxPitch: 0,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      // Scrolling and pinching are ours, as maps.apple.com does them.
      scrollZoom: false,
      locale: mapLocale(),
    });
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    mapRef.current = map;
    const detachGestures = attachDesktopGestures(map);
    // The paper grain, printed on the map: it pans and zooms with it
    // (grain.ts, MapView.module.css). Right after the canvas, so the
    // markers and popups MapLibre adds later stay on top of it.
    const grain = document.createElement("div");
    grain.className = styles.grain;
    const grains = [
      document.createElement("div"),
      document.createElement("div"),
    ];
    grain.append(...grains);
    map.getCanvas().after(grain);
    showPicture(map);
    const stopGrain = followGrain(map, (layers) =>
      layers.forEach(({ x, y, size, opacity }, i) => {
        const style = grains[i].style;
        style.backgroundPosition = `${x}px ${y}px`;
        style.backgroundSize = `${size}px ${size}px`;
        style.opacity = String(opacity);
      }),
    );

    // The trees to verify, and the distance beside the dot.
    const colors = readMapColors();
    const verifyLayer = attachVerifyLayer(map, () => ({
      verify: latest.current.verify,
      colors,
      padding: toPadding(latest.current.insets),
      tappable: !latest.current.onTapOutside,
    }));
    const placeUserLabel = attachUserLabel(map);
    verifyRef.current = verifyLayer;
    labelRef.current = placeUserLabel;

    const redraw = () => {
      syncOverlays(map, latest.current);
      showRare(map, latest.current.rare);
      castShadows(map, latest.current.shadow);
      verifyLayer.update();
      placeUserLabel(latest.current.userLocation, latest.current.userLabel);
      // The badges, pills and pin; symbols waiting for them show once in.
      void addMarkerImages(map, colors).then(() => {
        if (map.isStyleLoaded()) {
          syncOverlays(map, latest.current);
          verifyLayer.update();
        }
      });
    };
    map.on("load", redraw);
    let drawn = false;
    map.once("load", () => (drawn = true));
    redrawRef.current = redraw;
    // The trees' crown icons (style.ts, TREE_ICONS), loaded when the style
    // first asks for them (MapLibre waits), and again after a theme change
    // drops them.
    map.setMissingStyleImageResolver(async (id) => {
      if (!TREE_ICONS.includes(id)) return;
      const { data } = await map
        .loadImage(treeIconUrl(window.location.origin, id))
        .catch(() => ({ data: null }));
      if (data && !map.hasImage(id)) {
        map.addImage(id, data, {
          sdf: true,
          pixelRatio: TREE_ICON_PIXEL_RATIO,
        });
      }
    });

    const clickable = (layer: string, key: "onMarkerClick" | "onLineClick") => {
      map.on("click", layer, (event: MapLayerMouseEvent) => {
        if (latest.current.onTapOutside) return;
        const id = event.features?.[0]?.properties?.id;
        if (typeof id === "string") latest.current[key]?.(id);
      });
      map.on("mouseenter", layer, () => {
        if (latest.current[key]) map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", layer, () => {
        map.getCanvas().style.cursor = "";
      });
    };
    clickable(OVERLAY.markers, "onMarkerClick");
    clickable(OVERLAY.destination, "onMarkerClick");
    clickable(OVERLAY.lines, "onLineClick");

    // A tap on a street tree says what it is, unless the screen uses taps
    // on the map for something else (placing a pin, say).
    const popup = new maplibregl.Popup({
      closeButton: true,
      // Closed below instead, so a tap on another tree swaps the card in
      // one go rather than only closing this one.
      closeOnClick: false,
      // Always over the tree: the map brings both to the middle, and a card
      // that picks its side would flip on the way.
      anchor: "bottom",
      maxWidth: "18rem",
      className: styles.treePopup,
      offset: 8,
    });
    // Closed from here, the code says what comes next itself; otherwise it
    // was its own ×.
    let closing = false;
    const closeCard = () => {
      if (!popup.isOpen()) return;
      closing = true;
      popup.remove();
      closing = false;
    };
    closeCardRef.current = closeCard;
    popup.on("close", () => {
      if (!closing) latest.current.onTreeCard?.("closed");
    });
    // Checking a tree starts "report a tree" with it chosen. Only demo
    // mode's trees offer it for now (shared/demo.ts).
    const verify = (tree: MapTree) => {
      closeCard();
      if (tree.id)
        void navigateRef.current(
          `/contribute?tree=${encodeURIComponent(tree.id)}`,
        );
    };
    const visible = (ids: readonly string[]) =>
      ids.filter((id) => map.getLayer(id));
    // The map glides until the tree and its card are in the middle of what
    // the floating panels leave free.
    const centreCard = () => {
      const card = popup.getElement()?.getBoundingClientRect();
      if (!card) return;
      const frame = map.getContainer().getBoundingClientRect();
      const pad = toPadding(latest.current.insets);
      const middle = (from: number, to: number) => (from + to) / 2;
      map.panBy(
        [
          middle(card.left, card.right) -
            middle(frame.left + pad.left, frame.right - pad.right),
          middle(card.top, card.bottom) -
            middle(frame.top + pad.top, frame.bottom - pad.bottom),
        ],
        PLACE_GLIDE,
      );
    };
    const showCard = (tree: MapTree) => {
      const walkTo = latest.current.onWalkTo;
      const walk = walkTo
        ? (name: string) => {
            closeCard();
            walkTo(tree.position, name);
          }
        : null;
      // The latest tap wins: a tree still growing to open its card does not.
      verifyLayer.unselect();
      popup
        .setLngLat(tree.position)
        .setDOMContent(treeCard(tree, walk, verify, latest.current.rare))
        .addTo(map);
      centreCard();
      latest.current.onTreeCard?.("opened");
    };
    for (const layer of [...TREE_TAP_LAYERS, PARK_MARKER]) {
      map.on("mouseenter", layer, () => {
        if (!latest.current.onMapClick)
          map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", layer, () => {
        map.getCanvas().style.cursor = "";
      });
    }

    map.on("click", (event) => {
      const outside = latest.current.onTapOutside;
      if (outside) {
        closeCard();
        outside();
        return;
      }
      const overlays = visible(OVERLAY_HITS);
      const onOverlay =
        overlays.length > 0 &&
        map.queryRenderedFeatures(event.point, { layers: overlays }).length > 0;
      const wasOpen = popup.isOpen();
      closeCard();
      if (onOverlay) {
        if (wasOpen) latest.current.onTreeCard?.("replaced");
        return;
      }
      const handler = latest.current.onMapClick;
      if (handler) {
        handler([event.lngLat.lng, event.lngLat.lat]);
        return;
      }
      const layers = visible(TREE_TAP_LAYERS);
      // Trunks are small: look a few pixels around the pointer.
      const { x, y } = event.point;
      const tree = layers.length
        ? pickTree(
            map.queryRenderedFeatures(
              [
                [x - 6, y - 6],
                [x + 6, y + 6],
              ],
              { layers },
            ),
          )
        : null;
      if (tree) {
        showCard(tree);
        return;
      }
      // One tap closes one box.
      if (wasOpen) latest.current.onTreeCard?.("closed");
      else latest.current.onEmptyTap?.();
      // A park comes to the middle, near enough to see its trees.
      const park = visible([PARK_MARKER]).length
        ? map.queryRenderedFeatures(event.point, { layers: [PARK_MARKER] })[0]
        : undefined;
      if (park?.geometry.type === "Point")
        map.easeTo({
          ...PLACE_GLIDE,
          center: park.geometry.coordinates as LngLat,
          zoom: Math.max(map.getZoom(), PARK_ZOOM),
          padding: toPadding(latest.current.insets),
        });
    });

    // The middle of the screen, which is not MapLibre's centre once the map
    // has moved clear of the panels: the next map opens with none.
    const middle = () => {
      const { clientWidth, clientHeight } = map.getContainer();
      return map.unproject([clientWidth / 2, clientHeight / 2]);
    };
    // Where the map opened counts as the first move.
    map.once("load", () => {
      const c = middle();
      latest.current.onMoveEnd?.([c.lng, c.lat], map.getZoom());
    });
    map.on("moveend", () => {
      const c = middle();
      rememberView({ center: [c.lng, c.lat], zoom: map.getZoom() });
      latest.current.onMoveEnd?.([c.lng, c.lat], map.getZoom());
    });

    // Demo mode on or off: the demo trees come and go with the style.
    const stopFollowingDemo = subscribeDemoMode(() => {
      closeCard();
      map.setStyle(liveStyle(latest.current), { diff: true });
      map.once("styledata", redraw);
    });

    return () => {
      if (drawn) leavePicture(map, `.${styles.selectedTree}`);
      verifyLayer.detach();
      placeUserLabel(null, null);
      verifyRef.current = null;
      closeCardRef.current = null;
      labelRef.current = null;
      redrawRef.current = null;
      detachGestures();
      stopGrain();
      stopFollowingDemo();
      map.remove();
      mapRef.current = null;
    };
    // The map is created once; later prop changes are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A tree's card on the screen: the map's own closes.
  const openTree = verify?.open;
  useEffect(() => {
    if (openTree) closeCardRef.current?.();
  }, [openTree]);

  // Redraw our data when it changes.
  const redrawRef = useRef<(() => void) | null>(null);
  // MapLibre's own (i): the map's credit (style.ts, ATTRIBUTION), compact,
  // open when the app's first map shows and folded once that is moved, or
  // after the five seconds OpenStreetMap asks for
  // (osmfoundation.org/wiki/Licence/Attribution_Guidelines). Every map after
  // it starts folded. In the bottom corner `credit` names, in the app's look
  // (MapView.module.css).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const atStart = credit === "start";
    const left = atStart === (DIRECTION === "ltr");
    const control = new maplibregl.AttributionControl({
      compact: true,
      // Not its own "MapLibre" link: MapLibre is in the settings' credits.
      customAttribution: [],
    });
    map.addControl(control, left ? "bottom-left" : "bottom-right");
    const classes = map
      .getContainer()
      .querySelector(".maplibregl-ctrl-attrib")?.classList;
    // MapLibre opens it when its text arrives, with the style or a source:
    // folded in the same moment, so it never flashes. Only that once, so a
    // person can still open it.
    const fold = () => {
      if (!classes?.contains("maplibregl-compact-show")) return;
      classes.remove("maplibregl-compact-show");
      stopWaiting();
    };
    const stopWaiting = () => {
      map.off("styledata", fold);
      map.off("sourcedata", fold);
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (creditShown) {
      map.on("styledata", fold);
      map.on("sourcedata", fold);
      fold();
    } else {
      timer = setTimeout(() => {
        creditShown = true;
        fold();
      }, CREDIT_MS);
    }
    return () => {
      clearTimeout(timer);
      stopWaiting();
      // Not once the map itself is gone (its own effect cleans up first).
      if (mapRef.current === map) map.removeControl(control);
    };
  }, [credit]);

  useEffect(() => {
    const map = mapRef.current;
    if (map?.getSource(OVERLAY.linesSource)) syncOverlays(map, latest.current);
  }, [lines, markers, userLocation]);
  // Not gated on isStyleLoaded(), which is false while tiles load (all the
  // time when following a walker): the source is there once the style is.
  useEffect(() => {
    verifyRef.current?.update();
  }, [verify]);
  useEffect(() => {
    if (mapRef.current) showRare(mapRef.current, rare);
  }, [rare]);
  useEffect(() => {
    if (mapRef.current) castShadows(mapRef.current, shadow);
  }, [shadow]);
  useEffect(() => {
    labelRef.current?.(userLocation, userLabel);
  }, [userLocation, userLabel]);

  // Morning, midday, evening or night: the same style in that part of the
  // day's colours, swapped in place (only the changed paints).
  const firstPhase = useRef(true);
  useEffect(() => {
    const map = mapRef.current;
    // The strip behind an installed iPhone's clock is the map's land, as it
    // looks at this hour (client/lib/useStatusBarColor.ts).
    if (containerRef.current)
      containerRef.current.dataset.statusBar = underGrain(
        tintMapColors(readMapColors(), phase).land,
      );
    window.dispatchEvent(new Event(LAND_CHANGED));
    if (firstPhase.current) {
      firstPhase.current = false;
      return;
    }
    if (!map) return;
    map.setStyle(liveStyle(latest.current), { diff: true });
    map.once("styledata", () => redrawRef.current?.());
  }, [phase]);

  // Move when the centre or zoom props change (by value, not identity).
  const [lng, lat] = center ?? [];
  useEffect(() => {
    const map = mapRef.current;
    if (!map || lng === undefined || lat === undefined) return;
    const here = map.getCenter();
    if (here.lng === lng && here.lat === lat && map.getZoom() === zoom) return;
    map.easeTo({
      center: [lng, lat],
      zoom: zoom ?? map.getZoom(),
      padding: toPadding(latest.current.insets),
      ...PLACE_GLIDE,
    });
  }, [lng, lat, zoom]);

  useImperativeHandle(
    ref,
    () => ({
      zoomIn: () => mapRef.current?.zoomIn(),
      zoomOut: () => mapRef.current?.zoomOut(),
      flyTo: (to, toZoom) =>
        mapRef.current?.flyTo({
          center: to,
          zoom: toZoom ?? Math.max(mapRef.current.getZoom(), 16),
          padding: toPadding(latest.current.insets),
        }),
      fitTo: (points) => {
        const map = mapRef.current;
        if (!map || points.length === 0) return;
        const bounds = new maplibregl.LngLatBounds(points[0], points[0]);
        for (const point of points) bounds.extend(point);
        const padding = toPadding(latest.current.insets);
        // A smaller margin where the panels leave only a strip of map, or
        // the points would shrink to a dot in it.
        const free =
          map.getContainer().clientHeight - padding.top - padding.bottom;
        map.fitBounds(bounds, {
          padding: addMargin(padding, Math.max(16, Math.min(48, free / 6))),
          // Not on top of the padding an earlier move left.
          absolutePadding: true,
          maxZoom: 17,
          ...ROUTE_GLIDE,
        });
      },
      snapshot: () => {
        const map = mapRef.current;
        return map ? snapshot(map, toPadding(latest.current.insets)) : null;
      },
      printSnapshot: (options) =>
        printSnapshot(options, {
          lines: options.lines ?? latest.current.lines,
          markers: options.markers ?? latest.current.markers,
          userLocation: options.dot ?? null,
        }),
      getMap: () => mapRef.current,
    }),
    [],
  );

  return (
    <div
      ref={containerRef}
      className={cx(styles.map, className)}
      data-credit={credit}
      role="region"
      aria-label={t.map.label}
      // The (i) stays clear of the panels at the bottom.
      style={{ "--credit-bottom": `${insets?.bottom ?? 0}px` } as CSSProperties}
    />
  );
}

/** "replaced": by a tap on something else that opens or zooms. */
export type TreeCardChange = "opened" | "closed" | "replaced";

/** How long the map's credit stays open by itself. */
const CREDIT_MS = 5000;
/** Whether it has been, since the app was opened. */
let creditShown = false;

/** Taps on these are the screen's, not a tap on the map or a street tree. */
const OVERLAY_HITS: string[] = [
  OVERLAY.markers,
  OVERLAY.destination,
  OVERLAY.lines,
  OVERLAY.verify,
];

const NO_LINES: readonly MapLine[] = [];
const NO_MARKERS: readonly MapMarker[] = [];

type OverlayState = {
  lines: readonly MapLine[];
  markers: readonly MapMarker[];
  userLocation: LngLat | null;
};

function syncOverlays(map: maplibregl.Map, state: OverlayState) {
  const set = (id: string, data: GeoJSON.FeatureCollection) =>
    map.getSource<GeoJSONSource>(id)?.setData(data);
  set(OVERLAY.linesSource, linesToGeoJSON(state.lines));
  set(OVERLAY.markersSource, markersToGeoJSON(state.markers));
  set(OVERLAY.userSource, pointToGeoJSON(state.userLocation));
}

/**
 * The part of the day the map's colours follow (timeOfDay.ts), where the
 * map was last left: checked every minute, it changes four times a day.
 */
function useDayPhase(): DayPhase {
  const where = () => lastView()?.center ?? DEFAULT_CENTER;
  const [phase, setPhase] = useState(() => dayPhase(liveShadowTime(), where()));
  useEffect(() => {
    const timer = setInterval(
      () => setPhase(dayPhase(liveShadowTime(), where())),
      60_000,
    );
    return () => clearInterval(timer);
  }, []);
  return phase;
}

/**
 * The live map's style: the Figma's colours in the light of this part of
 * the day (timeOfDay.ts), and the street trees with their shadows.
 */
function liveStyle({ phase, shadow }: { phase: DayPhase; shadow: TreeShadow }) {
  return buildMapStyle({
    colors: tintMapColors(readMapColors(), phase),
    lang: LANG,
    glyphs: glyphsUrl(window.location.origin),
    treeTiles: treeTilesUrl(window.location.origin),
    treeShadow: shadow.offset,
    demoTrees: isDemoMode(),
  });
}

/** A card for the popup, built from text nodes only. */
function cardBuilder() {
  const card = document.createElement("div");
  card.className = styles.treeCard;
  const add = (tag: string, className: string, text: string) => {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    card.append(element);
    return element;
  };
  const link = (text: string, url: string) => {
    const element = add("a", styles.treeLink, text) as HTMLAnchorElement;
    element.href = url;
    element.target = "_blank";
    element.rel = "noreferrer";
  };
  const walkButton = (walk: ((name: string) => void) | null, name: string) => {
    if (!walk) return;
    const button = add(
      "button",
      styles.treeWalk,
      t.map.walkHere,
    ) as HTMLButtonElement;
    button.type = "button";
    button.addEventListener("click", () => walk(name));
  };
  return { card, add, link, walkButton };
}

/** The trees' shadows where the sun puts them now, as dark as it is clear. */
function castShadows(map: maplibregl.Map, { offset, strength }: TreeShadow) {
  const paint = treeShadowPaint(offset, strength);
  for (const layer of SHADOW_LAYERS) {
    if (!map.getLayer(layer)) continue;
    map.setPaintProperty(layer, "icon-translate", paint["icon-translate"]);
    map.setPaintProperty(layer, "icon-opacity", paint["icon-opacity"]);
  }
}

/** Sparkles on the rare trees the person has verified (style.ts). */
function showRare(map: maplibregl.Map, verified: readonly string[]) {
  if (map.getLayer(TREES.rare)) map.setFilter(TREES.rare, rareFilter(verified));
}

/** What a tapped tree's popup shows. */
function treeCard(
  tree: MapTree,
  walk: ((name: string) => void) | null,
  onVerify?: (tree: MapTree) => void,
  verified: readonly string[] = [],
) {
  const { title, latin, rare, facts, url } = describeTree(
    tree,
    t.map.tree,
    LANG,
    verified,
  );
  const { card, add, link, walkButton } = cardBuilder();
  add("p", styles.treeTitle, title);
  if (latin) {
    const element = add("p", styles.treeLatin, latin);
    element.lang = "la";
  }
  // The same sparkle as on the map, before why it is there.
  if (rare) add("p", styles.treeRare, `✦ ${rare}`);
  add("p", styles.treeFacts, facts);
  walkButton(walk, title);
  if (url) link(t.map.tree.page, url);
  if (tree.demo && tree.id && onVerify) {
    const button = add(
      "button",
      styles.treeVerify,
      t.map.tree.verify,
    ) as HTMLButtonElement;
    button.type = "button";
    button.addEventListener("click", () => onVerify(tree));
  }
  return card;
}

/**
 * Draws the map once more and copies it out at once, before the browser
 * clears the WebGL buffer, so it needs no preserveDrawingBuffer.
 */
function snapshot(
  map: maplibregl.Map,
  padding: ReturnType<typeof toPadding>,
): string | null {
  map.redraw();
  const canvas = map.getCanvas();
  const ratio = canvas.width / (canvas.clientWidth || canvas.width);
  let x = padding.left * ratio;
  let y = padding.top * ratio;
  let width = canvas.width - (padding.left + padding.right) * ratio;
  let height = canvas.height - (padding.top + padding.bottom) * ratio;
  if (width < canvas.width / 4 || height < canvas.height / 4) {
    [x, y, width, height] = [0, 0, canvas.width, canvas.height];
  }
  const out = document.createElement("canvas");
  out.width = Math.round(width);
  out.height = Math.round(height);
  const context = out.getContext("2d");
  if (!context) return null;
  context.drawImage(canvas, x, y, width, height, 0, 0, out.width, out.height);
  return out.toDataURL("image/png");
}

/** Dots per CSS pixel on paper: about 290 dpi, sharp on a laser printer. */
const PRINT_PIXEL_RATIO = 3;

/** Draws a hidden light map for printing, then takes its snapshot. */
async function printSnapshot(
  { width, height, fit }: PrintSnapshotOptions,
  overlays: OverlayState,
): Promise<string | null> {
  if (fit.length === 0) return null;
  const container = document.createElement("div");
  Object.assign(container.style, {
    position: "fixed",
    insetInlineStart: "-10000px",
    insetBlockStart: "0",
    width: `${Math.round(width)}px`,
    height: `${Math.round(height)}px`,
    visibility: "hidden",
    pointerEvents: "none",
  });
  document.body.append(container);
  const bounds = new maplibregl.LngLatBounds(fit[0], fit[0]);
  for (const point of fit) bounds.extend(point);
  const lightColors = readMapColors();
  const map = new maplibregl.Map({
    container,
    style: buildMapStyle({
      colors: lightColors,
      lang: LANG,
      glyphs: glyphsUrl(window.location.origin),
    }),
    bounds,
    fitBoundsOptions: { padding: 32, maxZoom: 17 },
    attributionControl: false,
    interactive: false,
    fadeDuration: 0,
    pixelRatio: PRINT_PIXEL_RATIO,
    locale: mapLocale(),
  });
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timeout")), 15_000);
      map.once("load", async () => {
        await addMarkerImages(map, lightColors);
        syncOverlays(map, overlays);
        map.once("idle", () => {
          clearTimeout(timer);
          resolve();
        });
      });
    });
    return snapshot(map, { top: 0, bottom: 0, left: 0, right: 0 });
  } catch {
    return null;
  } finally {
    map.remove();
    container.remove();
  }
}

function toPadding(insets: MapInsets = {}) {
  const start = insets.start ?? 0;
  const end = insets.end ?? 0;
  const ltr = DIRECTION === "ltr";
  return {
    top: insets.top ?? 0,
    bottom: insets.bottom ?? 0,
    left: ltr ? start : end,
    right: ltr ? end : start,
  };
}

function addMargin(
  padding: ReturnType<typeof toPadding>,
  margin: number,
): ReturnType<typeof toPadding> {
  return {
    top: padding.top + margin,
    bottom: padding.bottom + margin,
    left: padding.left + margin,
    right: padding.right + margin,
  };
}

/** The words on MapLibre's own controls, in our language. */
function mapLocale(): Record<string, string> {
  return {
    "Map.Title": t.map.label,
  };
}

/**
 * Hebrew and Arabic labels need MapLibre's right-to-left text plugin, which
 * puts letters in reading order and joins Arabic letters. It is loaded from
 * a CDN the first time a right-to-left label is drawn.
 */
const RTL_TEXT_PLUGIN =
  "https://unpkg.com/@mapbox/mapbox-gl-rtl-text@0.3.0/dist/mapbox-gl-rtl-text.js";

function enableRtlText() {
  if (maplibregl.getRTLTextPluginStatus() !== "unavailable") return;
  maplibregl.setRTLTextPlugin(RTL_TEXT_PLUGIN, true).catch((error: unknown) => {
    console.warn("Could not load the right-to-left map text plugin", error);
  });
}
