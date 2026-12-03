import type { LayerSpecification, StyleSpecification } from "maplibre-gl";
import {
  FALLBACK_MAP_COLORS,
  type MapColors,
} from "@client/features/map/colors";
import type { MapFilter } from "@client/features/map/defaults";
import { OVERLAY_SOURCES as OVERLAY_LIST } from "@client/features/map/overlayStyle";
import {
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
 * them without reloading the style.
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
    land: "#2e3a3a",
    park: "#2f5a45",
    water: "#24406b",
    building: "#354443",
    "building-shadow": "#1c2e22",
    street: "#4a5a5e",
    "street-casing": "#263030",
    label: "#f5f5f5",
    "label-park": "#a9d3a9",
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
  lines: LayerSpecification[];
  markers: LayerSpecification[];
  /** The trees to verify (OVERLAY.verify). */
  verify: LayerSpecification[];
  /** Our location dot and its halo, where a screen draws its own. */
  user: LayerSpecification[];
  /** Base-map layers a filter shows and hides, in drawing order. */
  toggleable: {
    filter: MapFilter;
    layer: LayerSpecification;
    /** The base layer it is drawn under, to keep the style's order. */
    beforeId: string | undefined;
  }[];
};

const FILTER_OF = new Map<string, MapFilter>(
  Object.entries(TOGGLEABLE_LAYERS).flatMap(([filter, ids]) =>
    ids.map((id): [string, MapFilter] => [id, filter as MapFilter]),
  ),
);

export function splitStyle(
  scheme: "light" | "dark",
  lang: Lang,
  /** The street trees' tile URL template; without it, no trees. */
  treeTiles?: string,
  /** Demo mode's made-up trees (shared/demo.ts), with the real ones. */
  demoTrees = false,
): { base: StyleSpecification; overlay: OverlayLayers } {
  const style = buildMapStyle({
    colors: MAP_COLORS[scheme],
    lang,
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
  const layers = style.layers.filter(
    (layer) =>
      !OVERLAY_SOURCES.includes(sourceOf(layer) ?? "") &&
      !FILTER_OF.has(layer.id),
  );
  const toggleable = style.layers.flatMap((layer, i) => {
    const filter = FILTER_OF.get(layer.id);
    if (!filter) return [];
    const next = style.layers
      .slice(i + 1)
      .find((after) => layers.includes(after));
    return [{ filter, layer, beforeId: next?.id }];
  });
  return {
    base: { ...style, sources, layers },
    overlay: {
      shadows: style.layers.flatMap((layer, i) => {
        if (sourceOf(layer) !== OVERLAY.shadowsSource) return [];
        const next = style.layers
          .slice(i + 1)
          .find((after) => layers.includes(after));
        return [{ layer, beforeId: next?.id }];
      }),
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
