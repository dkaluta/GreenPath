import { describe, expect, it } from "vitest";
import { isLeafOff, leafLoss } from "./deciduous";

describe("leafLoss", () => {
  it("knows the bare street trees by Latin name", () => {
    expect(leafLoss("Platanus x acerifolia", null)).toBe(1);
    expect(leafLoss("Melia Azedarach", null)).toBe(1);
    expect(leafLoss("Jacaranda Mimosifolia", null)).toBe(1);
    expect(leafLoss("Prunus dulcis", null)).toBe(1);
    expect(leafLoss("Tipuana Tipu", null)).toBe(0.5);
  });

  it("tells a fig from the evergreen ficus", () => {
    expect(leafLoss("Ficus carica", null)).toBe(1);
    expect(leafLoss("Ficus microcarpa", null)).toBe(0);
  });

  it("falls back to the genus, then the Hebrew name", () => {
    expect(leafLoss(null, null, "Platanus")).toBe(1);
    expect(leafLoss(null, "סיגלון עלה-מימוזה")).toBe(1);
    expect(leafLoss(null, "ברכיכיטון אדרי")).toBe(0.5);
    expect(leafLoss(null, "דולב מזרחי")).toBe(1);
  });

  it("is 0 for evergreens and unknown trees", () => {
    expect(leafLoss("Olea Europaea", "זית אירופי")).toBe(0);
    expect(leafLoss(null, null, null)).toBe(0);
  });
});

describe("isLeafOff", () => {
  it("is December to March, in Israel's time", () => {
    expect(isLeafOff(new Date("2026-11-29T12:00:00Z"))).toBe(false);
    expect(isLeafOff(new Date("2026-12-15T12:00:00Z"))).toBe(true);
    expect(isLeafOff(new Date("2027-03-31T12:00:00Z"))).toBe(true);
    expect(isLeafOff(new Date("2027-04-02T12:00:00Z"))).toBe(false);
    // 23:30 UTC on 30 November is already 1 December in Israel.
    expect(isLeafOff(new Date("2026-11-30T23:30:00Z"))).toBe(true);
  });
});
