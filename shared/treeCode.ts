/*
 * מזעץ (מזהה עץ), the tree ID of the national urban forest database (יער
 * עירוני דיגיטלי, app.digital-forest.org.il/trees/<מזעץ>): the Open
 * Location Code (Plus Code) of where the tree stands, 12 characters, a cell
 * of about 0.9 by 0.6 metres in Israel. "8G4P3QMF+MV8Q" is the olive on
 * Ben Gurion Boulevard in Tel Aviv. The יע"ד trees the app routes along
 * already carry theirs as their id; treeCode() gives one to a new tree.
 */

const ALPHABET = "23456789CFGHJMPQRVWX";
/** Ten digits of pairs, then two of the 4-by-5 grid. */
const PAIRS = 5;
const GRID = 2;
const LAT_PER_DEGREE = 8000 * 5 ** GRID;
const LNG_PER_DEGREE = 8000 * 4 ** GRID;

export const TREE_CODE_PATTERN = /^[2-9CFGHJMPQRVWX]{8}\+[2-9CFGHJMPQRVWX]{4}$/;

export function treeCode(lat: number, lng: number): string {
  const clampedLat = Math.min(Math.max(lat, -90), 90 - 1e-10);
  const wrappedLng = ((((lng + 180) % 360) + 360) % 360) - 180;
  // Rounded first, so 32.08417 is not read as 32.0841699999.
  let latValue = Math.floor(
    Math.round((clampedLat + 90) * LAT_PER_DEGREE * 1e6) / 1e6,
  );
  let lngValue = Math.floor(
    Math.round((wrappedLng + 180) * LNG_PER_DEGREE * 1e6) / 1e6,
  );

  let grid = "";
  for (let i = 0; i < GRID; i++) {
    grid = ALPHABET[(latValue % 5) * 4 + (lngValue % 4)] + grid;
    latValue = Math.floor(latValue / 5);
    lngValue = Math.floor(lngValue / 4);
  }
  let pairs = "";
  for (let i = 0; i < PAIRS; i++) {
    pairs = ALPHABET[latValue % 20] + ALPHABET[lngValue % 20] + pairs;
    latValue = Math.floor(latValue / 20);
    lngValue = Math.floor(lngValue / 20);
  }
  return `${pairs.slice(0, 8)}+${pairs.slice(8)}${grid}`;
}

/** The tree's page in the national database. */
export function treeCodeUrl(code: string) {
  return `https://app.digital-forest.org.il/trees/${encodeURIComponent(code)}`;
}

/** The middle of a full tree code's cell, or null if it is not one. */
export function treeCodeCentre(
  code: string,
): { lat: number; lng: number } | null {
  if (!TREE_CODE_PATTERN.test(code)) return null;
  const digits = [...code.replace("+", "")].map((c) => ALPHABET.indexOf(c));
  let lat = 0;
  let lng = 0;
  for (let i = 0; i < PAIRS * 2; i += 2) {
    lat = lat * 20 + digits[i];
    lng = lng * 20 + digits[i + 1];
  }
  for (const digit of digits.slice(PAIRS * 2)) {
    lat = lat * 5 + Math.floor(digit / 4);
    lng = lng * 4 + (digit % 4);
  }
  const at = {
    lat: (lat + 0.5) / LAT_PER_DEGREE - 90,
    lng: (lng + 0.5) / LNG_PER_DEGREE - 180,
  };
  return at.lat <= 90 && at.lng <= 180 ? at : null;
}
