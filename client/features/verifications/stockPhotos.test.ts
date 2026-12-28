import { describe, expect, it } from "vitest";
import data from "./stockPhotos.json";
import { stockPhotos } from "./stockPhotos";

const files = Object.keys(
  import.meta.glob("../../public/trees/*.webp", { query: "?url" }),
);

describe("stockPhotos", () => {
  it("finds a species however it is written, and by its older name", () => {
    expect(stockPhotos("Olea Europaea").whole?.src).toBe(
      "/trees/olea-europaea-whole.webp",
    );
    expect(stockPhotos("Prunus amygdalus")).toEqual(
      stockPhotos("Prunus dulcis"),
    );
  });

  it("does not stand one species in for another of its genus", () => {
    expect(stockPhotos("Ficus sycomorus")).toEqual({});
    expect(stockPhotos("Ficus")).toEqual({});
    expect(stockPhotos("")).toEqual({});
  });

  it("has a file, a photographer, a licence and a source for each", () => {
    for (const species of Object.keys(data)) {
      for (const photo of Object.values(stockPhotos(species))) {
        expect(files).toContain(`../../public${photo.src}`);
        expect(photo.author).toBeTruthy();
        expect(photo.licence).toMatch(/^CC(0| BY(-SA)? 4\.0)$/);
        expect(photo.source).toMatch(
          /^https:\/\/www\.inaturalist\.org\/observations\/\d+$/,
        );
      }
    }
  });
});
