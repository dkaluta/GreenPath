import type { VerificationAnswer } from "@shared/schemas/verification";
import type { Bindings } from "../env";
import { createAdminClient } from "./supabase";
import { settle } from "./verifiedTrees";

/*
 * The trees people photographed and could not name: none of the species
 * suggested was right, they were not sure, or people disagree. The app sends
 * others to them (GET /api/trees/unidentified), until more say it is one
 * species than say anything else, or a reviewer approves a report with one.
 */

export type AnswerRow = {
  tree_id: string;
  user_id: string;
  answer: VerificationAnswer;
  species: string | null;
  created_at: string;
};

/** Pure, so it can be tested without a database. `me` is not sent back. */
export function unidentifiedTrees(
  rows: AnswerRow[],
  named: ReadonlySet<string>,
  me: string | null = null,
): string[] {
  const trees = new Map<string, Map<string, AnswerRow>>();
  for (const row of rows) {
    const people = trees.get(row.tree_id) ?? new Map<string, AnswerRow>();
    const earlier = people.get(row.user_id);
    if (!earlier || earlier.created_at < row.created_at)
      people.set(row.user_id, row);
    trees.set(row.tree_id, people);
  }
  return [...trees]
    .filter(([id, people]) => {
      if (named.has(id) || (me && people.has(me))) return false;
      const { count, species } = settle(people.values());
      const photographed = count.same + count.different + count.not_sure;
      return !species && photographed > count.no_tree;
    })
    .map(([id]) => id);
}

const LIMIT = 5000;
/** Ids in one query's address. */
const CHUNK = 100;

/** The ids of the ones in a box. Throws. */
export async function findUnidentified(
  env: Bindings,
  [west, south, east, north]: [number, number, number, number],
  me: string | null,
): Promise<string[]> {
  const db = createAdminClient(env);
  const { data, error } = await db
    .from("tree_verifications")
    .select("tree_id, user_id, answer, species, created_at")
    .not("tree_id", "is", null)
    .gte("lng", west)
    .lte("lng", east)
    .gte("lat", south)
    .lte("lat", north)
    .order("created_at", { ascending: false })
    .limit(LIMIT)
    .returns<AnswerRow[]>();
  if (error) throw error;
  const open = unidentifiedTrees(data ?? [], new Set(), me);

  const named = new Set<string>();
  for (let i = 0; i < open.length; i += CHUNK) {
    const reports = await db
      .from("tree_contributions")
      .select("tree_id, species, ai_species, dataset_species")
      .eq("status", "approved")
      .in("tree_id", open.slice(i, i + CHUNK))
      .returns<
        {
          tree_id: string;
          species: string | null;
          ai_species: string | null;
          dataset_species: string | null;
        }[]
      >();
    if (reports.error) throw reports.error;
    for (const row of reports.data ?? [])
      if (row.species ?? row.ai_species ?? row.dataset_species)
        named.add(row.tree_id);
  }
  return open.filter((id) => !named.has(id));
}
