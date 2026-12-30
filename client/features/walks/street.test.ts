import { describe, expect, it } from "vitest";
import { STRINGS } from "../../lib/i18n/strings";
import { streetLine, streetPath } from "./street";

const t = STRINGS.he;
const code = "8G4P3RC6+MRWX";

describe("streetPath", () => {
  it("asks about the last tree whose place is known", () => {
    const path = streetPath([{ treeId: code }, { treeId: null }], "he");
    const query = new URL(path!, "https://x").searchParams;
    expect(Number(query.get("lat"))).toBeCloseTo(32.0717, 2);
    expect(query.get("lang")).toBe("he");
  });

  it("asks nothing with no such tree", () => {
    expect(streetPath([{ treeId: null }, { tree_id: "?" }], "he")).toBeNull();
  });
});

describe("streetLine", () => {
  const line = (street: string | null, share: number) =>
    streetLine({ street, trees: 20, share }, "he", t)?.join("");

  it("says how much of the street is checked", () => {
    expect(line("הנביאים", 0.8)).toContain("רח׳ הנביאים");
    expect(line("הנביאים", 0.8)).toContain("80%");
  });

  it("does not call an avenue a street", () => {
    expect(line("שדרות ירושלים", 0.8)).not.toContain("רח׳");
  });

  it("is quiet with no street or under one percent", () => {
    expect(line(null, 0.8)).toBeUndefined();
    expect(line("הנביאים", 0.004)).toBeUndefined();
  });
});
