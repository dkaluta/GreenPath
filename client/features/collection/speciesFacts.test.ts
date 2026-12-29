import { describe, expect, it } from "vitest";
import { CATALOGUE } from "./catalogue";
import { speciesFacts } from "./speciesFacts";
import { speciesInfo } from "./speciesInfo";

describe("the tree page's facts", () => {
  it("cover every species in the catalogue, with words to match", () => {
    for (const { scientific } of CATALOGUE) {
      const facts = speciesFacts(scientific);
      const info = speciesInfo(scientific);
      expect(facts, scientific).not.toBeNull();
      expect(info, scientific).not.toBeNull();
      // Months drawn always have a sentence that says them.
      if (facts!.bloom.length) expect(info!.bloom, scientific).toBeTruthy();
      for (const month of facts!.bloom) {
        expect(month).toBeGreaterThanOrEqual(1);
        expect(month).toBeLessThanOrEqual(12);
      }
    }
  });

  it("belong to the species, not to its genus", () => {
    expect(speciesFacts("Prunus armeniaca")).toBeNull();
    expect(speciesInfo("Prunus armeniaca")).toBeNull();
    // As the tree data writes it.
    expect(speciesFacts("Jacaranda Mimosifolia")?.bloom).toEqual([4, 5]);
    expect(speciesFacts("Ficus nitida")).toBe(speciesFacts("Ficus microcarpa"));
  });
});
