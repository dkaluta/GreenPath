import { describe, expect, it } from "vitest";
import givatayim from "../../data/givatayim-graph.json?raw";
import { Graph, type RawGraph } from "./graph";
import { decodeGraph, encodeGraph } from "./packed";
import { freeWalk, routeToDestination } from "./router";

const raw = JSON.parse(givatayim) as RawGraph;

describe("the packed graph", () => {
  it("reads back the same arrays it was given", () => {
    const decoded = decodeGraph(encodeGraph(raw));
    expect(decoded.area).toBe(raw.area);
    expect(decoded.bbox).toEqual(raw.bbox);
    expect(decoded.origin).toEqual(raw.origin);
    expect(Array.from(decoded.nodes)).toEqual(raw.nodes);
    expect(Array.from(decoded.edges)).toEqual(raw.edges);
    expect(decoded.elevation && Array.from(decoded.elevation)).toEqual(
      raw.elevation,
    );
  });

  it("is smaller than the JSON", () => {
    expect(encodeGraph(raw).byteLength).toBeLessThan(givatayim.length);
  });

  it("keeps the building shadows per hour", () => {
    expect(raw.sun).toBeDefined();
    const decoded = decodeGraph(encodeGraph(raw));
    expect(decoded.sun?.hours).toEqual(raw.sun!.hours);
    expect(decoded.sun?.day).toBe(raw.sun!.day);
    expect(Array.from(decoded.sun!.shade)).toEqual(raw.sun!.shade);
    const noSun = decodeGraph(encodeGraph({ ...raw, sun: undefined }));
    expect(noSun.sun).toBeUndefined();
    expect(Array.from(noSun.edges)).toEqual(raw.edges);
  });

  it("keeps a graph without heights flat", () => {
    const flat = { ...raw, elevation: undefined };
    const decoded = decodeGraph(encodeGraph(flat));
    expect(decoded.elevation).toBeUndefined();
    expect(new Graph(decoded).elevation.every((h) => h === 0)).toBe(true);
  });

  it("finds the same routes as the JSON graph", () => {
    const fromJson = new Graph(raw);
    const fromPacked = new Graph(decodeGraph(encodeGraph(raw)));
    const from = { lat: 32.0712, lng: 34.8105 };
    const to = { lat: 32.0655, lng: 34.8031 };
    expect(routeToDestination(fromPacked, from, to)).toEqual(
      routeToDestination(fromJson, from, to),
    );
    const target = { unit: "minutes", value: 30 } as const;
    expect(freeWalk(fromPacked, from, target)).toEqual(
      freeWalk(fromJson, from, target),
    );
    const morning = new Date("2026-07-15T05:00:00Z");
    expect(fromPacked.shadeAt(morning)).toEqual(fromJson.shadeAt(morning));
  });

  it("reads bytes that do not start on a 4-byte boundary", () => {
    const packed = encodeGraph(raw);
    const shifted = new Uint8Array(packed.byteLength + 1);
    shifted.set(packed, 1);
    const decoded = decodeGraph(shifted.subarray(1));
    expect(Array.from(decoded.edges)).toEqual(raw.edges);
  });

  it("refuses other files and cut-short ones", () => {
    expect(() =>
      decodeGraph(new TextEncoder().encode("{}  not a graph")),
    ).toThrow("Not a packed GreenPath graph");
    const packed = encodeGraph(raw);
    expect(() =>
      decodeGraph(packed.subarray(0, packed.byteLength - 4)),
    ).toThrow("cut short");
  });
});
