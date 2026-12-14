import type { LayerSpecification, StyleSpecification } from "maplibre-gl";
import {
  FALLBACK_MAP_COLORS,
  type MapColors,
} from "@client/features/map/colors";
import type { MapFilter } from "@client/features/map/defaults";
import { OVERLAY_SOURCES as OVERLAY_LIST } from "@client/features/map/overlayStyle";
import {
  BUILDINGS,
  buildMapStyle,
  OVERLAY,
  TOGGLEABLE_LAYERS,
} from "@client/features/map/style";
import type { Lang } from "@client/lib/i18n/languages";

/*
 * The phone map uses the web map's own style, built by
 * client/features/map/style.ts: the same OpenFreeMap tiles, the same calm
 * look in our palette, labels in the app's language.
 *
 * The web style carries empty sources for the routes, markers and location
 * dot, which the web fills by hand. On the phone those are React
 * components (<GeoJSONSource> with <Layer>s), so splitStyle takes them out
 * of the base style and hands their layers back, paint and all, for the
 * components to draw.
 *
 * The building shadows' layer comes out with the base layer it goes under,
 * since MapView fills its source from the buildings in view (shadows.ts).
 *
 * The layers the map menu switches on and off (trees, parks, fountains, benches:
 * TOGGLEABLE_LAYERS, as the web's filter chips) come out too, with the base
 * layer each goes under, so MapView can draw them as <Layer>s and hide
 * them without reloading the style. So do the buildings, flat and
 * standing, which the 2D/3D button swaps (VIEW_LAYERS), and the trees in
 * 3D, whose source MapView fills (canopies.ts).
 */

/**
 * The --map-* colours. Light is the web's fallback (the light tokens); dark
 * is the `:root[data-theme="dark"]` block of client/styles/tokens.css.
 * Keep them in step with that file.
 */
export const MAP_COLORS: Record<"light" | "dark", MapColors> = {
  light: FALLBACK_MAP_COLORS,
  dark: {
    ...FALLBACK_MAP_COLORS,
    land: "#3f4f3f",
    "land-far": "#3b3b34",
    park: "#4e654d",
    "park-edge": "#9fc69f",
    sand: "#4f4c3d",
    water: "#24406b",
    building: "#677e66",
    "building-shadow": "#d3f1d2",
    street: "#91a890",
    "street-casing": "#263030",
    tree: "#bed9b7",
    "tree-shadow": "#98b097",
    label: "#f5f5f5",
    "label-park": "#d1e5d1",
    "label-halo": "#3f4f3f",
    location: "#f1f58d",
    poi: "#a9d3a9",
    badge: "#91a890",
    "badge-stamp": "#d1e5d1",
  },
};

const OVERLAY_SOURCES: readonly string[] = OVERLAY_LIST;

export type OverlayLayers = {
  /** The building shadows, and the base layer they go under (buildings). */
  shadows: { layer: LayerSpecification; beforeId: string | undefined }[];
  /** The street trees in 3D, which MapView builds (canopies.ts). */
  canopies: { layer: LayerSpecification; beforeId: string | undefined }[];
  lines: LayerSpecification[];
  markers: LayerSpecification[];
  /**
   * Layers filled with a pattern image (the land's speckles). Native
   * MapLibre does not draw a background pattern whose image comes after the
   * style (it keeps <Images>' blank placeholder), so MapView adds them as
   * <Layer>s that load their image themselves.
   */
  patterned: { layer: LayerSpecification; beforeId: string | undefined }[];
  /** The trees to verify (OVERLAY.verify). */
  verify: LayerSpecification[];
  /** Our location dot and its halo, where a screen draws its own. */
  user: LayerSpecification[];
  /**
   * Base-map layers a filter shows and hides, in drawing order, and the
   * buildings (no filter), which only the 2D/3D view switches.
   */
  toggleable: {
    filter: MapFilter | null;
    layer: LayerSpecification;
    /** The base layer it is drawn under, to keep the style's order. */
    beforeId: string | undefined;
  }[];
};

const FILTER_OF = new Map<string, MapFilter | null>([
  ...Object.entries(TOGGLEABLE_LAYERS).flatMap(([filter, ids]) =>
    ids.map((id): [string, MapFilter] => [id, filter as MapFilter]),
  ),
  [BUILDINGS.layer, null],
  [BUILDINGS.extrusion, null],
]);

export function splitStyle(
  scheme: "light" | "dark",
  lang: Lang,
  /** The street trees' tile URL template; without it, no trees. */
  treeTiles?: string,
  /** Demo mode's made-up trees (shared/demo.ts), with the real ones. */
  demoTrees = false,
  /** The labels' glyphs (glyphsUrl): native MapLibre needs a full URL. */
  glyphs?: string,
): { base: StyleSpecification; overlay: OverlayLayers } {
  const style = buildMapStyle({
    colors: MAP_COLORS[scheme],
    lang,
    glyphs,
    treeTiles,
    demoTrees,
  });
  const sourceOf = (layer: LayerSpecification) =>
    "source" in layer ? layer.source : undefined;

  const sources = Object.fromEntries(
    Object.entries(style.sources).filter(
      ([id]) => !OVERLAY_SOURCES.includes(id),
    ),
  );
  const isPatterned = (layer: LayerSpecification) =>
    layer.type === "background" &&
    layer.paint?.["background-pattern"] !== undefined;
  const layers = style.layers.filter(
    (layer) =>
      !OVERLAY_SOURCES.includes(sourceOf(layer) ?? "") &&
      !FILTER_OF.has(layer.id) &&
      !isPatterned(layer),
  );
  // The base layer that comes next, to draw a taken-out layer under.
  const beforeOf = (i: number) =>
    style.layers.slice(i + 1).find((after) => layers.includes(after))?.id;
  const toggleable = style.layers.flatMap((layer, i) => {
    const filter = FILTER_OF.get(layer.id);
    if (filter === undefined || sourceOf(layer) === OVERLAY.canopiesSource)
      return [];
    const next = style.layers
      .slice(i + 1)
      .find((after) => layers.includes(after));
    return [{ filter, layer, beforeId: next?.id }];
  });
  return {
    base: { ...style, sources, layers },
    overlay: {
      shadows: style.layers.flatMap((layer, i) =>
        sourceOf(layer) === OVERLAY.shadowsSource
          ? [{ layer, beforeId: beforeOf(i) }]
          : [],
      ),
      // Drawn after the toggleable layers, so under the next of them or
      // of the base layers: over the trees' shadows, under the fountains.
      canopies: style.layers.flatMap((layer, i) =>
        sourceOf(layer) === OVERLAY.canopiesSource
          ? [
              {
                layer,
                beforeId: style.layers
                  .slice(i + 1)
                  .find(
                    (after) =>
                      layers.includes(after) ||
                      toggleable.some((t) => t.layer === after),
                  )?.id,
              },
            ]
          : [],
      ),
      patterned: style.layers.flatMap((layer, i) =>
        isPatterned(layer) ? [{ layer, beforeId: beforeOf(i) }] : [],
      ),
      lines: style.layers.filter(
        (layer) => sourceOf(layer) === OVERLAY.linesSource,
      ),
      markers: style.layers.filter(
        (layer) => sourceOf(layer) === OVERLAY.markersSource,
      ),
      verify: style.layers.filter(
        (layer) => sourceOf(layer) === OVERLAY.verifySource,
      ),
      user: style.layers.filter(
        (layer) => sourceOf(layer) === OVERLAY.userSource,
      ),
      toggleable,
    },
  };
}
