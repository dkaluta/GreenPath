import { z } from "zod";
import { latLngSchema } from "./route";

/*
 * Roughly where the person is, from their IP address, as GET /api/where
 * answers it: what Cloudflare tells the Worker about each request
 * (request.cf). City-level at best: mobile carriers and VPNs often place
 * people far from where they are. The app uses it only until the browser
 * gives a real location, to open the map nearby rather than in Givatayim,
 * and says so when a walk starts there. Nothing is stored.
 */

export const whereResponseSchema = z.object({
  /** Null when there is no guess, or it is outside Israel. */
  point: latLngSchema.nullable(),
  /** The city's name as Cloudflare gives it, in English; null if unknown. */
  city: z.string().nullable(),
});

export type WhereResponse = z.infer<typeof whereResponseSchema>;

/** Israel and the West Bank's bounding box: a guess outside it is dropped. */
export const ISRAEL_BOUNDS = {
  south: 29.4,
  north: 33.4,
  west: 34.2,
  east: 35.95,
} as const;

export function inIsraelBounds({ lat, lng }: { lat: number; lng: number }) {
  const b = ISRAEL_BOUNDS;
  return lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east;
}
