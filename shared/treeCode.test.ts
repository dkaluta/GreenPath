import { describe, expect, it } from "vitest";
import { TREE_CODE_PATTERN, treeCode, treeCodeUrl } from "./treeCode";

describe("treeCode", () => {
  it("matches Open Location Code's own 12-character test cases", () => {
    // google/open-location-code test_data/encoding.csv
    expect(treeCode(58.5932701, 172.4650093)).toBe("9VCJHFV8+822V");
    expect(treeCode(-55.574, -70.061)).toBe("37PFCWGQ+CJ22");
    expect(treeCode(16.179, 150.075)).toBe("7R8G53HG+J222");
  });

  it('gives a יע"ד tree its own id back', () => {
    // From the dataset in Givatayim.
    expect(treeCode(32.068009, 34.808595)).toBe("8G4P3R95+6C56");
  });

  it("writes codes the database and its pages take", () => {
    const code = treeCode(32.08417, 34.77472);
    expect(code).toMatch(TREE_CODE_PATTERN);
    expect(code.startsWith("8G4P3QMF+MV")).toBe(true);
    expect(treeCodeUrl("8G4P3QMF+MV8Q")).toBe(
      "https://app.digital-forest.org.il/trees/8G4P3QMF%2BMV8Q",
    );
  });
});
