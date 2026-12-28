import { treeCode, treeCodeCentre } from "@shared/treeCode";
import { describe, expect, it } from "vitest";
import {
  secondedTrees,
  verifiedTrees,
  type ApprovedRow,
  type CheckRow,
} from "./verifiedTrees";

const TREE = "8G4P3QMF+MV8Q";

const check = (
  user_id: string,
  answer: CheckRow["answer"],
  more: Partial<CheckRow> = {},
): CheckRow => ({
  user_id,
  tree_id: TREE,
  lat: 1,
  lng: 1,
  species: "Olea europaea",
  answer,
  created_at: "2026-12-10T23:30:00Z",
  ...more,
});

const report = (more: Partial<ApprovedRow> = {}): ApprovedRow => ({
  kind: "new",
  tree_code: "8G4P3QMF+MV8Q",
  tree_id: null,
  lat: 32.08,
  lng: 34.77,
  dataset_species: null,
  species: null,
  ai_species: "Ficus microcarpa",
  condition: "healthy",
  captured_at: "2026-12-12T08:00:00Z",
  ...more,
});

describe("treeCodeCentre", () => {
  it("undoes treeCode", () => {
    const at = treeCodeCentre(TREE)!;
    expect(treeCode(at.lat, at.lng)).toBe(TREE);
    expect(at.lat).toBeCloseTo(32.084, 2);
    expect(treeCodeCentre("T1")).toBeNull();
  });
});

describe("verifiedTrees", () => {
  it("puts a tree where its code says, with people counted once", () => {
    const { features } = verifiedTrees(
      [
        check("a", "different", { created_at: "2026-12-01T10:00:00Z" }),
        check("a", "same"),
        check("b", "same"),
        check("c", "not_sure"),
      ],
      [],
    );
    expect(features).toHaveLength(1);
    const [tree] = features;
    expect(tree.geometry.coordinates[1]).toBeCloseTo(32.084, 2);
    expect(tree.properties).toMatchObject({
      "meta-tree-id": TREE,
      species: "Olea europaea",
      "verified-by": "walkers",
      "new-tree": false,
      "people-same": 2,
      "people-different": 0,
      "people-not-sure": 1,
      "first-checked": "2026-12-01",
      // The day in Israel, not in UTC.
      "last-checked": "2026-12-11",
    });
  });

  it("keeps a tree nobody could name, with no species", () => {
    const disagreed = [check("a", "same"), check("b", "different")];
    const noneFits = [check("a", "different", { species: null })];
    for (const checks of [disagreed, noneFits])
      expect(verifiedTrees(checks, []).features[0].properties).toMatchObject({
        species: "",
        finding: "confirmed",
      });
    // Once somebody names it, "none of these" does not count against that.
    expect(
      verifiedTrees([...noneFits, check("b", "same")], []).features[0]
        .properties.species,
    ).toBe("Olea europaea");
  });

  it("says what the national data lacked", () => {
    const finding = (recorded: string) =>
      verifiedTrees([check("a", "same")], [], new Map([[TREE, recorded]]))
        .features[0].properties.finding;
    expect(finding("")).toBe("identified");
    expect(finding("Olea")).toBe("identified");
    expect(finding("Olea europaea")).toBe("confirmed");
    expect(verifiedTrees([], [report()]).features[0].properties).toMatchObject({
      finding: "new",
      "dataset-species": null,
    });
  });

  it("counts a new tree once a second person reports it", () => {
    const row = (id: string, user_id: string, more = {}) => ({
      ...report(),
      id,
      user_id,
      duplicate_of: null as string | null,
      status: "pending",
      ai_is_tree: true,
      ...more,
    });
    const first = row("1", "a");
    const twin = (user: string, more = {}) =>
      row("2", user, { duplicate_of: "1", ...more });
    expect(secondedTrees([first])).toEqual([]);
    expect(secondedTrees([first, twin("a")])).toEqual([]);
    // The approved one is in the file already.
    expect(secondedTrees([first, twin("b", { status: "approved" })])).toEqual(
      [],
    );
    const [seconded] = secondedTrees([first, twin("b")]);
    expect(JSON.stringify(seconded)).not.toContain("user_id");
    expect(verifiedTrees([], [seconded]).features[0].properties).toMatchObject({
      finding: "new",
      "verified-by": "walkers",
    });
  });

  it("leaves out trees that are gone, and ones nobody was sure of", () => {
    expect(verifiedTrees([check("a", "no_tree")], []).features).toEqual([]);
    expect(verifiedTrees([check("a", "not_sure")], []).features).toEqual([]);
  });

  it("takes a reviewer's approval over the walkers", () => {
    const { features } = verifiedTrees([check("a", "different")], [report()]);
    expect(features[0].properties).toMatchObject({
      species: "Ficus microcarpa",
      "verified-by": "reviewer",
      "new-tree": true,
      condition: "healthy",
    });
  });

  it("never says who checked, or at what time", () => {
    const text = JSON.stringify(
      verifiedTrees([check("person-a", "same")], [report()]),
    );
    expect(text).not.toContain("person-a");
    expect(text).not.toMatch(/T\d\d:\d\d/);
  });
});
