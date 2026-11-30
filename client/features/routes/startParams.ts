import type { Start } from "../places/StartPicker";

/**
 * A chosen start as /route search parameters ("&from=lat,lng&fromName=…"),
 * or nothing for the person's own location.
 */
export function startParams(start: Start | null) {
  if (!start) return "";
  return `&from=${start.lat},${start.lng}&fromName=${encodeURIComponent(start.name)}`;
}

/** The start a /route URL names, if it has a name to show. */
export function readStart(params: URLSearchParams): Start | null {
  const from = params.get("from")?.split(",").map(Number);
  if (!from || from.length !== 2 || from.some((n) => !Number.isFinite(n))) {
    return null;
  }
  const [lat, lng] = from;
  return { lat, lng, name: params.get("fromName")?.trim() || `${lat}, ${lng}` };
}
