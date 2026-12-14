import { PHOTO_CREDIT } from "@shared/schemas/contribution";
import type { Bindings } from "../env";
import { photoLinkSigner } from "./photoLinks";
import { createAdminClient } from "./supabase";

/*
 * Approved tree reports as a file for הסדנא לידע ציבורי's volunteers, who
 * keep יער עירוני דיגיטלי (Digital Urban Forest). GET /api/maintenance/export
 * serves it; see docs/08-tree-contributions.markdown.
 *
 * Only what a reviewer approved goes out, and nothing that says who reported
 * it or where they walked: no user id, no geotag, no exact time (days only,
 * Israel time), no reviewer's name. A photo goes out only when its sender
 * agreed to CC BY 4.0, as a signed link that expires (lib/photoLinks.ts)
 * to a copy with no metadata. The tree's place and
 * its מזעץ are the tree's, not the person's.
 *
 * Column names follow the national file (trees_processed: meta-tree-id,
 * location-x, location-y) where they mean the same thing; the rest say
 * plainly what they hold. The data is derived from ODbL data, so it goes out
 * under ODbL too.
 */

export const EXPORT_LICENCE =
  "ODbL 1.0. Contains information from יער עירוני דיגיטלי and OpenStreetMap, " +
  "made available under the Open Database Licence.";

/** The columns read from tree_contributions. */
const SELECT = [
  "id",
  "kind",
  "tree_code",
  "tree_id",
  "lat",
  "lng",
  "dataset_species",
  "species",
  "condition",
  "comment",
  "ai_status",
  "ai_is_tree",
  "ai_species",
  "ai_species_he",
  "ai_confidence",
  "ai_matches_dataset",
  "ai_condition",
  "duplicate_of",
  "captured_at",
  "reviewed_at",
  "photo_licence",
].join(",");

export type ExportSource = {
  id: string;
  kind: "confirm" | "update" | "new";
  tree_code: string | null;
  tree_id: string | null;
  lat: number;
  lng: number;
  dataset_species: string | null;
  species: string | null;
  condition: string | null;
  comment: string | null;
  ai_status: string;
  ai_is_tree: boolean | null;
  ai_species: string | null;
  ai_species_he: string | null;
  ai_confidence: number | null;
  ai_matches_dataset: string | null;
  ai_condition: string | null;
  duplicate_of: string | null;
  captured_at: string;
  reviewed_at: string | null;
  photo_licence: string | null;
};

/** One exported record, in the file's column order. */
export type ExportRow = {
  "meta-tree-id": string;
  "location-x": number;
  "location-y": number;
  "report-kind": string;
  "dataset-tree-id": string;
  "dataset-species": string;
  "reported-species": string;
  "reported-condition": string;
  comment: string;
  "ai-species": string;
  "ai-species-he": string;
  "ai-confidence": number | "";
  "ai-matches-dataset": string;
  "ai-condition": string;
  "photo-date": string;
  "approved-date": string;
  "greenpath-report-id": string;
  "duplicate-of": string;
  "photo-url": string;
  "photo-licence": string;
  "photo-credit": string;
  "meta-source": string;
};

export const COLUMNS: (keyof ExportRow)[] = [
  "meta-tree-id",
  "location-x",
  "location-y",
  "report-kind",
  "dataset-tree-id",
  "dataset-species",
  "reported-species",
  "reported-condition",
  "comment",
  "ai-species",
  "ai-species-he",
  "ai-confidence",
  "ai-matches-dataset",
  "ai-condition",
  "photo-date",
  "approved-date",
  "greenpath-report-id",
  "duplicate-of",
  "photo-url",
  "photo-licence",
  "photo-credit",
  "meta-source",
];

const israelDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jerusalem",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** "2026-12-14": the day in Israel, so the time of the walk is not kept. */
export function dayInIsrael(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : israelDay.format(date);
}

/** About 10 cm: as fine as a pin on a phone means anything. */
const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/**
 * `photoUrl` is the signed link, given only for a report whose photo has a
 * licence; without it the row goes out with no photo.
 */
export function toExportRow(
  source: ExportSource,
  photoUrl: string | null = null,
): ExportRow {
  const photo = photoUrl && source.photo_licence ? photoUrl : null;
  // Recognition that did not finish, or saw no tree, says nothing useful.
  const ai = source.ai_status === "done" && source.ai_is_tree !== false;
  return {
    "meta-tree-id": source.tree_code ?? "",
    "location-x": round6(source.lng),
    "location-y": round6(source.lat),
    "report-kind": source.kind,
    "dataset-tree-id": source.tree_id ?? "",
    "dataset-species": source.dataset_species ?? "",
    "reported-species": source.species ?? "",
    "reported-condition": source.condition ?? "",
    comment: source.comment ?? "",
    "ai-species": ai ? (source.ai_species ?? "") : "",
    "ai-species-he": ai ? (source.ai_species_he ?? "") : "",
    "ai-confidence":
      ai && source.ai_confidence != null
        ? Math.round(source.ai_confidence * 100) / 100
        : "",
    "ai-matches-dataset": ai ? (source.ai_matches_dataset ?? "") : "",
    "ai-condition": ai ? (source.ai_condition ?? "") : "",
    "photo-date": dayInIsrael(source.captured_at),
    "approved-date": dayInIsrael(source.reviewed_at),
    "greenpath-report-id": source.id,
    "duplicate-of": source.duplicate_of ?? "",
    "photo-url": photo ?? "",
    "photo-licence": photo ? (source.photo_licence ?? "") : "",
    "photo-credit": photo ? PHOTO_CREDIT : "",
    "meta-source": "GreenPath",
  };
}

/**
 * One CSV cell. Text that a spreadsheet would run as a formula (people type
 * the comments) gets a leading apostrophe, so opening the file is safe.
 */
function cell(value: string | number): string {
  if (typeof value === "number") return String(value);
  let text = value;
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** U+FEFF, written as a number so no editor turns it invisible. */
const BOM = String.fromCharCode(0xfeff);

/**
 * The rows as CSV, UTF-8 with a byte-order mark so Excel shows the Hebrew,
 * and CRLF line ends as RFC 4180 has them.
 */
export function toCsv(rows: ExportRow[]): string {
  const lines = [COLUMNS.join(",")];
  for (const row of rows)
    lines.push(COLUMNS.map((k) => cell(row[k])).join(","));
  return `${BOM}${lines.join("\r\n")}\r\n`;
}

/** The rows as a GeoJSON FeatureCollection of points. */
export function toGeoJson(rows: ExportRow[]) {
  return {
    type: "FeatureCollection" as const,
    licence: EXPORT_LICENCE,
    features: rows.map((row) => ({
      type: "Feature" as const,
      geometry: {
        type: "Point" as const,
        coordinates: [row["location-x"], row["location-y"]],
      },
      properties: row,
    })),
  };
}

const PAGE = 1000;

/**
 * Every approved report, oldest approval first; `since` keeps only those
 * approved from then on (an ISO date or time; a bare date is midnight UTC).
 * Photo links start at `origin`, this server's own address.
 */
export async function approvedReports(
  env: Bindings,
  { since, origin }: { since?: string; origin: string },
): Promise<ExportRow[]> {
  const db = createAdminClient(env);
  const sign = await photoLinkSigner(env, origin);
  const rows: ExportRow[] = [];
  for (let from = 0; ; from += PAGE) {
    let query = db
      .from("tree_contributions")
      .select(SELECT)
      .eq("status", "approved");
    if (since) query = query.gte("reviewed_at", since);
    const { data, error } = await query
      .order("reviewed_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1)
      .returns<ExportSource[]>();
    if (error) throw error;
    const page = data ?? [];
    for (const source of page) {
      const url = source.photo_licence ? await sign(source.id) : null;
      rows.push(toExportRow(source, url));
    }
    if (page.length < PAGE) return rows;
  }
}
