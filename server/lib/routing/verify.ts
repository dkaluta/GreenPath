import { challengeOfMonth, countsForChallenge } from "@shared/challenges";
import type { Route } from "@shared/schemas/route";
import type { Bindings } from "../../env";
import { createAdminClient } from "../supabase";
import type { TreeIndex } from "./trees";

/*
 * Trees a free walk passes that are still waiting to be checked, for
 * מסלול הגילוי (see pickDiscovery in ./router.ts).
 *
 * "Waiting" is for everyone, not per person: a tree waits until anybody
 * gives it a settled answer (same, different or no tree; "not sure" leaves
 * it waiting). The routes API is public and its answers are cached by
 * place, and the point of the discovery walk is to fill the gaps in the
 * map, so a tree someone else has checked is no longer a gap.
 */

/** Answers that settle a tree. "not_sure" does not. */
export const SETTLED_ANSWERS = ["same", "different", "no_tree"] as const;

/** Of the given tree ids, the ones somebody has settled. */
export type CheckedTrees = (ids: string[]) => Promise<Set<string>>;

/** Tree ids per query, to keep the request URL short. */
const CHUNK = 150;

/** CheckedTrees from the tree_verifications table. */
export function checkedTreesIn(env: Bindings): CheckedTrees {
  return async (ids) => {
    const checked = new Set<string>();
    if (ids.length === 0) return checked;
    const db = createAdminClient(env);
    for (let i = 0; i < ids.length; i += CHUNK) {
      const { data, error } = await db
        .from("tree_verifications")
        .select("tree_id")
        .in("tree_id", ids.slice(i, i + CHUNK))
        .in("answer", SETTLED_ANSWERS);
      if (error) throw error;
      for (const row of data) if (row.tree_id) checked.add(row.tree_id);
    }
    return checked;
  };
}

/** The challenge of the month, by the calendar in Israel. */
export function challengeNow(now = new Date()) {
  const month = Number(
    new Intl.DateTimeFormat("en", {
      timeZone: "Asia/Jerusalem",
      month: "numeric",
    }).format(now),
  );
  return challengeOfMonth(month - 1);
}

/**
 * Sets treesToVerify and treesForChallenge on each route. When the
 * verifications cannot be read, the routes come back unchanged, without
 * the counts, and the choice screen words them as before.
 */
export async function addTreesToVerify(
  routes: Route[],
  trees: Pick<TreeIndex, "checkableNear">,
  checkedTrees: CheckedTrees,
  challenge: { species: string } = challengeNow(),
): Promise<Route[]> {
  const near = routes.map((route) => trees.checkableNear(route));
  const ids = [...new Set(near.flat().map((tree) => tree.id))];
  let checked: Set<string>;
  try {
    checked = await checkedTrees(ids);
  } catch (error) {
    console.error("reading tree verifications failed:", error);
    return routes;
  }
  return routes.map((route, i) => {
    const waiting = near[i].filter((tree) => !checked.has(tree.id));
    return {
      ...route,
      treesToVerify: waiting.length,
      treesForChallenge: waiting.filter((tree) =>
        countsForChallenge(challenge, tree.species),
      ).length,
    };
  });
}
