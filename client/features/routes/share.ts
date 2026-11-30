import type { Hills, LatLng, WalkTarget } from "@shared/schemas/route";
import type { Start } from "../places/StartPicker";
import { startParams } from "./startParams";

/**
 * May the route screen offer turn-by-turn ("יוצאים")? Only on a phone, and
 * only when the walk starts where the person is: navigation follows them
 * from their own location (docs/00-product.markdown).
 */
export function mayNavigate({
  phone,
  start,
  fallback,
}: {
  /** client/lib/device.ts: isMobileDevice(). */
  phone: boolean;
  /** A start chosen in the picker or given in the link (`from`). */
  start: Start | null;
  /**
   * True when the walk does not start at the person's real location (the
   * middle of Givatayim, or a rough location from their IP address).
   */
  fallback: boolean;
}): boolean {
  return phone && start === null && !fallback;
}

export type SharedWalk = {
  /** A destination, with the name the search gave it, or a free walk. */
  to?: LatLng | null;
  name?: string;
  walk?: WalkTarget | null;
  /** The chosen start, or null when the walk started at `origin`. */
  start: Start | null;
  /** Where the walk actually started, for when `start` is null. */
  origin: LatLng;
  hills: Hills;
  /** The chosen route's id ("d1"), so the link opens with it selected. */
  routeId?: string;
};

/**
 * A link that opens the same walk on /route for someone else:
 *
 *   https://…/route?to=32.0776,34.8142&name=…&from=32.0647,34.8074&route=d1
 *
 * When the walk started at the person's location, `from` is that point
 * (without a name), so the other person gets the same routes and not ones
 * from where they are. The point is rounded to about a metre.
 */
export function shareUrl(base: string, walk: SharedWalk): string {
  let query = "";
  if (walk.walk) {
    query += `walk=${walk.walk.unit}:${walk.walk.value}`;
  } else if (walk.to) {
    query += `to=${point(walk.to)}`;
    if (walk.name) query += `&name=${encodeURIComponent(walk.name)}`;
  }
  query += walk.start ? startParams(walk.start) : `&from=${point(walk.origin)}`;
  if (walk.hills !== "avoid") query += `&hills=${walk.hills}`;
  if (walk.routeId) query += `&route=${encodeURIComponent(walk.routeId)}`;
  return new URL(`/route?${query.replace(/^&/, "")}`, base).toString();
}

function point({ lat, lng }: LatLng) {
  return `${round(lat)},${round(lng)}`;
}

function round(n: number) {
  return Math.round(n * 1e5) / 1e5;
}
