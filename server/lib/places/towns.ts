import type { CityRef } from "@shared/schemas/city";

/*
 * The towns' outlines (municipal boundaries from OpenStreetMap, simplified
 * to about 20 m), for naming the town a route starts in. Written by
 * `npm run country:places` as towns.json; the routing service loads it.
 */

export type TownsFile = {
  version: number;
  built: string;
  towns: {
    id: string;
    name: CityRef["name"];
    /** Rings of [lng, lat]: outer rings and holes, even-odd. */
    polygon: [number, number][][];
  }[];
};

export class TownIndex {
  private readonly towns: (TownsFile["towns"][number] & {
    box: [number, number, number, number];
  })[];

  constructor(file: TownsFile) {
    this.towns = file.towns.map((town) => {
      const points = town.polygon.flat();
      return {
        ...town,
        box: [
          Math.min(...points.map((p) => p[0])),
          Math.min(...points.map((p) => p[1])),
          Math.max(...points.map((p) => p[0])),
          Math.max(...points.map((p) => p[1])),
        ],
      };
    });
  }

  /** The town a point is in, or null. */
  at(point: { lat: number; lng: number }): CityRef | null {
    for (const town of this.towns) {
      const [minLng, minLat, maxLng, maxLat] = town.box;
      if (
        point.lng < minLng ||
        point.lng > maxLng ||
        point.lat < minLat ||
        point.lat > maxLat
      )
        continue;
      let inside = false;
      for (const ring of town.polygon) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [xi, yi] = ring[i];
          const [xj, yj] = ring[j];
          if (
            yi > point.lat !== yj > point.lat &&
            point.lng < ((xj - xi) * (point.lat - yi)) / (yj - yi) + xi
          )
            inside = !inside;
        }
      }
      if (inside) return { id: town.id, name: town.name };
    }
    return null;
  }
}
