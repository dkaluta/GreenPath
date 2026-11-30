import {
  latLngSchema,
  walkTargetSchema,
  type LatLng,
  type WalkTarget,
} from "@shared/schemas/route";

/*
 * Points and walk lengths in screen parameters, the same text forms as the
 * web's /route URLs: "32.07,34.81" and "minutes:30".
 */

export function parsePoint(value: unknown): LatLng | null {
  if (typeof value !== "string" || !value) return null;
  const [lat, lng] = value.split(",").map(Number);
  const result = latLngSchema.safeParse({ lat, lng });
  return result.success ? result.data : null;
}

export function pointParam(point: LatLng) {
  return `${point.lat.toFixed(6)},${point.lng.toFixed(6)}`;
}

export function parseWalk(value: unknown): WalkTarget | null {
  if (typeof value !== "string" || !value) return null;
  const [unit, amount] = value.split(":");
  const result = walkTargetSchema.safeParse({ unit, value: Number(amount) });
  return result.success ? result.data : null;
}

export function walkParam(walk: WalkTarget) {
  return `${walk.unit}:${walk.value}`;
}
