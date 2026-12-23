import type {
  ExpressionSpecification,
  LayerSpecification,
  LightSpecification,
  StyleSpecification,
} from "maplibre-gl";
import { demoTreesGeoJSON } from "@shared/demo";
import { RARITIES } from "@shared/rarity";
import type { Lang } from "../../lib/i18n/languages";
import { markerColors, type MapColors } from "./colors";
import { iconNames, type AmenityGlyph } from "./markerIcons";
import {
  lineLayers,
  markerLayers,
  OVERLAY,
  OVERLAY_SOURCES,
} from "./overlayStyle";

/**
 * The GreenPath map style, as the final designs in Figma draw it ("מפה ·
 * גרסאות סופיות · בהירה" on the שפה גרפית page): green city blocks, white
 * streets with no casing, pale buildings, and the street trees as dark
 * crowns with their shade beside them.
 *
 * Built in code rather than kept as a JSON file so every colour comes from
 * the --map-* tokens (see colors.ts) and every label is in the app's
 * language. The tiles are OpenStreetMap data in the OpenMapTiles schema,
 * served free by OpenFreeMap (https://openfreemap.org), with no key.
 *
 * This file has no browser code, so it can be tested on its own.
 */

/** Zoomed out to here, the land is all land-far; in to LAND_NEAR_ZOOM, all the towns' green. */
const LAND_FAR_ZOOM = 8;
const LAND_NEAR_ZOOM = 11;

export const TILES_URL = "https://tiles.openfreemap.org/planet";

/** The labels' glyphs, served with the app (LABEL_FONTS). */
export function glyphsUrl(origin: string) {
  return `${origin.replace(/\/$/, "")}/glyphs/{fontstack}/{range}.pbf`;
}

/**
 * The labels' fonts: one fontstack per weight, in client/public/glyphs and
 * made by scripts/map-glyphs.py. The names say nothing of the font, so
 * changing it only means making those files again. Today they are IBM Plex
 * Sans, with Plex Sans Hebrew and Plex Sans Arabic, a stand-in until
 * HaGilda's TheBasics is licensed (docs/00-product.markdown, The map).
 */
export const LABEL_FONTS = {
  regular: ["labels-regular"],
  bold: ["labels-bold"],
};
const FONT_REGULAR = LABEL_FONTS.regular;
const FONT_BOLD = LABEL_FONTS.bold;

export const ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> ' +
  '<a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">© OpenMapTiles</a> ' +
  'Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>';

/** The street trees: vector tiles from our own server (server/routes/tiles.ts). */
export const TREES = {
  source: "trees",
  density: "trees-density",
  shadow: "trees-shadow",
  canopy: "trees-canopy",
  /** A sparkle on the rare trees (shared/rarity.ts), in 2D and 3D alike. */
  rare: "trees-rare",
  /** Demo mode's made-up trees (shared/demo.ts), drawn as the real ones. */
  demoSource: "demo-trees",
  demoCanopy: "demo-trees-canopy",
} as const;

/**
 * Drinking fountains and benches, from OpenStreetMap: the tree tiles'
 * `amenities` layer (scripts/country/amenities.ts), since the base map's
 * tiles have no benches and nothing about either.
 */
export const AMENITIES = {
  fountain: "poi-fountain",
  bench: "poi-bench",
} as const;

export const TREES_ATTRIBUTION =
  '<a href="https://app.digital-forest.org.il" target="_blank" rel="noreferrer">יער עירוני דיגיטלי</a>';

/** The tree tiles' URL template on the server at `origin`. */
export function treeTilesUrl(origin: string) {
  return `${origin.replace(/\/$/, "")}/api/tiles/trees/{z}/{x}/{y}`;
}

/** A tree's page in the national database, by its id (מזעץ). */
export function treePageUrl(id: string) {
  // A Plus Code's "+" is fine in a path; keep the link as the site writes it.
  const path = encodeURIComponent(id).replace(/%2B/g, "+");
  return `https://app.digital-forest.org.il/trees/${path}`;
}

/** The base map's buildings, whose footprints and heights cast the shadows. */
export const BUILDINGS = {
  layer: "building",
  /** The same buildings standing at their height, in 3D. */
  extrusion: "building-3d",
  sourceLayer: "building",
} as const;

export { OVERLAY } from "./overlayStyle";

/**
 * The map in 2D draws the buildings and trees flat, as the Figma does; in
 * 3D it draws them standing instead. These layers show only in one or the
 * other (MapView switches them, as it does the filters').
 */
export const VIEW_LAYERS = {
  flat: [BUILDINGS.layer, TREES.canopy, TREES.demoCanopy],
  solid: [BUILDINGS.extrusion, OVERLAY.canopies],
} as const satisfies Record<"flat" | "solid", readonly string[]>;

/** Whether `layer` is drawn in this view: 3D (`solid`) or not. */
export function inView(layer: string, solid: boolean) {
  const flat: readonly string[] = VIEW_LAYERS.flat;
  const standing: readonly string[] = VIEW_LAYERS.solid;
  if (flat.includes(layer)) return !solid;
  if (standing.includes(layer)) return solid;
  return true;
}

/** How far the 3D view tilts the map, and the most a person can tilt it. */
export const PITCH_3D = 55;
export const MAX_PITCH = 60;

/**
 * The base-map layers the filter chips switch on and off. The "shade"
 * filter hides the trees' shadows (TREES.shadow) and a route's shaded-street
 * lines; "shadows" hides only the buildings' shadows (OVERLAY.shadows).
 */
export const TOGGLEABLE_LAYERS = {
  parks: ["landcover-green", "landuse-green", "park-label"],
  fountains: [AMENITIES.fountain],
  benches: [AMENITIES.bench],
  trees: [
    TREES.density,
    TREES.shadow,
    TREES.canopy,
    TREES.demoCanopy,
    TREES.rare,
    OVERLAY.canopies,
  ],
} as const;

/** The layers a tap on a tree can land on, real or demo. */
export const TREE_TAP_LAYERS: readonly string[] = [
  TREES.canopy,
  TREES.demoCanopy,
  TREES.rare,
];

/**
 * The label text in the current language, falling back to the local name.
 * English also tries the Latin transliteration before the local name.
 */
export function nameExpression(lang: Lang): ExpressionSpecification {
  if (lang === "en") {
    return [
      "coalesce",
      ["get", "name:en"],
      ["get", "name:latin"],
      ["get", "name"],
    ];
  }
  return ["coalesce", ["get", `name:${lang}`], ["get", "name"]];
}

/** Line width that grows with zoom: `stops` are [zoom, width] pairs. */
function widthByZoom(...stops: [number, number][]): ExpressionSpecification {
  return [
    "interpolate",
    ["exponential", 1.5],
    ["zoom"],
    ...stops.flat(),
  ] as ExpressionSpecification;
}

const notTunnel: ExpressionSpecification = ["!=", ["get", "brunnel"], "tunnel"];

function roadClass(...classes: string[]): ExpressionSpecification {
  return [
    "all",
    [
      "match",
      ["geometry-type"],
      ["LineString", "MultiLineString"],
      true,
      false,
    ],
    notTunnel,
    ["match", ["get", "class"], classes, true, false],
  ];
}

/**
 * The zoom the Figma frames are drawn at: frame 1 ("ניווט · מלא") shows
 * Givatayim at about this zoom, and frame 5 ("קרוב") 1.26 zooms closer.
 * The streets are drawn wider than life, as the frames have them.
 */
const DESIGN_ZOOM = 15;

/**
 * A width that is `width` px at DESIGN_ZOOM and keeps to scale as the map
 * zooms in, as the Figma frames do (frame 5 has every width 2.4 times frame
 * 1's). Zoomed out it thins more slowly, down to `least` px at zoom 11.
 */
function toScale(width: number, least = 0.5): ExpressionSpecification {
  return [
    "interpolate",
    ["exponential", 2],
    ["zoom"],
    11,
    least,
    13,
    Math.max(least, width / 2.5),
    DESIGN_ZOOM,
    width,
    20,
    width * 2 ** (20 - DESIGN_ZOOM),
  ];
}

/**
 * The streets, by the Figma's four widths (at DESIGN_ZOOM): main roads,
 * residential streets, service lanes and footpaths. All the same white,
 * with no casing.
 */
const ROADS: { id: string; classes: string[]; width: number }[] = [
  { id: "path", classes: ["path", "pedestrian"], width: 1.6 },
  { id: "service", classes: ["service", "track"], width: 2.2 },
  { id: "minor", classes: ["minor", "tertiary"], width: 4.6 },
  {
    id: "main",
    classes: ["secondary", "primary", "trunk", "motorway"],
    width: 7.5,
  },
];

export type BuildStyleOptions = {
  colors: MapColors;
  lang: Lang;
  /**
   * The labels' glyphs' URL template (glyphsUrl). Left out, the page's own
   * /glyphs, which only a browser can follow.
   */
  glyphs?: string;
  /**
   * The tree tiles' URL template (treeTilesUrl). Without it the map has
   * no trees, as in tests and printed maps.
   */
  treeTiles?: string;
  /**
   * Where the trees' shadows fall, in metres [east, north] from the crowns
   * (shadows.ts, treeShadowAt); null for none. Left out, the Figma's.
   */
  treeShadow?: [number, number] | null;
  /**
   * Whether to draw the trees' shadows (TREES.shadow) and the drinking
   * fountains and benches (AMENITIES). Both are on unless turned off: the
   * web turns them off, the phone apps still draw them.
   */
  treeShadows?: boolean;
  amenities?: boolean;
  /**
   * Demo mode: add the made-up trees of shared/demo.ts, from the device
   * itself, never from the tiles. Only with treeTiles.
   */
  demoTrees?: boolean;
  /** The 3D view: buildings and trees standing (VIEW_LAYERS). */
  solid?: boolean;
  /** What lights the 3D buildings and trees (shadows.ts, sunLight). */
  light?: LightSpecification;
};

export function buildMapStyle({
  colors,
  lang,
  glyphs = "/glyphs/{fontstack}/{range}.pbf",
  treeTiles,
  treeShadow = FIGMA_TREE_SHADOW,
  treeShadows = true,
  amenities = true,
  demoTrees = false,
  solid = false,
  light,
}: BuildStyleOptions): StyleSpecification {
  const name = nameExpression(lang);
  const halo = colors["label-halo"];

  const roads: LayerSpecification[] = ROADS.map((road) => ({
    id: `road-${road.id}`,
    type: "line",
    source: "openmaptiles",
    "source-layer": "transportation",
    filter: roadClass(...road.classes),
    minzoom: road.id === "path" || road.id === "service" ? 14 : 0,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": colors.street,
      "line-width": toScale(road.width, road.id === "main" ? 1 : 0.5),
      ...(road.id === "path" ? { "line-dasharray": [2, 1.2] } : {}),
    },
  }));

  const style: StyleSpecification = {
    version: 8,
    name: "GreenPath",
    glyphs,
    ...(light ? { light } : {}),
    sources: {
      openmaptiles: {
        type: "vector",
        url: TILES_URL,
        attribution: ATTRIBUTION,
      },
      ...(treeTiles
        ? {
            [TREES.source]: {
              type: "vector" as const,
              tiles: [treeTiles],
              minzoom: 13,
              maxzoom: 15,
              attribution: TREES_ATTRIBUTION,
            },
            [TREES.demoSource]: demoTrees
              ? { type: "geojson" as const, data: demoTreesGeoJSON() }
              : emptySource(),
          }
        : {}),
      ...Object.fromEntries(OVERLAY_SOURCES.map((id) => [id, emptySource()])),
    },
    layers: [
      {
        id: "background",
        type: "background",
        // Green is the towns' blocks. Zoomed out past them the land is a
        // plain paper, so the Sinai and the Sahara, which the tiles do not
        // map as sand that far out, do not read as lawn.
        paint: {
          "background-color": [
            "interpolate",
            ["linear"],
            ["zoom"],
            LAND_FAR_ZOOM,
            colors["land-far"],
            LAND_NEAR_ZOOM,
            colors.land,
          ],
        },
      },

      // The desert: sand, bare rock and scrub in a pale sand, so the Negev
      // around Beersheba does not read as one green lawn. Only where the
      // map has them: unmapped desert stays the land's green.
      {
        id: "landcover-sand",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landcover",
        filter: [
          "any",
          ["match", ["get", "class"], ["sand", "rock"], true, false],
          ["==", ["get", "subclass"], "scrub"],
        ],
        paint: { "fill-color": colors.sand, "fill-opacity": 0.8 },
      },

      // Green: parks, grass and woods, a step darker than the green
      // blocks around them. Not scrub, which is the desert's (above).
      {
        id: "landcover-green",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landcover",
        filter: [
          "all",
          ["match", ["get", "class"], ["grass", "wood"], true, false],
          ["!=", ["get", "subclass"], "scrub"],
        ],
        paint: { "fill-color": colors.park, "fill-opacity": 0.7 },
      },
      {
        id: "landuse-green",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landuse",
        filter: [
          "match",
          ["get", "class"],
          ["cemetery", "pitch", "playground", "garden"],
          true,
          false,
        ],
        paint: { "fill-color": colors.park, "fill-opacity": 0.6 },
      },
      // Not the tiles' park layer: it holds national parks, nature
      // reserves and monuments, most of them desert or bare hills. Filled,
      // the Judean Desert east of Jerusalem read as one lawn. A town's
      // parks are landcover (grass, above), and a reserve's real woods and
      // grass are too, so what is green on the map is what grows.

      // Water.
      {
        id: "water",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "water",
        filter: notTunnel,
        paint: { "fill-color": colors.water },
      },
      {
        id: "waterway",
        type: "line",
        source: "openmaptiles",
        "source-layer": "waterway",
        filter: notTunnel,
        paint: {
          "line-color": colors.water,
          "line-width": widthByZoom([10, 1], [18, 6]),
        },
      },

      // Streets: white on the green blocks, no casing.
      ...roads,

      // Building shadows (filled in by MapView from shadows.ts), over the
      // streets they fall on. An extrusion, though flat, because its
      // opacity is the whole layer's: where shadows overlap they do not
      // darken twice, as a fill's would. At a height of exactly 0 MapLibre
      // GL JS drew a blank map (December 2026), so 10 cm.
      {
        id: OVERLAY.shadows,
        type: "fill-extrusion",
        source: OVERLAY.shadowsSource,
        minzoom: 15,
        paint: {
          "fill-extrusion-color": colors["building-shadow"],
          "fill-extrusion-height": 0.1,
          "fill-extrusion-base": 0,
          "fill-extrusion-vertical-gradient": false,
          "fill-extrusion-opacity": BUILDING_SHADOW_OPACITY,
        },
      },

      // Buildings: a paler green than the blocks, from zoom 14, over
      // their own shadows.
      {
        id: BUILDINGS.layer,
        type: "fill",
        source: "openmaptiles",
        "source-layer": BUILDINGS.sourceLayer,
        minzoom: 14,
        paint: {
          "fill-color": colors.building,
          "fill-opacity": ["interpolate", ["linear"], ["zoom"], 14, 0, 15, 1],
        },
      },

      // Street trees, over the streets their crowns shade.
      ...(treeTiles
        ? withDemoTrees(
            treeLayers(colors, treeShadow).filter(
              (layer) => treeShadows || layer.id !== TREES.shadow,
            ),
          )
        : []),

      // In 3D: the buildings at their height, then the trees (canopies.ts,
      // filled in by MapView), over the shadows on the ground.
      ...solidLayers(colors),

      // Our data, drawn above the streets and under the labels.
      ...lineLayers(colors),

      // Points of interest: few, and only the ones a walker needs.
      ...(treeTiles && amenities ? amenityLayers(colors) : []),

      // Labels.
      {
        id: "water-label",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "water_name",
        layout: {
          "text-field": name,
          "text-font": FONT_REGULAR,
          "text-size": 13,
        },
        paint: {
          "text-color": colors["label-park"],
          "text-halo-color": colors.water,
          "text-halo-width": 1,
        },
      },
      {
        id: "park-label",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "park",
        minzoom: 13,
        filter: [
          "match",
          ["geometry-type"],
          ["Point", "MultiPoint"],
          true,
          false,
        ],
        layout: {
          "text-field": name,
          "text-font": FONT_REGULAR,
          "text-size": 12,
          "text-max-width": 8,
        },
        paint: {
          "text-color": colors["label-park"],
          "text-halo-color": halo,
          "text-halo-width": 1.2,
        },
      },
      {
        id: "street-label",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "transportation_name",
        minzoom: 14,
        filter: [
          "match",
          ["get", "class"],
          ["primary", "secondary", "tertiary", "trunk", "minor", "pedestrian"],
          true,
          false,
        ],
        layout: {
          "symbol-placement": "line",
          "text-field": name,
          "text-font": FONT_REGULAR,
          "text-size": widthByZoom([14, 10], [18, 14]),
          "text-max-angle": 30,
        },
        paint: {
          "text-color": colors.label,
          "text-opacity": 0.9,
          "text-halo-color": halo,
          "text-halo-width": 1.5,
        },
      },
      {
        id: "place-label",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "place",
        filter: [
          "match",
          ["get", "class"],
          ["city", "town", "village", "suburb", "neighbourhood", "quarter"],
          true,
          false,
        ],
        layout: {
          "text-field": name,
          "text-font": [
            "match",
            ["get", "class"],
            ["city", "town"],
            ["literal", FONT_BOLD],
            ["literal", FONT_REGULAR],
          ],
          "text-size": ["match", ["get", "class"], "city", 17, "town", 15, 13],
          "text-max-width": 8,
        },
        paint: {
          "text-color": colors.label,
          "text-halo-color": halo,
          "text-halo-width": 1.5,
        },
      },

      // Markers and the location dot sit on top of everything.
      ...markerLayers(colors, { regular: FONT_REGULAR, bold: FONT_BOLD }),
    ],
  };
  // One view's layers start hidden; MapView switches them after.
  for (const layer of style.layers) {
    if (!inView(layer.id, solid)) {
      layer.layout = { ...layer.layout, visibility: "none" };
    }
  }
  return style;
}

/**
 * The 3D view's layers. The buildings, in the 2D view's colour, rise to
 * their OpenMapTiles `render_height` (OSM's height, or its levels, or a
 * default) from zoom 14 to 15, as the flat ones fade in; the style's light
 * shades their walls. The trees are a crown on a trunk each (canopies.ts),
 * in the flat crowns' colour; the trunks in the markers' brown.
 */
function solidLayers(colors: MapColors): LayerSpecification[] {
  const grow = (value: ExpressionSpecification): ExpressionSpecification => [
    "interpolate",
    ["linear"],
    ["zoom"],
    14,
    0,
    15,
    value,
  ];
  return [
    {
      id: BUILDINGS.extrusion,
      type: "fill-extrusion",
      source: "openmaptiles",
      "source-layer": BUILDINGS.sourceLayer,
      minzoom: 14,
      filter: ["!=", ["get", "hide_3d"], true],
      paint: {
        "fill-extrusion-color": colors.building,
        "fill-extrusion-height": grow([
          "coalesce",
          ["get", "render_height"],
          9,
        ]),
        "fill-extrusion-base": grow([
          "coalesce",
          ["get", "render_min_height"],
          0,
        ]),
        "fill-extrusion-opacity": 0.92,
      },
    },
    {
      id: OVERLAY.canopies,
      type: "fill-extrusion",
      source: OVERLAY.canopiesSource,
      minzoom: 15,
      paint: {
        // The crowns in the flat crowns' colour, the trunks brown.
        "fill-extrusion-color": [
          "match",
          ["get", "kind"],
          "trunk",
          colors.marker,
          colors.tree,
        ],
        "fill-extrusion-height": ["get", "height"],
        "fill-extrusion-base": ["get", "base"],
        "fill-extrusion-vertical-gradient": false,
      },
    },
  ];
}

/**
 * The building shadows' opacity in full sun, for the whole layer; MapView
 * scales it by the weather (shadows.ts, shadowStrength).
 */
export const BUILDING_SHADOW_OPACITY = 0.6;

/**
 * The Figma's tree shadow: 3 px right and 4 px down of the crown at
 * DESIGN_ZOOM, in metres [east, north]. Printed maps and tests draw this;
 * the live maps draw the sun's (treeShadowPaint).
 */
const FIGMA_TREE_SHADOW: [number, number] = [
  3 * metresPerPixel(DESIGN_ZOOM),
  -4 * metresPerPixel(DESIGN_ZOOM),
];

/** Metres a pixel at Israel's latitude: 4.05 at zoom 15, halving after. */
function metresPerPixel(zoom: number) {
  return 4.05 / 2 ** (zoom - 15);
}

/**
 * The last stop of the trees' zoom curves: past the map's deepest zoom
 * (MapLibre's 22), so no tile is ever at or beyond it.
 */
const TREE_TOP_ZOOM = 24;

/**
 * The paint that puts the trees' shadows `shadow` metres [east, north]
 * from their crowns (shadows.ts, treeShadowAt), or hides them for null;
 * `strength` (shadows.ts, shadowStrength) fades them under clouds.
 * MapView sets it on TREES.shadow when the hour changes.
 */
export function treeShadowPaint(shadow: [number, number] | null, strength = 1) {
  const [east, north] = shadow ?? [0, 0];
  const at = (zoom: number): ExpressionSpecification => [
    "literal",
    [east / metresPerPixel(zoom), -north / metresPerPixel(zoom)],
  ];
  return {
    "icon-translate": [
      "interpolate",
      ["exponential", 2],
      ["zoom"],
      15,
      at(15),
      TREE_TOP_ZOOM,
      at(TREE_TOP_ZOOM),
    ] as ExpressionSpecification,
    "icon-opacity": shadow ? strength : 0,
  };
}

/**
 * The crowns' icons, in client/public/map/ (drawn by scripts/map-icons.py):
 * signed distance fields at a pixel ratio of 2, coloured by the style. Four
 * shapes, so neighbouring trees differ. Plain crowns, as Ready for dev
 * draws them: no pale marks on top.
 */
export const TREE_ICON_KEYS = ["a", "b", "c", "d"] as const;
export const TREE_ICONS = TREE_ICON_KEYS.map((key) => `tree-crown-${key}`);
export const TREE_ICON_PIXEL_RATIO = 2;

/** Where a tree icon is served, on the web server at `origin`. */
export function treeIconUrl(origin: string, name: string) {
  return `${origin.replace(/\/$/, "")}/map/${name}@2x.png`;
}

/** A crown's radius in its icon at icon-size 1, in px. */
const ICON_CROWN_PX = 24;

/**
 * The trees, as the Figma draws them: a soft wash where they are dense from
 * zoom 13, then from zoom 15 each tree's crown to scale, an irregular
 * polygon, with its shadow beside it (where the sun puts it:
 * treeShadowPaint). The shadow
 * is one solid colour, not see-through, so where two overlap they do not
 * darken twice.
 */
function treeLayers(
  colors: MapColors,
  treeShadow: [number, number] | null,
): LayerSpecification[] {
  // The crown's radius in metres, from its area; 2.5 m if it is not known.
  // Drawn at least 3 px at zoom 15 (to scale after), as the Figma's
  // crowns are: bigger than most trees' measured crowns.
  const radiusM: ExpressionSpecification = [
    "sqrt",
    ["/", ["coalesce", ["get", "canopy"], 20], Math.PI],
  ];
  const crownSize = (zoom: number): ExpressionSpecification => [
    "/",
    ["max", 3 * 2 ** (zoom - 15), ["*", radiusM, 1 / metresPerPixel(zoom)]],
    ICON_CROWN_PX,
  ];
  // Each tree's shape and turn, from the last two characters of its id
  // (a Plus Code, or a number), so they stay put as the map moves.
  const id: ExpressionSpecification = [
    "concat",
    "00",
    ["coalesce", ["to-string", ["get", "id"]], ""],
  ];
  const digit = (fromEnd: number): ExpressionSpecification => [
    "max",
    0,
    [
      "index-of",
      [
        "slice",
        id,
        ["-", ["length", id], fromEnd],
        ["-", ["length", id], fromEnd - 1],
      ],
      "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    ],
  ];
  const shape: ExpressionSpecification = [
    "at",
    ["%", digit(1), TREE_ICON_KEYS.length],
    ["literal", [...TREE_ICON_KEYS]],
  ];
  const turn: ExpressionSpecification = [
    "*",
    ["%", ["+", ["*", digit(2), 7], digit(1)], 12],
    30,
  ];
  const icon = () => ({
    "icon-image": ["concat", "tree-crown-", shape] as ExpressionSpecification,
    // Two stops, the second past the map's deepest zoom (22): the size
    // doubles with each zoom, so ["exponential", 2] between them is exact.
    // With a stop at 20, MapLibre held the crowns of a tile from zoom 20
    // on at their zoom-20 size: they stopped growing past 20, and while
    // zooming out they stood huge until the next tiles were drawn.
    "icon-size": [
      "interpolate",
      ["exponential", 2],
      ["zoom"],
      15,
      crownSize(15),
      TREE_TOP_ZOOM,
      crownSize(TREE_TOP_ZOOM),
    ] as ExpressionSpecification,
    "icon-rotate": turn,
    "icon-rotation-alignment": "map" as const,
    "icon-pitch-alignment": "map" as const,
    "icon-allow-overlap": true,
    "icon-ignore-placement": true,
  });
  return [
    // Zoomed out, a soft shade where the trees are, in place of the
    // crowns. The tiles count the trees in a 64 x 64 grid (zooms 13 and
    // 14, scripts/country/tree-tiles.ts); a radius of about two cells
    // blurs the grid into one wash, where a smaller one drew it as dots.
    // It fades in from zoom 13 and gives way to the crowns at 15.
    {
      id: TREES.density,
      type: "heatmap",
      source: TREES.source,
      "source-layer": "density",
      maxzoom: 15,
      paint: {
        "heatmap-weight": ["min", 1, ["/", ["get", "n"], 12]],
        "heatmap-radius": [
          "interpolate",
          ["exponential", 2],
          ["zoom"],
          13,
          16,
          15,
          64,
        ],
        "heatmap-intensity": 0.5,
        "heatmap-color": [
          "interpolate",
          ["linear"],
          ["heatmap-density"],
          0,
          "rgba(0, 0, 0, 0)",
          1,
          colors["tree-shadow"],
        ],
        "heatmap-opacity": [
          "interpolate",
          ["linear"],
          ["zoom"],
          13,
          0,
          13.75,
          0.45,
          14.5,
          0.45,
          15,
          0,
        ],
      },
    },
    {
      id: TREES.shadow,
      type: "symbol",
      source: TREES.source,
      "source-layer": "trees",
      minzoom: 15,
      layout: icon(),
      paint: {
        "icon-color": colors["tree-shadow"],
        ...treeShadowPaint(treeShadow),
        "icon-translate-anchor": "map",
      },
    },
    {
      id: TREES.canopy,
      type: "symbol",
      source: TREES.source,
      "source-layer": "trees",
      minzoom: 15,
      layout: icon(),
      paint: { "icon-color": colors.tree },
    },
    {
      // Over the crown it marks, upright when the map tilts, and growing
      // with the zoom less than the crowns do, so it stays a mark.
      id: TREES.rare,
      type: "symbol",
      source: TREES.source,
      "source-layer": "trees",
      minzoom: 15,
      // The marks still given (shared/rarity.ts): tiles built before the
      // giants were dropped still say "giant", which gets no sparkle.
      filter: ["in", ["get", "rare"], ["literal", [...RARITIES]]],
      layout: {
        "icon-image": iconNames.sparkle,
        "icon-size": ["interpolate", ["linear"], ["zoom"], 15, 0.6, 19, 1.1],
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
      },
    },
  ];
}

/**
 * Fountains from zoom 15 and benches from 16, as light badges with their
 * glyph (markerIcons.ts), the trees to verify's badges: small from afar,
 * full size from 18. They give way to each other and to the overlays
 * rather than pile up.
 */
function amenityLayers(colors: MapColors): LayerSpecification[] {
  const c = markerColors(colors);
  const layer = (
    id: string,
    glyph: AmenityGlyph,
    minzoom: number,
  ): LayerSpecification => ({
    id,
    type: "symbol",
    source: TREES.source,
    "source-layer": "amenities",
    minzoom,
    filter: ["==", ["get", "kind"], glyph],
    layout: {
      "icon-image": iconNames.amenity(glyph, c),
      "icon-size": ["interpolate", ["linear"], ["zoom"], minzoom, 0.55, 18, 1],
      // A one-value array, not a bare number: MapLibre Android reads
      // padding only as an array (the style spec allows both).
      "icon-padding": [1],
    },
  });
  return [
    layer(AMENITIES.fountain, "fountain", 15),
    layer(AMENITIES.bench, "bench", 16),
  ];
}

/**
 * The tree layers, then the crown layer again for the demo trees: a copy,
 * so the demo trees always look like the real ones.
 */
function withDemoTrees(layers: LayerSpecification[]): LayerSpecification[] {
  const copies = layers.flatMap((layer): LayerSpecification[] => {
    const id = layer.id === TREES.canopy ? TREES.demoCanopy : null;
    if (!id || layer.type !== "symbol") return [];
    const copy = { ...layer, id, source: TREES.demoSource };
    delete copy["source-layer"];
    return [copy];
  });
  return [...layers, ...copies];
}

function emptySource() {
  return {
    type: "geojson" as const,
    data: { type: "FeatureCollection" as const, features: [] },
  };
}
