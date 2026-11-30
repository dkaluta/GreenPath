/*
 * Which OpenStreetMap ways can be walked, shared by the city build
 * (scripts/pilot/build.ts) and the country build (scripts/country/build.ts).
 */

/** The `highway` values that are walkable. */
export const WALKABLE = new Set([
  "footway",
  "path",
  "pedestrian",
  "living_street",
  "residential",
  "service",
  "unclassified",
  "tertiary",
  "tertiary_link",
  "secondary",
  "secondary_link",
  "primary",
  "primary_link",
  "steps",
  "track",
  "cycleway",
  "corridor",
  "road",
]);

/** Ways that are footpaths themselves, so the pavement is the centre line. */
export const FOOTPATHS = new Set([
  "footway",
  "path",
  "pedestrian",
  "steps",
  "corridor",
  "cycleway",
  "track",
]);

/** Whether a way, by its tags, can be walked. */
export function isWalkable(tags: Record<string, string>) {
  const highway = tags.highway;
  if (!highway) return false;
  if (tags.foot === "no" || tags.foot === "use_sidepath") return false;
  if (tags.area === "yes") return false;
  const footYes = tags.foot === "yes" || tags.foot === "designated";
  if ((tags.access === "private" || tags.access === "no") && !footYes)
    return false;
  if (highway === "cycleway" && !footYes) return false;
  return WALKABLE.has(highway) || footYes;
}
