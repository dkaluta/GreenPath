import { describe, expect, it } from "vitest";
import type { Tile } from "./preview/routeMap";
import { streetIn, streetTile } from "./street";

const AT = { lat: 32.0726, lng: 34.8126 };
const M = 1 / 111_320;
const id = streetTile(AT);

/** Where a point is inside its tile, in the tile's units. */
function inTile({ lat, lng }: typeof AT) {
  const n = 2 ** id.z;
  const sin = Math.sin((lat * Math.PI) / 180);
  return {
    x: (((lng + 180) / 360) * n - id.x) * 4096,
    y:
      ((0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * n - id.y) *
      4096,
  };
}

/** A tile with streets that run east to west, `north` metres off the point. */
function tileOf(streets: { name: string; north: number }[]): Tile {
  const layer = {
    extent: 4096,
    length: streets.length,
    feature: (i: number) => ({
      type: 2,
      properties: { name: streets[i]!.name, "name:en": "Street " + i },
      loadGeometry: () => [
        [-0.002, 0.002].map((east) =>
          inTile({ lat: AT.lat + streets[i]!.north * M, lng: AT.lng + east }),
        ),
      ],
    }),
  };
  return { ...id, layers: { transportation_name: layer } } as unknown as Tile;
}

describe("streetIn", () => {
  it("takes the nearest named street, and the trees along it", () => {
    const street = streetIn(
      tileOf([
        { name: "רחוקה", north: 35 },
        { name: "קרובה", north: 8 },
      ]),
      AT,
    );
    expect(street?.names).toEqual({ name: "קרובה", "name:en": "Street 1" });
    expect(street?.has(AT)).toBe(true);
    expect(street?.has({ ...AT, lat: AT.lat + 60 * M })).toBe(false);
  });

  it("has none when every street is too far", () => {
    expect(streetIn(tileOf([{ name: "רחוקה", north: 80 }]), AT)).toBeNull();
    expect(streetIn({ ...id, layers: {} }, AT)).toBeNull();
  });
});
