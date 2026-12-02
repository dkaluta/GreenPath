import {
  routeRequestSchema,
  type LatLng,
  type RouteRequest,
} from "@shared/schemas/route";

/*
 * A shared walk's link (client/features/routes/share.ts makes them):
 *
 *   /route?to=31.78,35.22&name=…&from=31.77,35.19&hills=…&route=d1
 *   /route?walk=minutes:30&from=…
 *
 * read back into the routing request it stands for, and the words of its
 * link preview. The page's language is Hebrew (client/index.html), so the
 * preview is too.
 */

export type SharedWalk = {
  request: RouteRequest;
  /** The route the sharer had chosen ("d1"). */
  routeId?: string;
  /** The destination's name, as the search gave it. */
  name?: string;
};

function point(value: string | null): LatLng | null {
  const parts = value?.split(",").map(Number);
  if (!parts || parts.length !== 2 || parts.some((n) => !Number.isFinite(n)))
    return null;
  return { lat: parts[0], lng: parts[1] };
}

/** The walk a link stands for, or null when it names no start. */
export function readSharedWalk(params: URLSearchParams): SharedWalk | null {
  const from = point(params.get("from"));
  if (!from) return null;
  const hills = params.get("hills") ?? undefined;
  const walk = params.get("walk")?.split(":");
  const to = point(params.get("to"));
  const raw = walk
    ? {
        kind: "free",
        from,
        target: { unit: walk[0], value: Number(walk[1]) },
        hills,
      }
    : to
      ? { kind: "destination", from, to, hills }
      : null;
  const parsed = routeRequestSchema.safeParse(raw);
  if (!parsed.success) return null;
  return {
    request: parsed.data,
    routeId: params.get("route") ?? undefined,
    name: params.get("name")?.trim() || undefined,
  };
}

const UNITS = { minutes: "דקות", meters: "מטר", steps: "צעדים" } as const;

/** The preview's title and description, from the link alone. */
export function previewText(params: URLSearchParams) {
  const walk = params.get("walk")?.split(":");
  const name = params.get("name")?.trim();
  const unit = walk?.[0] as keyof typeof UNITS | undefined;
  const title =
    walk && unit && UNITS[unit] && Number(walk[1]) > 0
      ? `סיבוב מוצל של ${Number(walk[1])} ${UNITS[unit]}`
      : name
        ? `הליכה בצל אל ${name}`
        : "הליכה בצל";
  return {
    title: `${title} · המסלול הירוק`,
    description: "הדרך המוצלת ביותר ברגל, לפי העצים שלאורך הרחוב.",
  };
}
