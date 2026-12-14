import { describe, expect, it } from "vitest";
import {
  COLUMNS,
  dayInIsrael,
  toCsv,
  toExportRow,
  toGeoJson,
  type ExportSource,
} from "./treeExport";

/*
 * The export for הסדנא: what goes out, what never does, and that the CSV
 * opens safely in a spreadsheet.
 */

const source: ExportSource = {
  id: "c1",
  kind: "update",
  tree_code: "8G4P3QMF+MV8Q",
  tree_id: "8G4P3QMF+MV8Q",
  lat: 32.071234567,
  lng: 34.810987654,
  dataset_species: "Ficus microcarpa",
  species: "Olea europaea",
  condition: "stressed",
  comment: "Next to the bus stop",
  ai_status: "done",
  ai_is_tree: true,
  ai_species: "Olea europaea",
  ai_species_he: "זית אירופי",
  ai_confidence: 0.8765,
  ai_matches_dataset: "no",
  ai_condition: "healthy",
  duplicate_of: null,
  // 23:30 in Israel on 14 December is still the 14th there.
  captured_at: "2026-12-14T21:30:00Z",
  reviewed_at: "2026-12-15T08:00:00Z",
  photo_licence: null,
};

describe("toExportRow", () => {
  it("keeps the tree and drops the person", () => {
    const row = toExportRow(source);
    expect(row["meta-tree-id"]).toBe("8G4P3QMF+MV8Q");
    expect(row["location-x"]).toBe(34.810988);
    expect(row["location-y"]).toBe(32.071235);
    expect(row["ai-species-he"]).toBe("זית אירופי");
    expect(row["ai-confidence"]).toBe(0.88);
    expect(row["photo-date"]).toBe("2026-12-14");
    expect(row["approved-date"]).toBe("2026-12-15");
    expect(Object.keys(row)).toEqual(COLUMNS);
    const text = JSON.stringify(row);
    for (const leak of ["user_id", "photo_path", "21:30", "08:00"]) {
      expect(text).not.toContain(leak);
    }
  });

  it("leaves out recognition that did not finish or saw no tree", () => {
    for (const ai of [
      { ai_status: "failed" },
      { ai_status: "done", ai_is_tree: false },
    ]) {
      const row = toExportRow({ ...source, ...ai });
      expect(row["ai-species"]).toBe("");
      expect(row["ai-confidence"]).toBe("");
    }
  });

  it("links the photo only when its sender gave it a licence", () => {
    const url = "https://x.test/api/photos/c1?expires=1&sig=ab";
    const none = toExportRow(source, url);
    expect(none["photo-url"]).toBe("");
    expect(none["photo-credit"]).toBe("");

    const shared = toExportRow({ ...source, photo_licence: "CC-BY-4.0" }, url);
    expect(shared["photo-url"]).toBe(url);
    expect(shared["photo-licence"]).toBe("CC-BY-4.0");
    expect(shared["photo-credit"]).toBe("GreenPath contributors");
  });

  it("has no dataset tree for a new one", () => {
    const row = toExportRow({ ...source, kind: "new", tree_id: null });
    expect(row["dataset-tree-id"]).toBe("");
    expect(row["report-kind"]).toBe("new");
  });
});

describe("dayInIsrael", () => {
  it("is empty for no date or a bad one", () => {
    expect(dayInIsrael(null)).toBe("");
    expect(dayInIsrael("not a date")).toBe("");
  });
});

describe("toCsv", () => {
  it("starts with a byte-order mark and the header", () => {
    const csv = toCsv([]);
    expect(
      csv.startsWith(String.fromCharCode(0xfeff) + "meta-tree-id,location-x,"),
    ).toBe(true);
    expect(csv.endsWith("\r\n")).toBe(true);
  });

  it("quotes commas, quotes and line breaks", () => {
    const csv = toCsv([toExportRow({ ...source, comment: 'Big, "old"\nfig' })]);
    expect(csv).toContain('"Big, ""old""\nfig"');
  });

  it("stops a comment from running as a formula", () => {
    const csv = toCsv([toExportRow({ ...source, comment: '=HYPERLINK("x")' })]);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).not.toMatch(/,=HYPERLINK/);
  });
});

describe("toGeoJson", () => {
  it("is a point per report, with the licence", () => {
    const geo = toGeoJson([toExportRow(source)]);
    expect(geo.licence).toContain("ODbL");
    expect(geo.features[0].geometry.coordinates).toEqual([
      34.810988, 32.071235,
    ]);
  });
});
