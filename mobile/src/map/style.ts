import type { LayerSpecification, StyleSpecification } from "maplibre-gl";
import {
  FALLBACK_MAP_COLORS,
  type MapColors,
} from "@client/features/map/colors";
import { OVERLAY_SOURCES as OVERLAY_LIST } from "@client/features/map/overlayStyle";
import {
  buildMapStyle,
  OVERLAY,
  PARK_MARKER,
  TREES,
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
 * The trees and the park badges come out too (OWN_LAYERS), each with the
 * base layer it goes under, so MapView draws them as <Layer>s after the
 * <Images> they use. MapView moves the trees' shadows
 * with the sun (useTreeShadow).
 */

/**
 * The --map-* colours: the web's light tokens (client/styles/tokens.css),
 * the app's only look.
 */
export const MAP_COLORS: MapColors = FALLBACK_MAP_COLORS;

const OVERLAY_SOURCES: readonly string[] = OVERLAY_LIST;

/** The base layers MapView draws itself. */
const OWN_LAYERS: readonly string[] = [
  TREES.density,
  TREES.shadow,
  TREES.canopy,
  TREES.demoShadow,
  TREES.demoCanopy,
  TREES.rare,
  PARK_MARKER,
  TREES.demoMark,
];

export type OverlayLayers = {
  lines: LayerSpecification[];
  markers: LayerSpecification[];
  /** The trees to verify (OVERLAY.verify). */
  verify: LayerSpecification[];
  /** Our location dot and its halo, where a screen draws its own. */
  user: LayerSpecification[];
  /** The trees and the park badges (OWN_LAYERS), in drawing order. */
  own: {
    layer: LayerSpecification;
    /** The base layer it is drawn under, to keep the style's order. */
    beforeId: string | undefined;
  }[];
};

export function splitStyle(
  lang: Lang,
  /** The street trees' tile URL template; without it, no trees. */
  treeTiles?: string,
  /** Demo mode's made-up trees (shared/demo.ts), with the real ones. */
  demoTrees = false,
  /** The labels' glyphs (glyphsUrl): native MapLibre needs a full URL. */
  glyphs?: string,
): { base: StyleSpecification; overlay: OverlayLayers } {
  const style = buildMapStyle({
    colors: MAP_COLORS,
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
  const layers = style.layers.filter(
    (layer) =>
      !OVERLAY_SOURCES.includes(sourceOf(layer) ?? "") &&
      !OWN_LAYERS.includes(layer.id),
  );
  const own = style.layers.flatMap((layer, i) => {
    if (!OWN_LAYERS.includes(layer.id)) return [];
    const next = style.layers
      .slice(i + 1)
      .find((after) => layers.includes(after));
    return [{ layer, beforeId: next?.id }];
  });
  return {
    base: { ...style, sources, layers },
    overlay: {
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
      own,
    },
  };
}
