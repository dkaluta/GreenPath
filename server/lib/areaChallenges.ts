import {
  AREA_MAPPED_SHARE,
  AREA_MIN_TREES,
  SECOND_LOOK_DAYS,
  SECOND_LOOK_GOAL,
  VARIETY_GOAL,
  type AreaChallenge,
  type AreaChallenges,
} from "@shared/schemas/areaChallenge";
import { SETTLED_ANSWERS } from "./routing/verify";

/*
 * The challenges of an area that is already mapped (shared/schemas/
 * areaChallenge.ts), worked out from the trees around a point and their
 * checks. No database here: server/routes/challenges.ts reads them.
 *
 * "This month" is by the calendar in Israel, as the challenge of the
 * month is (challengeNow in ./routing/verify.ts).
 */

export type AreaTree = { id: string; genus: string | null };
export type AreaCheck = {
  tree_id: string;
  user_id: string;
  answer: string;
  created_at: string;
};

const DAY_MS = 86_400_000;
const settled = new Set<string>(SETTLED_ANSWERS);

const yearMonth = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jerusalem",
  year: "numeric",
  month: "2-digit",
});

const genusOf = (tree: AreaTree) =>
  tree.genus?.trim().split(/\s+/)[0]?.toLowerCase() || null;

export function areaChallenges(
  trees: AreaTree[],
  checks: AreaCheck[],
  userId: string,
  now = new Date(),
): AreaChallenges {
  const inArea = new Map(trees.map((tree) => [tree.id, tree]));
  const byTree = new Map<string, AreaCheck[]>();
  for (const check of checks) {
    if (!inArea.has(check.tree_id) || !settled.has(check.answer)) continue;
    const list = byTree.get(check.tree_id) ?? [];
    list.push(check);
    byTree.set(check.tree_id, list);
  }

  const share = trees.length > 0 ? byTree.size / trees.length : 0;
  const mapped = trees.length >= AREA_MIN_TREES && share >= AREA_MAPPED_SHARE;
  const base = { trees: trees.length, share, mapped };
  if (!mapped) return { ...base, challenges: [] };

  const month = yearMonth.format(now);
  const thisMonth = (check: AreaCheck) =>
    yearMonth.format(new Date(check.created_at)) === month;
  const time = (check: AreaCheck) => Date.parse(check.created_at);
  const stale = SECOND_LOOK_DAYS * DAY_MS;

  // A second look: a tree the person checked this month whose check
  // before that, by anybody, was a season old.
  let lookedAgain = 0;
  let waiting = 0;
  const kindsChecked = new Set<string>();
  for (const [treeId, list] of byTree) {
    const mine = list.filter((c) => c.user_id === userId && thisMonth(c));
    const again = mine.some((m) =>
      list.some((c) => c !== m && time(c) <= time(m) - stale),
    );
    if (again) lookedAgain += 1;
    else if (Math.max(...list.map(time)) <= now.getTime() - stale) waiting += 1;
    const genus = genusOf(inArea.get(treeId)!);
    if (genus && mine.length > 0) kindsChecked.add(genus);
  }

  const kinds = new Set(trees.map(genusOf).filter(Boolean));
  const challenges: AreaChallenge[] = [];
  const lookGoal = Math.min(SECOND_LOOK_GOAL, lookedAgain + waiting);
  if (lookGoal > 0)
    challenges.push({
      key: "secondLook",
      goal: lookGoal,
      done: Math.min(lookGoal, lookedAgain),
    });
  const varietyGoal = Math.min(VARIETY_GOAL, kinds.size);
  if (varietyGoal >= 2)
    challenges.push({
      key: "variety",
      goal: varietyGoal,
      done: Math.min(varietyGoal, kindsChecked.size),
    });
  return { ...base, challenges };
}
