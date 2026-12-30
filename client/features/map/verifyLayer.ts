import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, MapLayerMouseEvent } from "maplibre-gl";
import type { MapColors } from "./colors";
import { markerColors } from "./colors";
import { crownWidthPx, MIN_CROWN_M } from "./crown";
import { PLACE_GLIDE } from "./glide";
import {
  badgeIcon,
  nextIcon,
  NEXT_PX,
  RING_SCALE,
  ringIcon,
  SELECTED_PX,
} from "./markerIcons";
import { OVERLAY } from "./overlayStyle";
import { CROWN_LAYERS } from "./style";
import {
  crownFilter,
  findTree,
  PULSE_EVERY_MS,
  RING_TURN_MS,
  SELECT_GROW_MS,
  tapVerify,
  verifyToGeoJSON,
  verifyItemsAt,
  type VerifyItem,
  type VerifyTree,
} from "./treesToVerify";
import styles from "./MapView.module.css";

/** The trees waiting to be verified, as a screen hands them to MapView. */
export type VerifyLayer = {
  trees: readonly VerifyTree[];
  /**
   * Merge trees that crowd together into pills, as on the home screen
   * (frame 4). Off on a walk, where the trees sit on the route (frame 1).
   */
  cluster?: boolean;
  /** The tree the person has reached or is checking, large and yellow. */
  next?: string | null;
  /**
   * A tree was tapped: called once it has grown into its yellow disc, to
   * open its card. Without it, trees cannot be tapped.
   */
  onSelect?: (tree: VerifyTree) => void;
  /**
   * The tree whose card is open, if the screen says. A tapped tree stays
   * large and yellow while its card is open, and goes back among the
   * others once the card has closed.
   */
  open?: string | null;
  /**
   * Where the tapped tree's card shows it: how near, and how much of the
   * bottom the card covers. The map glides there before the card opens, so
   * a card on a screen of its own finds the tree in place.
   */
  focus?: { zoom?: number; bottom: number };
};

type State = {
  verify: VerifyLayer | undefined;
  colors: MapColors;
  padding: Padding;
  /** Not while a tap on the map is only to close the box over it. */
  tappable: boolean;
};

type Padding = { top: number; bottom: number; left: number; right: number };

/**
 * The trees to verify on a MapLibre map: clustered for the zoom, redrawn
 * as the zoom changes, with taps on pills and trees. `read` gives the
 * latest props, as MapView keeps them.
 */
export function attachVerifyLayer(map: maplibregl.Map, read: () => State) {
  let items: VerifyItem[] = [];
  let zoomKey = NaN;
  let selected: {
    tree: VerifyTree;
    marker: maplibregl.Marker;
    /** Its card has been asked for (onSelect). */
    opened: boolean;
  } | null = null;
  /** The turning dashes and the glow, around the yellow tree's own disc. */
  let pulse: { tree: VerifyTree; marker: maplibregl.Marker } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const unselect = () => {
    clearTimeout(timer);
    selected?.marker.remove();
    selected = null;
  };

  /** The markers' discs, never smaller than their trees' crowns (crown.ts). */
  const sizeMarkers = () => {
    const size = (tree: VerifyTree, least: number) =>
      `${Math.max(least, crownWidthPx(tree.crownM ?? MIN_CROWN_M, map.getZoom()))}px`;
    selected?.marker
      .getElement()
      .style.setProperty("--size", size(selected.tree, SELECTED_PX));
    pulse?.marker
      .getElement()
      .style.setProperty("--size", size(pulse.tree, NEXT_PX));
  };

  /** They follow the yellow tree, and go when none is. */
  const placePulse = (id: string | null) => {
    const tree = id === null ? null : findTree(items, id);
    if (tree?.id === pulse?.tree.id) return;
    pulse?.marker.remove();
    pulse = null;
    if (!tree) return;
    const element = document.createElement("div");
    element.className = styles.pulse;
    element.style.setProperty("--every", `${PULSE_EVERY_MS}ms`);
    element.style.setProperty("--turn", `${RING_TURN_MS}ms`);
    element.style.setProperty("--ring", String(RING_SCALE));
    // Our own SVG string, as below.
    element.innerHTML = `<span>${ringIcon(markerColors(read().colors)).svg}</span>`;
    const marker = new maplibregl.Marker({ element })
      .setLngLat(tree.position)
      .addTo(map);
    // Right over the map, under the distance beside the location dot.
    map.getCanvas().after(element);
    pulse = { tree, marker };
    sizeMarkers();
  };

  /** Redraws; `force` even when the zoom has not moved a step. */
  const update = (force = false) => {
    const { verify, colors } = read();
    const zoom = map.getZoom();
    // Pills change only in quarter-zoom steps, not on every frame.
    const key = Math.floor(zoom * 4) / 4;
    if (!force && key === zoomKey) return;
    zoomKey = key;
    if (
      selected &&
      (!verify?.trees.some((t) => t.id === selected?.tree.id) ||
        // Its card was open and has closed.
        (selected.opened &&
          verify.open !== undefined &&
          verify.open !== selected.tree.id))
    )
      unselect();
    items = verify ? verifyItemsAt(verify, key, selected?.tree.id) : [];
    // A tree shown as its own badge loses its crown (crownFilter).
    const filter = crownFilter(items);
    for (const layer of CROWN_LAYERS)
      if (map.getLayer(layer)) map.setFilter(layer, filter);
    map.getSource<GeoJSONSource>(OVERLAY.verifySource)?.setData(
      verifyToGeoJSON(items, markerColors(colors), {
        onRoute: !verify?.cluster,
        next: verify?.next ?? null,
        selected: selected?.tree.id ?? null,
      }),
    );
    // Not around a tapped one, which is growing by itself.
    const next = verify?.next ?? null;
    placePulse(next === selected?.tree.id ? null : next);
  };

  const select = (tree: VerifyTree) => {
    unselect();
    const colors = markerColors(read().colors);
    const element = document.createElement("div");
    element.className = styles.selectedTree;
    // Our own SVG strings (markerIcons.ts), not anything from the data.
    element.innerHTML =
      `<span class="${styles.selectedFrom}">${badgeIcon(colors).svg}</span>` +
      `<span class="${styles.selectedTo}">${nextIcon(colors).svg}</span>`;
    element.style.setProperty("--grow-ms", `${SELECT_GROW_MS}ms`);
    const marker = new maplibregl.Marker({ element })
      .setLngLat(tree.position)
      .addTo(map);
    const chosen = { tree, marker, opened: false };
    selected = chosen;
    sizeMarkers();
    update(true);
    const { verify, padding } = read();
    const focus = verify?.focus;
    map.easeTo({
      ...PLACE_GLIDE,
      center: tree.position,
      zoom: focus?.zoom ?? Math.max(map.getZoom(), 16),
      padding: focus
        ? { top: 0, left: 0, right: 0, bottom: focus.bottom }
        : padding,
    });
    // Reduced motion: it is there already.
    const wait = map.isMoving() ? PLACE_GLIDE.duration + 40 : SELECT_GROW_MS;
    timer = setTimeout(() => {
      chosen.opened = true;
      read().verify?.onSelect?.(tree);
    }, wait);
  };

  const onClick = (event: MapLayerMouseEvent) => {
    if (!read().tappable) return;
    const id = event.features?.[0]?.properties?.id;
    if (typeof id !== "string") return;
    const tap = tapVerify(items, id);
    if (tap?.type === "zoom") {
      map.fitBounds(tap.bounds, {
        padding: addMargin(read().padding, 64),
        absolutePadding: true,
        ...PLACE_GLIDE,
        maxZoom: tap.maxZoom,
      });
    } else if (tap?.type === "select" && read().verify?.onSelect) {
      select(tap.tree);
    }
  };
  const pointer = () => {
    map.getCanvas().style.cursor = "pointer";
  };
  const plain = () => {
    map.getCanvas().style.cursor = "";
  };
  // Every frame of a zoom, not just its end: otherwise the badges keep
  // their size while the map shrinks under them, then snap into pills.
  // update() only redraws when the zoom crosses a quarter step.
  const onZoom = () => {
    sizeMarkers();
    update();
  };
  map.on("click", OVERLAY.verify, onClick);
  map.on("mouseenter", OVERLAY.verify, pointer);
  map.on("mouseleave", OVERLAY.verify, plain);
  map.on("zoom", onZoom);

  return {
    update: () => update(true),
    /** Puts a selected tree back among the others. */
    unselect: () => {
      if (!selected) return;
      unselect();
      update(true);
    },
    detach() {
      unselect();
      placePulse(null);
      map.off("click", OVERLAY.verify, onClick);
      map.off("mouseenter", OVERLAY.verify, pointer);
      map.off("mouseleave", OVERLAY.verify, plain);
      map.off("zoom", onZoom);
    },
  };
}

function addMargin(padding: Padding, margin: number): Padding {
  return {
    top: padding.top + margin,
    bottom: padding.bottom + margin,
    left: padding.left + margin,
    right: padding.right + margin,
  };
}

/**
 * The distance left, in a dark pill beside the location dot ("עוד 820 מ׳",
 * frame 1). Returns a function that moves it, or hides it given null.
 */
export function attachUserLabel(map: maplibregl.Map) {
  const element = document.createElement("div");
  element.className = styles.userLabel;
  const marker = new maplibregl.Marker({
    element,
    anchor: "left",
    // From the dot's middle to just past its ring.
    offset: [15, 0],
  });
  let shown = false;
  return (position: [number, number] | null, text: string | null) => {
    if (!position || !text) {
      if (shown) marker.remove();
      shown = false;
      return;
    }
    element.textContent = text;
    marker.setLngLat(position);
    if (!shown) marker.addTo(map);
    shown = true;
  };
}
