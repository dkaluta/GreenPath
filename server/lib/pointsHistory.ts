import { CONFIRMED_POINTS, sumParts } from "@shared/points";
import type { AwardPart, PointLoss, PointsEntry } from "@shared/schemas/points";

/*
 * Where somebody's points came from, and went: their own checks, reports,
 * walks and photos, each with the point_events it earned, and the points
 * taken off since (point_losses). Pure, so it can be tested without a
 * database; routes/collection.ts loads the rows, only the caller's own.
 */

export type EventRow = {
  id: string;
  kind: string;
  points: number;
  parts: AwardPart[] | null;
  rare: boolean;
  created_at: string;
  verification_id: string | null;
  contribution_id: string | null;
  report_id: string | null;
  walk_id: string | null;
};
export type CheckRow = {
  id: string;
  species: string | null;
  street: string | null;
  answer: string;
  tree_photo_path: string | null;
  created_at: string;
};
export type PhotographedRow = {
  id: string;
  kind: "confirm" | "update" | "new";
  status: string;
  dataset_species: string | null;
  ai_species: string | null;
  photo_path: string;
  created_at: string;
};
export type LossRow = {
  id: string;
  points: number;
  reason: PointLoss;
  created_at: string;
};

type Entry = Omit<PointsEntry, "photo_url">;

/** The latest things shown. */
export const HISTORY_LIMIT = 200;

export const isClaim = (kind: string): kind is keyof typeof CONFIRMED_POINTS =>
  kind in CONFIRMED_POINTS;

const sourceOf = (event: EventRow) =>
  event.verification_id ??
  event.contribution_id ??
  event.report_id ??
  event.walk_id ??
  event.id;

export function buildHistory({
  events,
  checks,
  photographed,
  losses,
  open,
}: {
  events: EventRow[];
  checks: CheckRow[];
  photographed: PhotographedRow[];
  losses: LossRow[];
  /** Reports (event ids) that somebody else can still confirm. */
  open: Set<string>;
}): Entry[] {
  const earned = new Map<string, EventRow[]>();
  for (const event of events) {
    const key = sourceOf(event);
    earned.set(key, [...(earned.get(key) ?? []), event]);
  }

  const entry = (
    id: string,
    about: Pick<Entry, "kind" | "at"> & Partial<Entry>,
  ): Entry => {
    const all = earned.get(id) ?? [];
    earned.delete(id);
    const confirmed = all
      .filter((event) => event.kind === "confirmed")
      .reduce((sum, event) => sum + event.points, 0);
    const first = all.find((event) => event.kind !== "confirmed");
    const parts = first?.parts ?? [];
    // The box is in the sum, not among the parts.
    const box =
      first && parts.length ? first.points - sumParts(parts, first.rare) : 0;
    return {
      id,
      species: null,
      street: null,
      points: (first?.points ?? 0) + confirmed,
      parts,
      rare: first?.rare ?? false,
      box: box > 0 ? box : null,
      confirmed,
      later:
        first && !confirmed && isClaim(first.kind) && open.has(first.id)
          ? CONFIRMED_POINTS[first.kind] * (first.rare ? 2 : 1)
          : 0,
      loss: null,
      photo_path: null,
      ...about,
    };
  };

  const entries = [
    ...checks.map((row) =>
      entry(row.id, {
        kind: row.answer === "no_tree" ? "no_tree" : "check",
        at: row.created_at,
        species: row.species,
        street: row.street,
        photo_path: row.tree_photo_path,
      }),
    ),
    ...photographed.map((row) =>
      entry(row.id, {
        kind: row.kind === "new" ? "new_tree" : "check",
        at: row.created_at,
        species: row.kind === "confirm" ? row.dataset_species : row.ai_species,
        photo_path: row.photo_path,
      }),
    ),
  ];
  // What is left was earned with a walk or a report, or carried over.
  for (const [id, all] of [...earned]) {
    const first = all.find((event) => event.kind !== "confirmed") ?? all[0];
    entries.push(
      entry(id, {
        kind: (first.kind === "confirmed"
          ? "new_tree"
          : first.kind) as Entry["kind"],
        at: first.created_at,
      }),
    );
  }
  for (const loss of losses)
    entries.push(
      entry(loss.id, {
        kind: "lost",
        at: loss.created_at,
        points: loss.points,
        loss: loss.reason,
      }),
    );

  return entries
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, HISTORY_LIMIT);
}
