/*
 * The pictures on the map's markers, as SVG: the species stamps on the
 * trees to verify (Figma "שפה גרפית", icon/acacia … icon/pine, 716:4–716:12)
 * and the parks' bench, the badges and cluster pills they sit in, and the
 * destination pin
 * (frames "מפה · גרסאות סופיות", 723:5958 and 723:6364).
 *
 * The web draws these into the map at run time (MapView.tsx); the phone
 * uses PNGs made from the very same SVG by scripts/map-icons.ts, since
 * MapLibre Native wants image files. So this file has no imports at run
 * time, and Node can load it on its own.
 */

/**
 * The default tree, the only one on the map: Figma "עץ לאימות" (1834:1750),
 * whatever the tree's kind, so nobody knows before verifying it whether it
 * is rare or what it is worth. Its outline, in the box it is drawn in.
 */
const TREE = {
  width: 120.548,
  height: 200,
  d: "M70.8639 0L76.2227 21.5951H103.657L112.615 26.554L119.813 45.7496V51.5883L116.614 65.985L107.816 73.7433L106.216 94.7781L90.8594 111.015L73.4234 110.535L81.4216 198.755L41.0307 199.795L47.1893 132.93L29.8332 126.211L12.7971 110.774L21.5952 92.1388L10.6376 88.6199L0.799839 75.5828L0 42.5503L9.03797 33.5924L23.1948 28.3936L31.9928 7.35833L42.6303 0.799818L70.8639 0Z",
};

/** The colours the marker pictures are drawn in. */
export type MarkerColors = {
  /** A tree's badge and a cluster's pill. */
  badge: string;
  /** The stamp on a badge or pill. */
  badgeStamp: string;
  /** The yellow of the route and of the next tree. */
  route: string;
  /** Its darker outline. */
  routeCasing: string;
  /** The pin, the dot, the stamp on yellow, the distance label. */
  marker: string;
  /** The light ring around the pin and the dot. */
  markerRing: string;
};

/** Diameters, in CSS pixels, as drawn in the Figma frames. */
export const BADGE_PX = 34;
export const PARK_PX = 28;
export const NEXT_PX = 44;
export const SELECTED_PX = 50;
export const PILL_HEIGHT_PX = 22;

/** A pill is wider for more digits: 1, 2 or 3 or more. */
export function pillDigits(count: number): 1 | 2 | 3 {
  return count < 10 ? 1 : count < 100 ? 2 : 3;
}
/** "999+" is never needed: a cluster that big is not shown that far out. */
export function pillText(count: number): string {
  return count > 999 ? "999+" : String(count);
}
const pillWidth = (digits: 1 | 2 | 3) => 26 + 7 * digits;
/** Where the count sits, from the pill's middle, in pixels. */
export const PILL_TEXT_OFFSET_PX = 4;

export type MarkerIcon = {
  name: string;
  svg: string;
  width: number;
  height: number;
};

/** Short and safe for an image name: the colour's hex digits. */
const tag = (color: string) => color.replace(/[^0-9a-z]/gi, "").toLowerCase();

/**
 * The park marker's bench (style.ts PARK_MARKER): the Figma's own, from its
 * map badge (שפה גרפית, "עץ לאימות" with a bench, 1520:1196), a 32 x 9.69
 * shape placed at (5.5, 19.41) in the 44 px badge. The bench marks a park,
 * pending the designers' approval.
 */
const FIGMA_BADGE = 44;
const BENCH = {
  x: 5.5,
  y: 19.41,
  d: "M32 0.90918L31 3.18262L27.5 4.5459H25.0996V9.68945H22.5V4.5459H10.0996V9.68945H7.5V4.5459L2.5 5L0 3.63672L0.5 0.90918L2.5 0H29.5L32 0.90918Z",
};

function benchSvg(badge: number, fill: string) {
  const scale = badge / FIGMA_BADGE;
  return `<path transform="translate(${round(BENCH.x * scale)} ${round(BENCH.y * scale)}) scale(${round(scale, 5)})" d="${BENCH.d}" fill="${fill}"/>`;
}

export const iconNames = {
  badge: (c: MarkerColors) => `gp-badge-${tag(c.badge)}`,
  next: "gp-next",
  ring: "gp-ring",
  pill: (digits: 1 | 2 | 3, c: MarkerColors) =>
    `gp-pill-${digits}-${tag(c.badge)}`,
  pin: "gp-pin",
  sparkle: "gp-sparkle",
  park: (c: MarkerColors) => `gp-park-${tag(c.badge)}`,
};

function treeSvg(height: number, cx: number, cy: number, fill: string) {
  const scale = height / TREE.height;
  const x = cx - (TREE.width * scale) / 2;
  const y = cy - height / 2;
  return `<path transform="translate(${round(x)} ${round(y)}) scale(${round(scale, 5)})" d="${TREE.d}" fill="${fill}" fill-rule="evenodd"/>`;
}

const round = (n: number, places = 3) => Number(n.toFixed(places));

const svg = (width: number, height: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;

/**
 * A tree to verify: a light disc with a dashed brown edge and the
 * default tree (Figma Ready for dev, 1841:3584).
 */
export function badgeIcon(c: MarkerColors): MarkerIcon {
  const d = BADGE_PX;
  const edge = d * 0.036;
  return {
    name: iconNames.badge(c),
    width: d,
    height: d,
    svg: svg(
      d,
      d,
      `<circle cx="${d / 2}" cy="${d / 2}" r="${d / 2 - edge / 2}" fill="${c.badge}" stroke="${c.badgeStamp}" stroke-width="${edge}" stroke-dasharray="${edge * 2.5} ${edge * 1.5}"/>` +
        treeSvg(d * 0.56, d / 2, d / 2, c.badgeStamp),
    ),
  };
}

/**
 * The next tree on the way, and a tapped tree: a yellow disc with a dashed
 * brown edge and the same tree in brown (Figma Ready for dev, "עץ לאימות · הבא
 * בדרך", 1058:574 and 1058:785). Drawn at the larger, selected size so it
 * stays sharp when it grows.
 */
export function nextIcon(c: MarkerColors): MarkerIcon {
  const d = SELECTED_PX;
  const edge = d * 0.0227;
  return {
    name: iconNames.next,
    width: d,
    height: d,
    svg: svg(
      d,
      d,
      `<circle cx="${d / 2}" cy="${d / 2}" r="${d / 2 - edge / 2}" fill="${c.route}" stroke="${c.marker}" stroke-width="${round(edge)}" stroke-dasharray="${round(edge * 2.5)} ${round(edge * 1.5)}"/>` +
        treeSvg(d * 0.576, d / 2, d / 2, c.marker),
    ),
  };
}

/** The turning ring's width, next to the disc it goes around. */
export const RING_SCALE = 1.08;

/**
 * The dashes that turn around the yellow tree once the person is by it:
 * bolder than the disc's own, on a yellow band that covers those.
 */
export function ringIcon(c: MarkerColors): MarkerIcon {
  const disc = SELECTED_PX;
  const d = disc * RING_SCALE;
  const edge = disc * 0.05;
  const r = d / 2 - edge / 2;
  // 24 dashes, each a little longer than the gap after it.
  const step = (2 * Math.PI * r) / 24;
  const circle = (radius: number, color: string, width: number, dash = "") =>
    `<circle cx="${d / 2}" cy="${d / 2}" r="${round(radius)}" fill="none" stroke="${color}" stroke-width="${round(width)}"${dash}/>`;
  return {
    name: iconNames.ring,
    width: d,
    height: d,
    svg: svg(
      d,
      d,
      circle(disc / 2 - edge / 2, c.route, edge) +
        circle(
          r,
          c.marker,
          edge,
          ` stroke-dasharray="${round(step * 0.56)} ${round(step * 0.44)}"`,
        ),
    ),
  };
}

/** A cluster: a light pill, the default tree, room for the count. */
export function pillIcon(digits: 1 | 2 | 3, c: MarkerColors): MarkerIcon {
  const w = pillWidth(digits);
  const h = PILL_HEIGHT_PX;
  return {
    name: iconNames.pill(digits, c),
    width: w,
    height: h,
    svg: svg(
      w,
      h,
      `<rect width="${w}" height="${h}" rx="${h / 2}" fill="${c.badge}"/>` +
        treeSvg(11.7, 6 + 3.6, h / 2, c.badgeStamp),
    ),
  };
}

/**
 * A park: the Figma's bench badge, a light disc with a solid brown ring
 * and the bench. Pending the designers' approval.
 */
export function parkBadgeIcon(c: MarkerColors): MarkerIcon {
  const d = PARK_PX;
  // The ring as the Figma's bench badge draws it: about 2.6 px of its 44.
  const edge = d * 0.06;
  return {
    name: iconNames.park(c),
    width: d,
    height: d,
    svg: svg(
      d,
      d,
      `<circle cx="${d / 2}" cy="${d / 2}" r="${d / 2 - edge / 2}" fill="${c.badge}" stroke="${c.badgeStamp}" stroke-width="${round(edge)}"/>` +
        benchSvg(d, c.badgeStamp),
    ),
  };
}

/** The sparkle's size; the map scales it with the zoom (style.ts). */
export const SPARKLE_PX = 24;

/**
 * A rare tree (shared/rarity.ts): a four-pointed star with a small one
 * beside it, in the route's yellow with a brown edge, the colours of the
 * chosen tree, so it reads on a green crown. Only on
 * a tree the person has verified (style.ts, rareFilter).
 */
export function sparkleIcon(c: MarkerColors): MarkerIcon {
  const d = SPARKLE_PX;
  const star = (cx: number, cy: number, r: number) => {
    const k = r * 0.16;
    return (
      `M${round(cx)} ${round(cy - r)}` +
      `Q${round(cx + k)} ${round(cy - k)} ${round(cx + r)} ${round(cy)}` +
      `Q${round(cx + k)} ${round(cy + k)} ${round(cx)} ${round(cy + r)}` +
      `Q${round(cx - k)} ${round(cy + k)} ${round(cx - r)} ${round(cy)}` +
      `Q${round(cx - k)} ${round(cy - k)} ${round(cx)} ${round(cy - r)}Z`
    );
  };
  const edge = d * 0.06;
  return {
    name: iconNames.sparkle,
    width: d,
    height: d,
    svg: svg(
      d,
      d,
      `<path d="${star(d * 0.42, d * 0.58, d * 0.38)}${star(d * 0.8, d * 0.2, d * 0.16)}" fill="${c.route}" stroke="${c.marker}" stroke-width="${round(edge)}" stroke-linejoin="round"/>`,
    ),
  };
}

/** The destination: a dark pin with a light edge and a yellow dot. */
export function pinIcon(c: MarkerColors): MarkerIcon {
  return {
    name: iconNames.pin,
    width: 28,
    height: 37,
    svg: svg(
      28,
      37,
      `<path d="M14 35C14 35 1 19.7 1 14C1 6.72 6.72 1 14 1C21.28 1 27 6.72 27 14C27 19.7 14 35 14 35Z" fill="${c.marker}" stroke="${c.markerRing}" stroke-width="2"/>` +
        `<circle cx="14" cy="13" r="5" fill="${c.route}"/>`,
    ),
  };
}

/** The picture for an image name the style asks for, or null if not ours. */
export function iconFor(name: string, c: MarkerColors): MarkerIcon | null {
  if (name === iconNames.badge(c)) return badgeIcon(c);
  if (name === iconNames.next) return nextIcon(c);
  for (const digits of [1, 2, 3] as const) {
    if (name === iconNames.pill(digits, c)) return pillIcon(digits, c);
  }
  if (name === iconNames.park(c)) return parkBadgeIcon(c);
  return name === iconNames.pin ? pinIcon(c) : null;
}

/** Every picture, for the phone's PNGs. */
export function allIcons(c: MarkerColors): MarkerIcon[] {
  return [
    badgeIcon(c),
    nextIcon(c),
    ringIcon(c),
    ...([1, 2, 3] as const).map((digits) => pillIcon(digits, c)),
    parkBadgeIcon(c),
    pinIcon(c),
    sparkleIcon(c),
  ];
}
