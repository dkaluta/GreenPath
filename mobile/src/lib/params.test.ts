import { describe, expect, it } from "vitest";
import { parsePoint, parseWalk, pointParam, walkParam } from "./params";

describe("screen parameters", () => {
  it("reads and writes points", () => {
    expect(parsePoint("32.0647,34.8074")).toEqual({
      lat: 32.0647,
      lng: 34.8074,
    });
    expect(parsePoint(pointParam({ lat: 32.1, lng: 34.8 }))).toEqual({
      lat: 32.1,
      lng: 34.8,
    });
    expect(parsePoint("95,10")).toBeNull();
    expect(parsePoint(undefined)).toBeNull();
  });

  it("reads walk lengths within the limits", () => {
    expect(parseWalk("minutes:30")).toEqual({ unit: "minutes", value: 30 });
    expect(parseWalk(walkParam({ unit: "steps", value: 3000 }))).toEqual({
      unit: "steps",
      value: 3000,
    });
    expect(parseWalk("minutes:500")).toBeNull();
    expect(parseWalk("hours:1")).toBeNull();
  });
});
