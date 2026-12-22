import type { ExpressionSpecification, LayerSpecification } from "maplibre-gl";
import type { MapColors } from "./colors";
import {
  BADGE_PX,
  NEXT_PX,
  PILL_TEXT_OFFSET_PX,
  SELECTED_PX,
} from "./markerIcons";

/*
 * The layers MapView fills with our own data, over the base map: routes,
 * markers, the trees to verify and the location dot. As the Figma frames
 * "מפה · גרסאות סופיות" draw them (723:5958 navigation, 723:6364 clusters,
 * 723:6285 single trees). style.ts puts them in place among the base
 * layers; the base map's own look lives there.
 *
 * The pictures (badges, pills, the pin) are named images: the web makes
 * them on demand from markerIcons.ts, the phone has them as PNGs.
 */

/** The ids of the sources and layers that MapView fills with our own data. */
export const OVERLAY = {
  linesSource: "gp-lines",
  linesCasing: "gp-lines-casing",
  lines: "gp-lines",
  /** The dots on what has been walked. */
  walkedDots: "gp-lines-walked",
  /** The dashed brown line down the middle of the route of a walk. */
  routeDashes: "gp-lines-route-dashes",
  markersSource: "gp-markers",
  markers: "gp-markers",
  destination: "gp-destination",
  markerLabels: "gp-marker-labels",
  /** The trees to verify: badges, pills and the next tree on a walk. */
  verifySource: "gp-verify",
  verify: "gp-verify",
  userSource: "gp-user",
  userAccuracy: "gp-user-accuracy",
  user: "gp-user",
  /** Building shadows, cast on the device (shadows.ts). */
  shadowsSource: "gp-shadows",
  shadows: "gp-shadows",
  /** The street trees in 3D, built on the device (canopies.ts). */
  canopiesSource: "gp-canopies",
  canopies: "gp-canopies",
} as const;

/** The overlay sources, each empty until MapView fills it. */
export const OVERLAY_SOURCES = [
  OVERLAY.shadowsSource,
  OVERLAY.canopiesSource,
  OVERLAY.linesSource,
  OVERLAY.markersSource,
  OVERLAY.verifySource,
  OVERLAY.userSource,
] as const;

/** Grows with zoom: `stops` are [zoom, value] pairs; values may be expressions. */
function byZoom(
  ...stops: [number, number | ExpressionSpecification][]
): ExpressionSpecification {
  return [
    "interpolate",
    ["exponential", 1.5],
    ["zoom"],
    ...stops.flat(),
  ] as ExpressionSpecification;
}

const kind: ExpressionSpecification = ["get", "kind"];

/**
 * The trees to verify's opacity: fading out from zoom 15.4 to 15, except
 * on a route, where they stay as Ready for dev's routes show them far out
 * (1058:525).
 */
const verifyFade: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["zoom"],
  15,
  ["match", kind, ["next", "route"], 1, 0],
  15.4,
  1,
];
/**
 * `route` for the routes as Ready for dev draws them (a walk's yellow, the
 * routes to choose from), `other` for every other line.
 */
const forRoute = (route: number, other: number): ExpressionSpecification => [
  "match",
  kind,
  ["route", "chosen", "option", "exposed"],
  route,
  other,
];

/** A third of `width` for the short route drawn to compare with. */
const thin = (width: ExpressionSpecification): ExpressionSpecification => [
  "match",
  kind,
  "reference",
  ["/", width, 3],
  width,
];

/**
 * Route lines, drawn over the streets: the routes to choose, the chosen
 * one's sunny stretches amber over its yellow ("exposed"), the short route
 * thin and grey to compare with ("reference"), and on a walk, what is left
 * (yellow with a dark yellow edge and a dashed brown line down its middle,
 * as Ready for dev's navigation, Figma 1058:784) and what is walked (dark dots on a light
 * line).
 */
export function lineLayers(colors: MapColors): LayerSpecification[] {
  // The walked part, the routes to choose from, their sunny stretches and
  // the short route to compare with have no edge.
  const edged: ExpressionSpecification = [
    "!",
    [
      "in",
      kind,
      ["literal", ["walked", "chosen", "option", "exposed", "reference"]],
    ],
  ];
  return [
    {
      id: OVERLAY.linesCasing,
      type: "line",
      source: OVERLAY.linesSource,
      filter: edged,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": [
          "match",
          kind,
          "route",
          colors["route-casing"],
          colors["street-casing"],
        ],
        "line-width": byZoom(
          [12, forRoute(4, 5)],
          [16.5, forRoute(8, 11)],
          [18, forRoute(11, 16)],
        ),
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
            kind,
            "sun",
            colors.sun,
            "plain",
            colors.label,
            "route",
            colors.route,
            "walked",
            colors.walked,
            // Ready for dev's routes (1058:525): the chosen one yellow, the
            // others the green of the crowns (#76956E).
            "chosen",
            colors.route,
            "option",
            colors.tree,
            // A sunny stretch: the map's sun amber, darker than the yellow
            // under it, so it reads in light and dark alike.
            "exposed",
            colors.sun,
            "reference",
            colors.reference,
            colors.shade,
          ],
        ],
        "line-width": byZoom(
          [12, thin(forRoute(3, 3))],
          [16.5, thin(forRoute(6.5, 8))],
          [18, thin(forRoute(9, 12))],
        ),
        "line-opacity": ["case", ["get", "dimmed"], 0.4, 1],
      },
    },
    {
      id: OVERLAY.walkedDots,
      type: "line",
      source: OVERLAY.linesSource,
      filter: ["==", kind, "walked"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": colors["walked-dots"],
        "line-width": byZoom([12, 1.5], [16.5, 2], [18, 3]),
        // Zero-length dashes with round caps are dots, two widths apart.
        "line-dasharray": [0, 2],
      },
    },
    {
      id: OVERLAY.routeDashes,
      type: "line",
      source: OVERLAY.linesSource,
      filter: ["==", kind, "route"],
      layout: { "line-cap": "butt", "line-join": "round" },
      paint: {
        "line-color": colors.marker,
        // About an eighth of the yellow's width, as the Figma's 1 px on
        // 8.45 px, in dashes as long as the gaps, three widths each.
        "line-width": byZoom([12, 0.5], [16.5, 0.9], [18, 1.2]),
        "line-dasharray": [3, 3],
        "line-opacity": ["case", ["get", "dimmed"], 0.4, 1],
      },
    },
  ];
}

/**
 * Markers, the trees to verify and the location dot: over everything,
 * labels included, as the frames have them.
 */
export function markerLayers(
  colors: MapColors,
  fonts: { regular: string[]; bold: string[] },
): LayerSpecification[] {
  const halo = colors.land;
  return [
    {
      id: OVERLAY.markers,
      type: "circle",
      source: OVERLAY.markersSource,
      filter: ["!=", kind, "destination"],
      paint: {
        "circle-color": [
          "coalesce",
          ["get", "color"],
          [
            "match",
            kind,
            "tree",
            colors.park,
            "task",
            colors.sun,
            "start",
            colors["marker-ring"],
            "story",
            colors.sun,
            "access",
            colors.sun,
            colors.label,
          ],
        ],
        // The start of a walk: a small light dot with a thick dark ring. A
        // tree with notes: a small sun dot on the tree. A note about the
        // pavement on a step-free route: a sun dot ringed dark.
        "circle-radius": [
          "match",
          kind,
          "start",
          4,
          "story",
          3.5,
          "access",
          5,
          7,
        ],

        "circle-stroke-color": [
          "match",
          kind,
          "start",
          colors.marker,
          "access",
          colors.marker,
          colors.street,
        ],
        "circle-stroke-width": [
          "match",
          kind,
          "start",
          3.5,
          "story",
          1.5,
          "access",
          2.5,
          2,
        ],
      },
    },
    {
      id: OVERLAY.destination,
      type: "symbol",
      source: OVERLAY.markersSource,
      filter: ["==", kind, "destination"],
      layout: {
        "icon-image": "gp-pin",
        "icon-anchor": "bottom",
        // The pin's point is 2 px above the picture's bottom edge.
        "icon-offset": [0, 2],
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
      },
    },
    {
      id: OVERLAY.markerLabels,
      type: "symbol",
      source: OVERLAY.markersSource,
      filter: ["has", "label"],
      layout: {
        "text-field": ["get", "label"],
        "text-font": fonts.bold,
        "text-size": 12,
        "text-offset": [0, 1.3],
        "text-anchor": "top",
        "text-optional": true,
      },
      paint: {
        "text-color": colors.label,
        "text-halo-color": halo,
        "text-halo-width": 1.5,
      },
    },
    {
      // Trees to verify (treesToVerify.ts): a badge each, pills with a
      // count where they crowd, the next tree on a walk large and yellow.
      id: OVERLAY.verify,
      type: "symbol",
      source: OVERLAY.verifySource,
      layout: {
        "icon-image": ["get", "icon"],
        "icon-size": [
          "interpolate",
          ["linear"],
          ["zoom"],
          // Far out a single tree is a little smaller (21 px at 16, frame
          // 4), and keeps shrinking towards 15, where the badges fade out,
          // so it never stands large over a map zooming out under it.
          15,
          [
            "match",
            kind,
            "next",
            NEXT_PX / SELECTED_PX,
            "route",
            16 / BADGE_PX,
            "tree",
            16 / BADGE_PX,
            1,
          ],
          16,
          [
            "match",
            kind,
            "next",
            NEXT_PX / SELECTED_PX,
            "route",
            22 / BADGE_PX,
            "tree",
            21 / BADGE_PX,
            1,
          ],
          17,
          [
            "match",
            kind,
            "next",
            NEXT_PX / SELECTED_PX,
            "route",
            22 / BADGE_PX,
            1,
          ],
        ],
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
        "symbol-sort-key": ["get", "order"],
        "text-field": ["coalesce", ["get", "count"], ""],
        "text-font": fonts.bold,
        "text-size": 11,
        "text-offset": [PILL_TEXT_OFFSET_PX / 11, 0],
        "text-allow-overlap": true,
        "text-ignore-placement": true,
      },
      paint: {
        "text-color": colors.marker,
        // Fade out towards VERIFY_MIN_ZOOM (15), where they are taken off
        // the map, rather than vanish at once; the next tree on a walk,
        // shown further out too, stays.
        "icon-opacity": verifyFade,
        "text-opacity": verifyFade,
      },
    },
    {
      // A soft yellow halo around where the person is.
      id: OVERLAY.userAccuracy,
      type: "circle",
      source: OVERLAY.userSource,
      paint: {
        "circle-color": colors.route,
        "circle-opacity": 0.6,
        "circle-radius": 19,
      },
    },
    {
      id: OVERLAY.user,
      type: "circle",
      source: OVERLAY.userSource,
      paint: {
        "circle-color": colors.marker,
        "circle-radius": 5.5,
        "circle-stroke-color": colors["marker-ring"],
        "circle-stroke-width": 3.5,
      },
    },
  ];
}
