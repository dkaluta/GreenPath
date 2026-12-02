import type {
  ExpressionSpecification,
  LayerSpecification,
  StyleSpecification,
} from "maplibre-gl";
import type { Lang } from "../../lib/i18n/languages";
import type { MapColors } from "./colors";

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

export const TILES_URL = "https://tiles.openfreemap.org/planet";
export const GLYPHS_URL =
  "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";

/** OpenFreeMap's glyphs include the Hebrew and Arabic ranges. */
const FONT_REGULAR = ["Noto Sans Regular"];
const FONT_BOLD = ["Noto Sans Bold"];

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
  /** The pale notches on the crowns (the id is older than the look). */
  trunk: "trees-trunk",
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
  sourceLayer: "building",
} as const;

/** The ids of the sources and layers that MapView fills with our own data. */
export const OVERLAY = {
  linesSource: "gp-lines",
  linesCasing: "gp-lines-casing",
  lines: "gp-lines",
  markersSource: "gp-markers",
  markers: "gp-markers",
  markerLabels: "gp-marker-labels",
  userSource: "gp-user",
  userAccuracy: "gp-user-accuracy",
  user: "gp-user",
  /** Building shadows, cast on the device (shadows.ts). */
  shadowsSource: "gp-shadows",
  shadows: "gp-shadows",
} as const;

/**
 * The base-map layers the filter chips switch on and off. The "shade"
 * filter hides the shaded-street overlay lines instead, and "shadows" the
 * building shadows (OVERLAY.shadows).
 */
export const TOGGLEABLE_LAYERS = {
  parks: ["landcover-green", "landuse-green", "park-fill", "park-label"],
  fountains: ["poi-fountain"],
  benches: ["poi-bench"],
  trees: [TREES.density, TREES.shadow, TREES.canopy, TREES.trunk],
} as const;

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
   * The tree tiles' URL template (treeTilesUrl). Without it the map has
   * no trees, as in tests and printed maps.
   */
  treeTiles?: string;
  /**
   * Where the trees' shadows fall, in metres [east, north] from the crowns
   * (shadows.ts, treeShadowAt); null for none. Left out, the Figma's.
   */
  treeShadow?: [number, number] | null;
};

export function buildMapStyle({
  colors,
  lang,
  treeTiles,
  treeShadow = FIGMA_TREE_SHADOW,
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

  return {
    version: 8,
    name: "GreenPath",
    glyphs: GLYPHS_URL,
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
          }
        : {}),
      [OVERLAY.shadowsSource]: emptySource(),
      [OVERLAY.linesSource]: emptySource(),
      [OVERLAY.markersSource]: emptySource(),
      [OVERLAY.userSource]: emptySource(),
    },
    layers: [
      {
        id: "background",
        type: "background",
        paint: { "background-color": colors.land },
      },

      // Green: parks, grass and woods, a step darker than the green
      // blocks around them.
      {
        id: "landcover-green",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landcover",
        filter: ["match", ["get", "class"], ["grass", "wood"], true, false],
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
      {
        id: "park-fill",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "park",
        filter: [
          "match",
          ["geometry-type"],
          ["Polygon", "MultiPolygon"],
          true,
          false,
        ],
        paint: {
          "fill-color": colors.park,
          "fill-outline-color": colors["park-edge"],
        },
      },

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

      // The paper's speckles, over the land, parks and water and under the
      // streets, as the Figma lays them.
      {
        id: LAND_SPECKLES,
        type: "background",
        paint: { "background-pattern": LAND_SPECKLES },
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
          "fill-extrusion-opacity": 0.6,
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
      ...(treeTiles ? treeLayers(colors, treeShadow) : []),

      // Our data, drawn above the streets and under the labels.
      {
        id: OVERLAY.linesCasing,
        type: "line",
        source: OVERLAY.linesSource,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": colors["street-casing"],
          "line-width": widthByZoom([12, 5], [18, 16]),
          "line-opacity": ["case", ["get", "dimmed"], 0.4, 1],
        },
      },
      {
        id: OVERLAY.lines,
        type: "line",
        source: OVERLAY.linesSource,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": [
            "coalesce",
            ["get", "color"],
            [
              "match",
              ["get", "kind"],
              "sun",
              colors.sun,
              "plain",
              colors.label,
              colors.shade,
            ],
          ],
          "line-width": widthByZoom([12, 3], [18, 12]),
          "line-opacity": ["case", ["get", "dimmed"], 0.4, 1],
        },
      },

      // Points of interest: few, and only the ones a walker needs.
      {
        id: "poi-fountain",
        type: "circle",
        source: "openmaptiles",
        "source-layer": "poi",
        minzoom: 15,
        filter: [
          "match",
          ["get", "subclass"],
          ["drinking_water", "fountain", "water_point"],
          true,
          false,
        ],
        paint: {
          "circle-color": colors.water,
          "circle-stroke-color": colors.poi,
          "circle-stroke-width": 1.5,
          "circle-radius": widthByZoom([15, 3], [18, 6]),
        },
      },
      {
        id: "poi-bench",
        type: "circle",
        source: "openmaptiles",
        "source-layer": "poi",
        minzoom: 16,
        filter: ["==", ["get", "subclass"], "bench"],
        paint: {
          "circle-color": colors.land,
          "circle-stroke-color": colors.poi,
          "circle-stroke-width": 1.5,
          "circle-radius": widthByZoom([16, 2.5], [18, 4]),
        },
      },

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
      {
        id: OVERLAY.markers,
        type: "circle",
        source: OVERLAY.markersSource,
        paint: {
          "circle-color": [
            "coalesce",
            ["get", "color"],
            [
              "match",
              ["get", "kind"],
              "tree",
              colors.park,
              "task",
              colors.sun,
              colors.label,
            ],
          ],
          "circle-radius": ["match", ["get", "kind"], "destination", 9, 7],
          "circle-stroke-color": colors.street,
          "circle-stroke-width": 2,
        },
      },
      {
        id: OVERLAY.markerLabels,
        type: "symbol",
        source: OVERLAY.markersSource,
        filter: ["has", "label"],
        layout: {
          "text-field": ["get", "label"],
          "text-font": FONT_BOLD,
          "text-size": 12,
          "text-offset": [0, 1.3],
          "text-anchor": "top",
          "text-optional": true,
        },
        paint: {
          "text-color": colors.label,
          "text-halo-color": colors.land,
          "text-halo-width": 1.5,
        },
      },
      {
        id: OVERLAY.userAccuracy,
        type: "circle",
        source: OVERLAY.userSource,
        paint: {
          "circle-color": colors.location,
          "circle-opacity": 0.15,
          "circle-radius": 22,
        },
      },
      {
        id: OVERLAY.user,
        type: "circle",
        source: OVERLAY.userSource,
        paint: {
          "circle-color": colors.location,
          "circle-radius": 8,
          "circle-stroke-color": colors.street,
          "circle-stroke-width": 3,
        },
      },
    ],
  };
}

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
 * The paint that puts the trees' shadows `shadow` metres [east, north]
 * from their crowns (shadows.ts, treeShadowAt), or hides them for null.
 * MapView sets it on TREES.shadow when the hour changes.
 */
export function treeShadowPaint(shadow: [number, number] | null) {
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
      20,
      at(20),
    ] as ExpressionSpecification,
    "icon-opacity": shadow ? 1 : 0,
  };
}

/**
 * The crowns' and notches' icons, in client/public/map/ (drawn by
 * scripts/map-icons.py): signed distance fields at a pixel ratio of 2,
 * coloured by the style. Four shapes, so neighbouring trees differ.
 */
export const TREE_ICON_KEYS = ["a", "b", "c", "d"] as const;
export const TREE_ICONS = TREE_ICON_KEYS.flatMap((key) => [
  `tree-crown-${key}`,
  `tree-notch-${key}`,
]);
export const TREE_ICON_PIXEL_RATIO = 2;

/**
 * The speckles the land is strewn with, as in the Figma: a tile the map
 * repeats (client/public/map/, scripts/map-icons.py), in full colour.
 */
export const LAND_SPECKLES = "land-speckles";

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
 * treeShadowPaint), and from 16 the pale notches on the crown. The shadow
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
  const icon = (kind: "crown" | "notch") => ({
    "icon-image": ["concat", `tree-${kind}-`, shape] as ExpressionSpecification,
    "icon-size": [
      "interpolate",
      ["exponential", 2],
      ["zoom"],
      15,
      crownSize(15),
      20,
      crownSize(20),
    ] as ExpressionSpecification,
    "icon-rotate": turn,
    "icon-rotation-alignment": "map" as const,
    "icon-pitch-alignment": "map" as const,
    "icon-allow-overlap": true,
    "icon-ignore-placement": true,
  });
  return [
    {
      id: TREES.density,
      type: "heatmap",
      source: TREES.source,
      "source-layer": "density",
      maxzoom: 15,
      paint: {
        "heatmap-weight": ["min", 1, ["/", ["get", "n"], 12]],
        "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 13, 6, 15, 18],
        "heatmap-intensity": 0.8,
        "heatmap-color": [
          "interpolate",
          ["linear"],
          ["heatmap-density"],
          0,
          "rgba(0, 0, 0, 0)",
          0.2,
          colors.tree,
          1,
          colors.tree,
        ],
        "heatmap-opacity": [
          "interpolate",
          ["linear"],
          ["zoom"],
          13,
          0.35,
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
      layout: icon("crown"),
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
      layout: icon("crown"),
      paint: { "icon-color": colors.tree },
    },
    {
      id: TREES.trunk,
      type: "symbol",
      source: TREES.source,
      "source-layer": "trees",
      minzoom: 16,
      layout: icon("notch"),
      paint: { "icon-color": colors.street, "icon-opacity": 0.9 },
    },
  ];
}

function emptySource() {
  return {
    type: "geojson" as const,
    data: { type: "FeatureCollection" as const, features: [] },
  };
}
