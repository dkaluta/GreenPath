/*
 * The pictures on the map's markers, as SVG: the species stamps on the
 * trees to verify (Figma "שפה גרפית", icon/acacia … icon/pine, 716:4–716:12)
 * and the drinking fountains and benches,
 * the badges and cluster pills they sit in, and the destination pin
 * (frames "מפה · גרסאות סופיות", 723:5958 and 723:6364).
 *
 * The web draws these into the map at run time (MapView.tsx); the phone
 * uses PNGs made from the very same SVG by scripts/map-icons.ts, since
 * MapLibre Native wants image files. So this file has no imports at run
 * time, and Node can load it on its own.
 */

/** The species groups that have a stamp of their own. */
export const STAMPS = ["ficus", "olive", "pine", "cypress", "acacia"] as const;
export type Stamp = (typeof STAMPS)[number];

/** Each stamp's outline (Figma icon/<name>) and the box it is drawn in. */
const STAMP_PATHS: Record<Stamp, { width: number; height: number; d: string }> =
  {
    acacia: {
      width: 178.947,
      height: 200,
      d: "M58.4579 100.791H67.9537L71.8253 102.819L80.5832 126.604L92.5684 103.557L104.092 105.585L88.4189 136.007L91.0011 194.64L66.4779 192.52L71.0874 136.007L58.4579 100.791ZM30.8008 5.83568L121.607 20.7704L153.182 42.2506L163.669 71.8663L171.391 99.6853L153.182 126.604L127.024 115.887L108.517 99.6853L13.9302 89.2674L6.83158 49.7411L30.8008 5.83568Z",
    },
    cypress: {
      width: 87.4494,
      height: 200,
      d: "M69.9223 97.8632L80.7013 105.806L87.0834 122.825V126.584L82.1198 142.894L72.0497 153.035L60.4905 154.453L57.4411 151.404V128.179L56.0228 102.968L69.9223 97.8632ZM31.7699 102.968L28.7915 126.584L26.8058 151.404L24.9444 152.734L16.5232 155.162L7.09146 147.858L0.709095 125.662L5.67316 110.769L17.9415 99.281L28.7915 98.5717L31.2026 100.345L31.7699 102.968ZM28.7915 38.2942L31.7699 42.6908L28.7915 66.802L30.3516 89.4947L15.814 94.1749L6.38231 86.8713L0 66.802L6.59505 48.2223L18.6506 38.2942H28.7915ZM68.5039 36.1667L78.5738 43.4L85.6656 62.0507L81.4105 79.7794L69.213 92.0478L58.3631 92.7571L56.0228 85.736L54.6045 38.7197L68.5039 36.1667ZM48.6477 33.3301L53.7536 199.626L32.1245 199.13L37.5849 34.1811L48.6477 33.3301ZM15.6013 17.8706L22.1964 7.80066L41.3435 0L59.2849 4.25491L71.4823 15.7432L72.1915 26.5931L68.5039 29.6425L20.7781 31.77L15.6013 17.8706Z",
    },
    ficus: {
      width: 120.548,
      height: 200,
      d: "M70.8639 0L76.2227 21.5951H103.657L112.615 26.554L119.813 45.7496V51.5883L116.614 65.985L107.816 73.7433L106.216 94.7781L90.8594 111.015L73.4234 110.535L81.4216 198.755L41.0307 199.795L47.1893 132.93L29.8332 126.211L12.7971 110.774L21.5952 92.1388L10.6376 88.6199L0.799839 75.5828L0 42.5503L9.03797 33.5924L23.1948 28.3936L31.9928 7.35833L42.6303 0.799818L70.8639 0Z",
    },
    olive: {
      width: 148.718,
      height: 200,
      d: "M101.765 91.6564L82.1836 143.037L87.5733 195.405L62.8708 194.776L66.1938 145.731L46.4328 118.784L55.9538 114.113L73.0215 137.468L91.3456 89.1415L101.765 91.6564ZM74.0985 70.2779V89.4103L60.4451 104.951L46.0728 113.933L23.3474 105.848L9.6041 94.8L11.4005 73.8708L20.6526 59.3189L62.8708 54.0416L74.0985 70.2779ZM74.0985 14.7429L101.765 3.51467L127.77 7.44451L143.714 38.0975L137.089 70.2779L114.34 82.4944L102.664 86.0872L94.3097 85.1887L82.1836 73.8708V58.4206L61.3436 43.3748L74.0985 14.7429Z",
    },
    pine: {
      width: 125.373,
      height: 200,
      d: "M49.9337 130.716L69.5413 136.119L72.8527 199.386L47.058 198.254L49.9337 130.716ZM124.442 103.877L122.7 115.467L90.2816 127.928L70.2384 130.542L35.9906 120.956L26.1434 109.366V98.6475L35.9906 88.0158L44.9666 90.6301L71.1098 86.2729L83.0487 78.4299L95.5103 79.3014L116.425 89.7587L124.442 103.877ZM86.0987 55.0752L85.2273 69.2798L77.21 76.5128L69.367 80.87L48.4523 84.3558H41.2193L18.5618 76.5128L0 65.794L0.261457 52.2867L19.4332 40.9579L48.4523 37.4721L54.2909 41.8294H65.0098L86.0987 55.0752ZM96.556 4.53151L102.656 19.3461L100.042 30.9363L97.2532 32.9406L79.8243 37.2978L56.0338 36.4264L45.3151 23.0932L46.1866 11.5031L56.9053 2.61433L78.9528 0L96.556 4.53151Z",
    },
  };

/*
 * Genus to stamp: the shape of the crown, not botany. Narrow and upright
 * is the cypress, needles the pine, small grey leaves the olive, a flat
 * wide crown the acacia; every other broad crown is the ficus.
 */
const GENUS_STAMP: Record<string, Stamp> = {
  cupressus: "cypress",
  juniperus: "cypress",
  thuja: "cypress",
  platycladus: "cypress",
  populus: "cypress",
  pinus: "pine",
  cedrus: "pine",
  casuarina: "pine",
  araucaria: "pine",
  olea: "olive",
  ceratonia: "olive",
  pistacia: "olive",
  quercus: "olive",
  ziziphus: "olive",
  laurus: "olive",
  citrus: "olive",
  acacia: "acacia",
  vachellia: "acacia",
  albizia: "acacia",
  prosopis: "acacia",
  parkinsonia: "acacia",
  delonix: "acacia",
  tipuana: "acacia",
  jacaranda: "acacia",
};

/** Hebrew names, for trees the data names only in Hebrew. */
const HEBREW_STAMP: [string, Stamp][] = [
  ["ברוש", "cypress"],
  ["אורן", "pine"],
  ["ארז", "pine"],
  ["קזוארינה", "pine"],
  ["זית", "olive"],
  ["חרוב", "olive"],
  ["אלון", "olive"],
  ["שיטה", "acacia"],
  ["אלביציה", "acacia"],
  ["טיפואנה", "acacia"],
  ["סיגלון", "acacia"],
  ["צאלון", "acacia"],
];

/** The stamp for a species, by its Latin name or genus, else its Hebrew. */
export function stampFor(species: {
  latin?: string | null;
  genus?: string | null;
  hebrew?: string | null;
}): Stamp {
  for (const name of [species.genus, species.latin]) {
    const genus = name?.trim().split(/\s+/)[0]?.toLowerCase();
    if (genus && GENUS_STAMP[genus]) return GENUS_STAMP[genus];
  }
  const hebrew = species.hebrew ?? "";
  for (const [word, stamp] of HEBREW_STAMP) {
    if (hebrew.includes(word)) return stamp;
  }
  return "ficus";
}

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
export const BADGE_PX = 28;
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
 * Drinking fountains and benches (from OpenStreetMap, style.ts AMENITIES):
 * the Figma has no glyph for them, so these are drawn to sit beside the
 * species stamps: solid shapes, no outlines, in a 24 × 24 box.
 */
export const AMENITY_GLYPHS = ["fountain", "bench"] as const;
export type AmenityGlyph = (typeof AMENITY_GLYPHS)[number];

const GLYPH_BOX = 24;
const GLYPHS: Record<AmenityGlyph, (fill: string) => string> = {
  // A drinking fountain from the side: its stand, bowl and arc of water.
  fountain: (fill) =>
    `<path d="M8.6 9.4C8.6 5 11.4 2.6 14.3 2.6C16.6 2.6 18 4.1 18.4 6.6" fill="none" stroke="${fill}" stroke-width="2.2" stroke-linecap="round"/>` +
    `<circle cx="18.5" cy="9.2" r="1.5" fill="${fill}"/>` +
    `<rect x="4.5" y="10.4" width="15" height="3.4" rx="1.7" fill="${fill}"/>` +
    `<rect x="10" y="13" width="4" height="8" fill="${fill}"/>` +
    `<rect x="6.5" y="19.6" width="11" height="2.6" rx="1.3" fill="${fill}"/>`,
  // A park bench from the front: backrest, seat and legs.
  bench: (fill) =>
    `<rect x="2.5" y="5" width="19" height="3.2" rx="1.2" fill="${fill}"/>` +
    `<rect x="5" y="7" width="2.4" height="5" fill="${fill}"/>` +
    `<rect x="16.6" y="7" width="2.4" height="5" fill="${fill}"/>` +
    `<rect x="1.5" y="11.6" width="21" height="3.4" rx="1.2" fill="${fill}"/>` +
    `<rect x="4" y="14" width="2.6" height="6.5" rx="0.6" fill="${fill}"/>` +
    `<rect x="17.4" y="14" width="2.6" height="6.5" rx="0.6" fill="${fill}"/>`,
};

function glyphSvg(
  glyph: AmenityGlyph,
  size: number,
  cx: number,
  cy: number,
  fill: string,
) {
  const scale = size / GLYPH_BOX;
  const x = cx - size / 2;
  const y = cy - size / 2;
  return `<g transform="translate(${round(x)} ${round(y)}) scale(${round(scale, 5)})">${GLYPHS[glyph](fill)}</g>`;
}

export const iconNames = {
  badge: (stamp: Stamp, c: MarkerColors) => `gp-badge-${stamp}-${tag(c.badge)}`,
  next: (stamp: Stamp) => `gp-next-${stamp}`,
  pill: (stamp: Stamp, digits: 1 | 2 | 3, c: MarkerColors) =>
    `gp-pill-${stamp}-${digits}-${tag(c.badge)}`,
  pin: "gp-pin",
  sparkle: "gp-sparkle",
  amenity: (glyph: AmenityGlyph, c: MarkerColors) =>
    `gp-amenity-${glyph}-${tag(c.badge)}`,
  amenityNext: (glyph: AmenityGlyph) => `gp-amenity-next-${glyph}`,
};

function stampSvg(
  stamp: Stamp,
  height: number,
  cx: number,
  cy: number,
  fill: string,
) {
  const path = STAMP_PATHS[stamp];
  const scale = height / path.height;
  const x = cx - (path.width * scale) / 2;
  const y = cy - height / 2;
  return `<path transform="translate(${round(x)} ${round(y)}) scale(${round(scale, 5)})" d="${path.d}" fill="${fill}" fill-rule="evenodd"/>`;
}

const round = (n: number, places = 3) => Number(n.toFixed(places));

const svg = (width: number, height: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;

/**
 * A tree to verify: a light disc with a dashed brown edge and its species'
 * stamp (Figma Ready for dev, home 1058:875).
 */
export function badgeIcon(stamp: Stamp, c: MarkerColors): MarkerIcon {
  const d = BADGE_PX;
  const edge = d * 0.036;
  return {
    name: iconNames.badge(stamp, c),
    width: d,
    height: d,
    svg: svg(
      d,
      d,
      `<circle cx="${d / 2}" cy="${d / 2}" r="${d / 2 - edge / 2}" fill="${c.badge}" stroke="${c.badgeStamp}" stroke-width="${edge}" stroke-dasharray="${edge * 2.5} ${edge * 1.5}"/>` +
        stampSvg(stamp, d * 0.56, d / 2, d / 2, c.badgeStamp),
    ),
  };
}

/**
 * The next tree on the way, and a tapped tree: a yellow disc with a dashed
 * brown edge and a brown stamp (Figma Ready for dev, "עץ לאימות · הבא
 * בדרך", 1058:574 and 1058:785). Drawn at the larger, selected size so it
 * stays sharp when it grows.
 */
export function nextIcon(stamp: Stamp, c: MarkerColors): MarkerIcon {
  const d = SELECTED_PX;
  const edge = d * 0.0227;
  return {
    name: iconNames.next(stamp),
    width: d,
    height: d,
    svg: svg(
      d,
      d,
      `<circle cx="${d / 2}" cy="${d / 2}" r="${d / 2 - edge / 2}" fill="${c.route}" stroke="${c.marker}" stroke-width="${round(edge)}" stroke-dasharray="${round(edge * 2.5)} ${round(edge * 1.5)}"/>` +
        stampSvg(stamp, d * 0.576, d / 2, d / 2, c.marker),
    ),
  };
}

/** A cluster: a light pill, the stamp of most of its trees, room for the count. */
export function pillIcon(
  stamp: Stamp,
  digits: 1 | 2 | 3,
  c: MarkerColors,
): MarkerIcon {
  const w = pillWidth(digits);
  const h = PILL_HEIGHT_PX;
  return {
    name: iconNames.pill(stamp, digits, c),
    width: w,
    height: h,
    svg: svg(
      w,
      h,
      `<rect width="${w}" height="${h}" rx="${h / 2}" fill="${c.badge}"/>` +
        stampSvg(stamp, 11.7, 6 + 3.6, h / 2, c.badgeStamp),
    ),
  };
}

/** A drinking fountain or bench: a light badge with its glyph, as a tree's. */
export function amenityBadgeIcon(
  glyph: AmenityGlyph,
  c: MarkerColors,
): MarkerIcon {
  const d = BADGE_PX;
  return {
    name: iconNames.amenity(glyph, c),
    width: d,
    height: d,
    svg: svg(
      d,
      d,
      `<circle cx="${d / 2}" cy="${d / 2}" r="${d / 2}" fill="${c.badge}"/>` +
        glyphSvg(glyph, d * 0.6, d / 2, d / 2, c.badgeStamp),
    ),
  };
}

/** A tapped fountain or bench: the yellow disc a tapped tree grows into. */
export function amenityNextIcon(
  glyph: AmenityGlyph,
  c: MarkerColors,
): MarkerIcon {
  const d = SELECTED_PX;
  return {
    name: iconNames.amenityNext(glyph),
    width: d,
    height: d,
    svg: svg(
      d,
      d,
      `<circle cx="${d / 2}" cy="${d / 2}" r="${d / 2 - 0.5}" fill="${c.route}" stroke="${c.routeCasing}" stroke-width="1"/>` +
        glyphSvg(glyph, d * 0.56, d / 2, d / 2, c.marker),
    ),
  };
}

/** The destination: a dark pin with a light edge and a yellow dot. */
/** The sparkle's size; the map scales it with the zoom (style.ts). */
export const SPARKLE_PX = 24;

/**
 * A rare tree (shared/rarity.ts): a four-pointed star with a small one
 * beside it, in the route's yellow with a brown edge, the colours of the
 * chosen tree, so it reads on a green crown in light and dark.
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
  for (const stamp of STAMPS) {
    if (name === iconNames.badge(stamp, c)) return badgeIcon(stamp, c);
    if (name === iconNames.next(stamp)) return nextIcon(stamp, c);
    for (const digits of [1, 2, 3] as const) {
      if (name === iconNames.pill(stamp, digits, c))
        return pillIcon(stamp, digits, c);
    }
  }
  for (const glyph of AMENITY_GLYPHS) {
    if (name === iconNames.amenity(glyph, c)) return amenityBadgeIcon(glyph, c);
    if (name === iconNames.amenityNext(glyph)) return amenityNextIcon(glyph, c);
  }
  return name === iconNames.pin ? pinIcon(c) : null;
}

/** Every picture, for the phone's PNGs. */
export function allIcons(c: MarkerColors): MarkerIcon[] {
  return [
    ...STAMPS.flatMap((stamp) => [
      badgeIcon(stamp, c),
      nextIcon(stamp, c),
      ...([1, 2, 3] as const).map((digits) => pillIcon(stamp, digits, c)),
    ]),
    ...AMENITY_GLYPHS.flatMap((glyph) => [
      amenityBadgeIcon(glyph, c),
      amenityNextIcon(glyph, c),
    ]),
    pinIcon(c),
    sparkleIcon(c),
  ];
}
