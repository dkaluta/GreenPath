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
  type Ref,
} from "react";
import { useNavigate } from "react-router";
import { DIRECTION, LANG } from "../../lib/config";
import { cx } from "../../lib/cx";
import { t } from "../../lib/i18n";
import { currentTheme, subscribeTheme } from "../../lib/theme";
import { demoTreesGeoJSON } from "@shared/demo";
import { isDemoMode, subscribeDemoMode } from "../demo/mode";
import { canopiesToGeoJSON, type TreePoint } from "./canopies";
import { markerColors, readMapColors } from "./colors";
import { followGrain } from "./grain";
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
import {
  DEFAULT_CENTER,
  DEFAULT_ZOOM,
  type MapFilter,
  type MapFilters,
  type MapInsets,
} from "./defaults";
import { describeAmenity, type MapAmenity } from "./amenities";
import {
  liveShadowTime,
  NO_SHADOWS,
  shadowsToGeoJSON,
  SHADOWS_MIN_ZOOM,
  shadowStrength,
  shadowTimeKey,
  sunAt,
  sunLight,
  treeShadowAt,
  type ShadowTime,
} from "./shadows";
import { useWeather } from "../weather/useWeather";
import {
  BUILDING_SHADOW_OPACITY,
  buildMapStyle,
  BUILDINGS,
  inView,
  MAX_PITCH,
  OVERLAY,
  PITCH_3D,
  TOGGLEABLE_LAYERS,
  TREE_ICON_PIXEL_RATIO,
  TREE_ICONS,
  treeIconUrl,
  TREES,
  treeShadowPaint,
  glyphsUrl,
  treeTilesUrl,
} from "./style";
import { pickTapped, tappableLayers, type Tapped } from "./tapped";
import { describeTree, type MapTree } from "./trees";
import { addMarkerImages } from "./mapImages";
import { amenityBadgeIcon, amenityNextIcon, SELECTED_PX } from "./markerIcons";
import { SELECT_GROW_MS } from "./treesToVerify";
import { useMap3D } from "./view3d";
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
  /** Layers to show. Missing keys count as on. */
  filters?: Partial<MapFilters>;
  /**
   * The shadows drawn: those of this clock hour on the day routing scores
   * shade for (shared/sun.ts), such as a route's shade_hour, so the map
   * matches the route's shade; null for none. Leave out for the real sun,
   * now (shadows.ts, liveShadowTime). Either way they fade under clouds
   * (GET /api/weather, shadows.ts shadowStrength).
   */
  shadowHour?: number | null;
  /**
   * 3D: the map tilted, the buildings and trees standing, lit by the sun of
   * `shadowHour`. Leave out for the person's own choice (view3d.ts, the
   * 2D/3D button); a walk's turn-by-turn passes true.
   */
  solid?: boolean;
  /** Space taken by floating panels, so fitTo() and flyTo() avoid them. */
  insets?: MapInsets;
  /** Which bottom corner the OpenStreetMap credit sits in. */
  attribution?: "start" | "end";
  onMarkerClick?: (id: string) => void;
  onLineClick?: (id: string) => void;
  onMoveEnd?: (center: LngLat, zoom: number) => void;
  /** A tap on the map itself, not on a marker or line: where it landed. */
  onMapClick?: (point: LngLat) => void;
  /**
   * Offers "walk here" on the card of a tapped tree, fountain or bench,
   * with the name the card shows. Leave out where that makes no sense.
   */
  onWalkTo?: (point: LngLat, name: string) => void;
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
  filters,
  shadowHour,
  solid: solidProp,
  insets,
  attribution = "start",
  onMarkerClick,
  onLineClick,
  onMoveEnd,
  onMapClick,
  onWalkTo,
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
  const now = useLiveShadowTime();
  const hour: ShadowTime = shadowHour === undefined ? now : shadowHour;
  const strength = shadowStrength(useWeather());
  const chosen3D = useMap3D();
  const solid = solidProp ?? chosen3D;

  // The latest props, for event handlers and for redrawing after a style
  // change. Refs, so the map is not rebuilt whenever a parent re-renders.
  const latest = useRef({
    lines,
    markers,
    userLocation,
    userLabel,
    verify,
    filters,
    shadowHour: hour,
    strength,
    solid,
    insets,
    onMarkerClick,
    onLineClick,
    onMoveEnd,
    onMapClick,
    onWalkTo,
  });
  useLayoutEffect(() => {
    latest.current = {
      lines,
      markers,
      userLocation,
      userLabel,
      verify,
      filters,
      shadowHour: hour,
      strength,
      solid,
      insets,
      onMarkerClick,
      onLineClick,
      onMoveEnd,
      onMapClick,
      onWalkTo,
    };
  });

  // Create the map once.
  useEffect(() => {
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
      pitch: latest.current.solid ? PITCH_3D : 0,
      attributionControl: false,
      // A calm, flat map in 2D: no tilting, no turning. The 3D view
      // tilts, and lets the person tilt and turn it (applyView).
      maxPitch: MAX_PITCH,
      // Scrolling and pinching are ours, as maps.apple.com does them.
      scrollZoom: false,
      locale: mapLocale(),
    });
    applyView(map, latest.current.solid, false);
    map.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      physicalCorner(attribution),
    );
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
    const stopGrain = followGrain(map, (layers) =>
      layers.forEach(({ x, y, size, opacity }, i) => {
        const style = grains[i].style;
        style.backgroundPosition = `${x}px ${y}px`;
        style.backgroundSize = `${size}px ${size}px`;
        style.opacity = String(opacity);
      }),
    );

    // The trees to verify, and the distance beside the dot.
    let colors = readMapColors();
    const verifyLayer = attachVerifyLayer(map, () => ({
      verify: latest.current.verify,
      colors,
      visible: latest.current.filters?.trees !== false,
      padding: toPadding(latest.current.insets),
    }));
    const placeUserLabel = attachUserLabel(map);
    verifyRef.current = verifyLayer;
    labelRef.current = placeUserLabel;

    const shadows = new ShadowCaster(map);
    shadowsRef.current = shadows;
    const canopies = new CanopyBuilder(map);
    canopiesRef.current = canopies;
    const redraw = () => {
      syncOverlays(map, latest.current);
      shadows.update(latest.current, true);
      canopies.update(latest.current, true);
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
    // Once the map has stopped and its tiles are in, cast the shadows of
    // what is in view (skipped when nothing has changed since).
    map.on("idle", () => {
      shadows.update(latest.current);
      canopies.update(latest.current);
    });
    // The credit starts as the small (i) button, not spread over the controls.
    map.once("load", () => {
      const credit = container.querySelector(".maplibregl-ctrl-attrib");
      credit?.classList.remove("maplibregl-compact-show");
      credit?.removeAttribute("open");
    });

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

    // A tap on a street tree, drinking fountain or bench says what it is,
    // unless the screen uses taps on the map for something else (placing
    // a pin, say).
    const popup = new maplibregl.Popup({
      closeButton: true,
      // Closed below instead, so a tap on another tree swaps the card in
      // one go rather than only closing this one.
      closeOnClick: false,
      maxWidth: "18rem",
      className: styles.treePopup,
      offset: 8,
    });
    // Checking a tree starts "report a tree" with it chosen. Only demo
    // mode's trees offer it for now (shared/demo.ts).
    const verify = (tree: MapTree) => {
      popup.remove();
      if (tree.id)
        void navigateRef.current(
          `/contribute?tree=${encodeURIComponent(tree.id)}`,
        );
    };
    // A tree with an id has stories: short notes, on a page of their own.
    const openStories = (tree: MapTree, name: string) => {
      popup.remove();
      if (tree.id)
        void navigateRef.current(
          `/tree/${encodeURIComponent(tree.id)}/stories`,
          { state: { name } },
        );
    };
    const visible = (ids: readonly string[]) =>
      ids.filter((id) => map.getLayer(id));
    // A card that opens under a floating panel (the desktop's search
    // panel, say) moves the map until it is clear of them all.
    const keepCardInView = () => {
      const card = popup.getElement()?.getBoundingClientRect();
      if (!card) return;
      const frame = map.getContainer().getBoundingClientRect();
      const pad = addMargin(toPadding(latest.current.insets), 12);
      const over = (start: number, end: number, from: number, to: number) =>
        start < from ? start - from : end > to ? end - to : 0;
      const dx = over(
        card.left,
        card.right,
        frame.left + pad.left,
        frame.right - pad.right,
      );
      const dy = over(
        card.top,
        card.bottom,
        frame.top + pad.top,
        frame.bottom - pad.bottom,
      );
      if (dx || dy) map.panBy([dx, dy], { duration: 300 });
    };
    const showCard = (tapped: Tapped) => {
      const position =
        tapped.type === "tree" ? tapped.tree.position : tapped.amenity.position;
      const walkTo = latest.current.onWalkTo;
      const walk = walkTo
        ? (name: string) => {
            popup.remove();
            walkTo(position, name);
          }
        : null;
      if (tapped.type === "tree") {
        popup
          .setOffset(8)
          .setLngLat(position)
          .setDOMContent(treeCard(tapped.tree, walk, verify, openStories))
          .addTo(map);
        keepCardInView();
        return;
      }
      // A fountain or bench grows from its badge into the yellow disc, as
      // a tapped tree to verify does, then its card opens above it.
      const { kind } = tapped.amenity;
      const c = markerColors(colors);
      const element = document.createElement("div");
      element.className = styles.selectedTree;
      // Our own SVG strings (markerIcons.ts), not anything from the data.
      element.innerHTML =
        `<span class="${styles.selectedFrom}">${amenityBadgeIcon(kind, c).svg}</span>` +
        `<span class="${styles.selectedTo}">${amenityNextIcon(kind, c).svg}</span>`;
      element.style.setProperty("--grow-ms", `${SELECT_GROW_MS}ms`);
      const marker = new maplibregl.Marker({ element })
        .setLngLat(position)
        .addTo(map);
      const timer = setTimeout(() => {
        popup
          .setOffset(SELECTED_PX / 2 + 4)
          .setLngLat(position)
          .setDOMContent(amenityCard(tapped.amenity, walk))
          .addTo(map);
        keepCardInView();
      }, SELECT_GROW_MS);
      clearSelection = () => {
        clearTimeout(timer);
        marker.remove();
      };
    };
    let clearSelection = () => {};
    popup.on("close", () => {
      clearSelection();
      clearSelection = () => {};
    });
    for (const layer of tappableLayers()) {
      map.on("mouseenter", layer, () => {
        if (!latest.current.onMapClick)
          map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", layer, () => {
        map.getCanvas().style.cursor = "";
      });
    }

    map.on("click", (event) => {
      const overlays = visible(OVERLAY_HITS);
      const onOverlay =
        overlays.length > 0 &&
        map.queryRenderedFeatures(event.point, { layers: overlays }).length > 0;
      popup.remove();
      clearSelection();
      if (onOverlay) return;
      const handler = latest.current.onMapClick;
      if (handler) {
        handler([event.lngLat.lng, event.lngLat.lat]);
        return;
      }
      const layers = visible(tappableLayers(latest.current.filters));
      if (layers.length === 0) return;
      // Benches and trunks are small: look a few pixels around the pointer.
      const { x, y } = event.point;
      const tapped = pickTapped(
        map.queryRenderedFeatures(
          [
            [x - 6, y - 6],
            [x + 6, y + 6],
          ],
          { layers },
        ),
        [event.lngLat.lng, event.lngLat.lat],
      );
      if (tapped) showCard(tapped);
    });

    // Where the map opened counts as the first move.
    map.once("load", () => {
      const c = map.getCenter();
      latest.current.onMoveEnd?.([c.lng, c.lat], map.getZoom());
    });
    map.on("moveend", () => {
      const c = map.getCenter();
      rememberView({ center: [c.lng, c.lat], zoom: map.getZoom() });
      latest.current.onMoveEnd?.([c.lng, c.lat], map.getZoom());
    });

    // Light and dark: when the theme changes (the menu's switch, or the
    // computer under System), tokens.css has already switched the --map-*
    // tokens. Rebuild the style from them, then put our data back.
    let theme = currentTheme();
    const stopFollowingTheme = subscribeTheme(() => {
      if (currentTheme() === theme) return;
      theme = currentTheme();
      colors = readMapColors();
      map.setStyle(liveStyle(latest.current), {
        diff: true,
      });
      map.once("styledata", redraw);
    });

    // Demo mode on or off: the demo trees come and go with the style.
    const stopFollowingDemo = subscribeDemoMode(() => {
      popup.remove();
      map.setStyle(liveStyle(latest.current), { diff: true });
      map.once("styledata", redraw);
    });

    return () => {
      verifyLayer.detach();
      placeUserLabel(null, null);
      verifyRef.current = null;
      labelRef.current = null;
      shadows.stop();
      shadowsRef.current = null;
      canopies.stop();
      canopiesRef.current = null;
      detachGestures();
      stopGrain();
      stopFollowingTheme();
      stopFollowingDemo();
      map.remove();
      mapRef.current = null;
    };
    // The map is created once; later prop changes are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Redraw our data when it changes.
  const shadowsRef = useRef<ShadowCaster | null>(null);
  const canopiesRef = useRef<CanopyBuilder | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (map?.getSource(OVERLAY.linesSource)) syncOverlays(map, latest.current);
  }, [lines, markers, userLocation, filters]);
  // Not gated on isStyleLoaded(), which is false while tiles load (all the
  // time when following a walker): the source is there once the style is.
  useEffect(() => {
    verifyRef.current?.update();
  }, [verify, filters]);
  useEffect(() => {
    labelRef.current?.(userLocation, userLabel);
  }, [userLocation, userLabel]);
  useEffect(() => {
    const map = mapRef.current;
    if (map?.isStyleLoaded()) syncOverlays(map, latest.current);
    shadowsRef.current?.update(latest.current);
    // The walls are lit from where the shadows fall away from. A style
    // still loading refuses; it was built with this hour's light anyway.
    try {
      map?.setLight(sunLight(hour));
    } catch {
      // liveStyle() has it.
    }
  }, [hour, strength, filters?.shadows]);

  // 2D or 3D: tilt (or lay flat) and swap the flat buildings and trees for
  // standing ones.
  const firstView = useRef(true);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (firstView.current) {
      firstView.current = false;
      return;
    }
    applyView(map, solid, true);
    if (map.style) syncOverlays(map, latest.current);
    canopiesRef.current?.update(latest.current, true);
  }, [solid]);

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
        map.fitBounds(bounds, {
          padding: addMargin(toPadding(latest.current.insets), 48),
          maxZoom: 17,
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
          filters: latest.current.filters,
          shadowHour: latest.current.shadowHour,
          // On paper the shadows show where the shade is, whatever the sky.
          strength: 1,
          solid: false,
        }),
      getMap: () => mapRef.current,
    }),
    [],
  );

  return (
    <div
      ref={containerRef}
      className={cx(styles.map, className)}
      role="region"
      aria-label={t.map.label}
    />
  );
}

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
  filters?: Partial<MapFilters>;
  shadowHour: ShadowTime;
  /** How dark the shadows are, 0 to 1 (shadows.ts, shadowStrength). */
  strength: number;
  solid: boolean;
};

function syncOverlays(map: maplibregl.Map, state: OverlayState) {
  const set = (id: string, data: GeoJSON.FeatureCollection) =>
    map.getSource<GeoJSONSource>(id)?.setData(data);
  set(OVERLAY.linesSource, linesToGeoJSON(state.lines));
  set(OVERLAY.markersSource, markersToGeoJSON(state.markers));
  set(OVERLAY.userSource, pointToGeoJSON(state.userLocation));

  const on = (filter: MapFilter) => state.filters?.[filter] !== false;
  const show = (layer: string, visible: boolean) => {
    if (map.getLayer(layer)) {
      const shown = visible && inView(layer, state.solid);
      map.setLayoutProperty(layer, "visibility", shown ? "visible" : "none");
    }
  };
  show(BUILDINGS.layer, true);
  show(BUILDINGS.extrusion, true);
  show(OVERLAY.lines, on("shade"));
  show(OVERLAY.linesCasing, on("shade"));
  show(OVERLAY.walkedDots, on("shade"));
  show(OVERLAY.routeDashes, on("shade"));
  show(OVERLAY.shadows, on("shadows"));
  for (const [filter, layers] of Object.entries(TOGGLEABLE_LAYERS)) {
    for (const layer of layers) show(layer, on(filter as MapFilter));
  }

  // The trees' shadows are the shade: they go with "shade", and with the
  // trees. "shadows" is the buildings' alone (OVERLAY.shadows, above).
  show(TREES.shadow, on("trees") && on("shade"));
  if (map.getLayer(TREES.shadow)) {
    const paint = treeShadowPaint(
      treeShadowAt(state.shadowHour),
      state.strength,
    );
    map.setPaintProperty(
      TREES.shadow,
      "icon-translate",
      paint["icon-translate"],
    );
    map.setPaintProperty(TREES.shadow, "icon-opacity", paint["icon-opacity"]);
  }
  if (map.getLayer(OVERLAY.shadows))
    map.setPaintProperty(
      OVERLAY.shadows,
      "fill-extrusion-opacity",
      BUILDING_SHADOW_OPACITY * state.strength,
    );
}

/**
 * The real moment the shadows follow (shadows.ts, liveShadowTime), kept up
 * to date: checked every minute, it changes (re-rendering) every five.
 */
function useLiveShadowTime() {
  const [time, setTime] = useState(() => liveShadowTime());
  useEffect(() => {
    const timer = setInterval(() => {
      const next = liveShadowTime();
      setTime((last) => (last.valueOf() === next.valueOf() ? last : next));
    }, 60_000);
    return () => clearInterval(timer);
  }, []);
  return time;
}

/** Buildings this far outside the view (in view widths) still cast into it. */
const SHADOW_MARGIN = 0.5;

/**
 * Casts the shadows of the buildings in view into OVERLAY.shadowsSource.
 * Works from the building tiles already loaded, so it needs no data of its
 * own; skips the work when the view, hour and filter are as last time.
 */
class ShadowCaster {
  private key = "";
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private map: maplibregl.Map) {}

  update(
    state: { filters?: Partial<MapFilters>; shadowHour: ShadowTime },
    force = false,
  ) {
    clearTimeout(this.timer);
    // Debounced, so a burst of events (a move, then tiles loading) casts once.
    this.timer = setTimeout(() => this.cast(state, force), force ? 0 : 120);
  }

  stop() {
    clearTimeout(this.timer);
  }

  private cast(
    state: { filters?: Partial<MapFilters>; shadowHour: ShadowTime },
    force: boolean,
  ) {
    const map = this.map;
    const source = map.getSource<GeoJSONSource>(OVERLAY.shadowsSource);
    if (!source) return;
    const hour = state.shadowHour;
    const zoom = map.getZoom();
    if (
      hour === null ||
      state.filters?.shadows === false ||
      zoom < SHADOWS_MIN_ZOOM
    ) {
      if (this.key !== "none" || force) source.setData(NO_SHADOWS);
      this.key = "none";
      return;
    }
    const bounds = map.getBounds();
    const key = `${shadowTimeKey(hour)}|${bounds
      .toArray()
      .flat()
      .map((n) => n.toFixed(5))}`;
    if (key === this.key && !force) return;
    this.key = key;

    const west = bounds.getWest();
    const east = bounds.getEast();
    const south = bounds.getSouth();
    const north = bounds.getNorth();
    const dx = (east - west) * SHADOW_MARGIN;
    const dy = (north - south) * SHADOW_MARGIN;
    const buildings = map.querySourceFeatures("openmaptiles", {
      sourceLayer: BUILDINGS.sourceLayer,
    });
    const center = map.getCenter();
    const sun = sunAt(hour, [center.lng, center.lat]);
    source.setData(
      shadowsToGeoJSON(buildings, sun, center.lat, [
        west - dx,
        south - dy,
        east + dx,
        north + dy,
      ]),
    );
  }
}

/**
 * Tilts the map for 3D and lets the person tilt and turn it, or lays it
 * flat, facing north, for 2D, where it cannot be tilted or turned.
 */
function applyView(map: maplibregl.Map, solid: boolean, animate: boolean) {
  if (solid) {
    map.dragRotate.enable();
    map.touchPitch.enable();
    map.touchZoomRotate.enableRotation();
    map.keyboard.enableRotation();
  } else {
    map.dragRotate.disable();
    map.touchPitch.disable();
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
  }
  map.easeTo({
    pitch: solid ? PITCH_3D : 0,
    bearing: solid ? map.getBearing() : 0,
    duration: animate ? 700 : 0,
  });
}

/** Trees this far outside the view (in view widths) are built too. */
const CANOPY_MARGIN = 0.25;

/**
 * Builds the street trees in 3D (canopies.ts) into OVERLAY.canopiesSource,
 * from the tree tiles already loaded, as ShadowCaster does the shadows.
 * Only in 3D, from zoom 15, with the trees shown.
 */
class CanopyBuilder {
  private key = "";
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private map: maplibregl.Map) {}

  update(
    state: { filters?: Partial<MapFilters>; solid: boolean },
    force = false,
  ) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.build(state, force), force ? 0 : 120);
  }

  stop() {
    clearTimeout(this.timer);
  }

  private build(
    state: { filters?: Partial<MapFilters>; solid: boolean },
    force: boolean,
  ) {
    const map = this.map;
    const source = map.getSource<GeoJSONSource>(OVERLAY.canopiesSource);
    if (!source) return;
    if (
      !state.solid ||
      state.filters?.trees === false ||
      map.getZoom() < CANOPIES_MIN_ZOOM ||
      !map.getSource(TREES.source)
    ) {
      if (this.key !== "none" || force) source.setData(NO_SHADOWS);
      this.key = "none";
      return;
    }
    const bounds = map.getBounds();
    const demo = isDemoMode();
    const key = `${demo}|${bounds
      .toArray()
      .flat()
      .map((n) => n.toFixed(5))}`;
    if (key === this.key && !force) return;
    this.key = key;

    const trees: TreePoint[] = [];
    const add = (geometry: GeoJSON.Geometry, properties: unknown) => {
      if (geometry.type !== "Point") return;
      const [lng, lat] = geometry.coordinates;
      trees.push({
        position: [lng, lat],
        properties: properties as Record<string, unknown>,
      });
    };
    for (const feature of map.querySourceFeatures(TREES.source, {
      sourceLayer: "trees",
    })) {
      add(feature.geometry, feature.properties);
    }
    if (demo) {
      for (const feature of demoTreesGeoJSON().features) {
        add(feature.geometry, feature.properties);
      }
    }
    const dx = (bounds.getEast() - bounds.getWest()) * CANOPY_MARGIN;
    const dy = (bounds.getNorth() - bounds.getSouth()) * CANOPY_MARGIN;
    source.setData(
      canopiesToGeoJSON(trees, [
        bounds.getWest() - dx,
        bounds.getSouth() - dy,
        bounds.getEast() + dx,
        bounds.getNorth() + dy,
      ]),
    );
  }
}

/** The trees stand up from this zoom, as the flat crowns show. */
const CANOPIES_MIN_ZOOM = 15;

/**
 * The live map's style: the theme's colours, the street trees, and the
 * view and light the map is in.
 */
function liveStyle({
  solid,
  shadowHour,
}: {
  solid: boolean;
  shadowHour: ShadowTime;
}) {
  return buildMapStyle({
    colors: readMapColors(),
    lang: LANG,
    glyphs: glyphsUrl(window.location.origin),
    treeTiles: treeTilesUrl(window.location.origin),
    demoTrees: isDemoMode(),
    solid,
    light: sunLight(shadowHour),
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

/** What a tapped tree's popup shows. */
function treeCard(
  tree: MapTree,
  walk: ((name: string) => void) | null,
  onVerify?: (tree: MapTree) => void,
  onStories?: (tree: MapTree, name: string) => void,
) {
  const { title, latin, rare, facts, url } = describeTree(
    tree,
    t.map.tree,
    LANG,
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
  if (tree.id && onStories) {
    const button = add(
      "button",
      styles.treeStories,
      t.stories.open,
    ) as HTMLButtonElement;
    button.type = "button";
    button.addEventListener("click", () => onStories(tree, title));
  }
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

/** What a tapped drinking fountain or bench's popup shows. */
function amenityCard(
  amenity: MapAmenity,
  walk: ((name: string) => void) | null,
) {
  const { title, kind, facts, url } = describeAmenity(
    amenity,
    t.map.amenity,
    LANG,
  );
  const { card, add, link, walkButton } = cardBuilder();
  add("p", styles.treeTitle, title);
  if (kind) add("p", styles.treeFacts, kind);
  if (facts) add("p", styles.treeFacts, facts);
  walkButton(walk, title);
  if (url) link(t.map.amenity.page, url);
  return card;
}

/** MapLibre places controls by physical corner; ours are logical. */
function physicalCorner(side: "start" | "end") {
  const left = (side === "start") === (DIRECTION === "ltr");
  return left ? "bottom-left" : "bottom-right";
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
  const lightColors = readLightMapColors();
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

/**
 * The --map-* tokens of the light theme, read while the page is dark: the
 * page is switched to light for one style read, before anything paints.
 */
function readLightMapColors() {
  const root = document.documentElement;
  const theme = root.dataset.theme;
  root.dataset.theme = "light";
  try {
    return readMapColors(root);
  } finally {
    if (theme === undefined) delete root.dataset.theme;
    else root.dataset.theme = theme;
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
    "AttributionControl.ToggleAttribution": t.map.attribution,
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
