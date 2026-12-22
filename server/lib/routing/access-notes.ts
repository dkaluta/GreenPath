import { accessPoints, type AccessPoint } from "@shared/schemas/access";
import type { Bindings } from "../../env";
import { createAdminClient } from "../supabase";

/*
 * The access phrases in a box, from tree_access_notes, for step-free routes
 * (./access.ts). The Worker reads them; the routing service, which has no
 * database, is sent the confirmed ones with the request.
 */

/** Rows read for one walk: far more than a walk's box holds. */
const MAX_ROWS = 2000;

export type AccessNotesIn = (
  bbox: [number, number, number, number],
) => Promise<AccessPoint[]>;

/** AccessNotesIn from the tree_access_notes table. */
export function accessNotesIn(env: Bindings): AccessNotesIn {
  return async ([west, south, east, north]) => {
    const db = createAdminClient(env);
    const { data, error } = await db
      .from("tree_access_notes")
      .select("tree_id, lat, lng, phrase, created_at")
      .gte("lat", south)
      .lte("lat", north)
      .gte("lng", west)
      .lte("lng", east)
      .limit(MAX_ROWS)
      .returns<
        {
          tree_id: string;
          lat: number;
          lng: number;
          phrase: string;
          created_at: string;
        }[]
      >();
    if (error) throw error;
    return accessPoints(data);
  };
}
