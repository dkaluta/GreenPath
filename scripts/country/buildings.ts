/*
 * The country's buildings, for building shadows, kept in flat typed arrays.
 *
 * scripts/pilot/buildings.ts reads one city's buildings with a Map of every
 * node position in its box. For the whole country that Map would not fit, so
 * the country build collects the buildings during the passes it already
 * makes (BuildingCollector: relations, then ways), adds their node ids to its
 * sorted NodeTable, and once the nodes are placed turns them into a
 * BuildingSet: every outline as runs of coordinates in one array, with a
 * height per building, bucketed by the TILE_DEG tile of its first corner.
 * Heights are buildingHeight's (scripts/pilot/buildings.ts).
 *
 * Data © OpenStreetMap contributors (ODbL).
 */

import {
  buildingHeight,
  type Building,
  type HeightSource,
} from "../pilot/buildings.ts";
import type { Box, LngLat } from "../pilot/shade.ts";
import { assembleRings, type Point } from "./coverage.ts";
import type { OsmMember, Tags } from "./pbf.ts";

/** Tile size for the buckets, in degrees (the shade step's tile). */
export const BUILDING_TILE_DEG = 0.02;

const SOURCES: HeightSource[] = ["height", "levels", "default"];

/** A Float64Array that grows as values are pushed. */
class Growable {
  data = new Float64Array(1 << 16);
  length = 0;

  push(value: number) {
    if (this.length === this.data.length) {
      const bigger = new Float64Array(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    this.data[this.length++] = value;
  }

  view() {
    return this.data.subarray(0, this.length);
  }
}

/**
 * Collects building outlines as node ids while the extract is read: call
 * `relation` during a relation pass, then `way` during a later way pass.
 */
export class BuildingCollector {
  /** Node ids of the building ways, one run per way. */
  private refs = new Growable();
  /** Where each way's run starts in `refs`; one more than the ways. */
  private starts: number[] = [0];
  private heights: number[] = [];
  private sources: number[] = [];

  /** Building multipolygons: their height, and their outer ways' node ids. */
  private relationHeight = new Map<
    number,
    { heightM: number; source: number }
  >();
  private relationOf = new Map<number, number>();
  private relationWays = new Map<number, number[][]>();

  relation(id: number, members: OsmMember[], tags: Tags) {
    if (tags.type !== "multipolygon" || !tags.building) return;
    const height = buildingHeight(tags);
    if (!height) return;
    this.relationHeight.set(id, {
      heightM: height.heightM,
      source: SOURCES.indexOf(height.source),
    });
    for (const m of members)
      if (m.type === "way" && m.role !== "inner") this.relationOf.set(m.id, id);
  }

  way(id: number, refs: number[], tags: Tags) {
    const relation = this.relationOf.get(id);
    if (relation !== undefined) {
      const ways = this.relationWays.get(relation) ?? [];
      ways.push(refs);
      this.relationWays.set(relation, ways);
    }
    // A way tagged as a building itself is counted once, as itself.
    if (!tags.building) return;
    const height = buildingHeight(tags);
    if (!height || refs.length < 4 || refs[0] !== refs[refs.length - 1]) return;
    for (const ref of refs) this.refs.push(ref);
    this.starts.push(this.refs.length);
    this.heights.push(height.heightM);
    this.sources.push(SOURCES.indexOf(height.source));
  }

  /** Every node id the buildings use, for the node table. */
  *nodeIds(): Generator<number> {
    yield* this.refs.view();
    for (const ways of this.relationWays.values())
      for (const way of ways) yield* way;
  }

  /**
   * The buildings with their corners placed. `point` gives a node's
   * position, or null if it was not found; a building missing a corner is
   * dropped. `keep` can drop buildings by their first corner (for --only).
   */
  place(
    point: (id: number) => Point | null,
    keep: (lng: number, lat: number) => boolean = () => true,
  ): BuildingSet {
    const coords = new Growable();
    const starts: number[] = [0];
    const heights: number[] = [];
    const sources: number[] = [];
    const add = (ring: Point[], heightM: number, source: number) => {
      if (ring.length < 4 || !keep(ring[0][0], ring[0][1])) return;
      for (const [lng, lat] of ring) {
        coords.push(lng);
        coords.push(lat);
      }
      starts.push(coords.length / 2);
      heights.push(heightM);
      sources.push(source);
    };

    const refs = this.refs.view();
    for (let b = 0; b + 1 < this.starts.length; b++) {
      const ring: Point[] = [];
      for (let i = this.starts[b]; i < this.starts[b + 1]; i++) {
        const p = point(refs[i]);
        if (!p) break;
        ring.push(p);
      }
      if (ring.length === this.starts[b + 1] - this.starts[b])
        add(ring, this.heights[b], this.sources[b]);
    }
    for (const [id, ways] of this.relationWays) {
      const placed = ways.map((way) => way.map(point));
      if (placed.some((way) => way.some((p) => p === null))) continue;
      const { heightM, source } = this.relationHeight.get(id)!;
      for (const ring of assembleRings(placed as Point[][]).rings)
        add(ring, heightM, source);
    }
    return new BuildingSet(
      coords.view().slice(),
      Int32Array.from(starts),
      Float32Array.from(heights),
      Uint8Array.from(sources),
    );
  }
}

const tileOf = (degrees: number) => Math.floor(degrees / BUILDING_TILE_DEG);

/** Placed building outlines, found by area. */
export class BuildingSet {
  /** The tile key "x:y" of each building's first corner → its buildings. */
  private byTile = new Map<string, number[]>();

  /** lng, lat, lng, lat, ... of every outline in turn. */
  readonly coords: Float64Array;
  /** Building b's corners are coords points starts[b] .. starts[b+1]-1. */
  readonly starts: Int32Array;
  readonly heights: Float32Array;
  /** Index into ["height", "levels", "default"]. */
  readonly sources: Uint8Array;

  constructor(
    coords: Float64Array,
    starts: Int32Array,
    heights: Float32Array,
    sources: Uint8Array,
  ) {
    this.coords = coords;
    this.starts = starts;
    this.heights = heights;
    this.sources = sources;
    for (let b = 0; b < heights.length; b++) {
      const key = `${tileOf(coords[2 * starts[b]])}:${tileOf(coords[2 * starts[b] + 1])}`;
      const list = this.byTile.get(key);
      if (list) list.push(b);
      else this.byTile.set(key, [b]);
    }
  }

  get size() {
    return this.heights.length;
  }

  /** How many buildings got their height from each source. */
  countBySource(): Record<HeightSource, number> {
    const counts = { height: 0, levels: 0, default: 0 };
    for (const s of this.sources) counts[SOURCES[s]]++;
    return counts;
  }

  /** The buildings whose first corner is inside the box. */
  within(box: Box): Building[] {
    const found: Building[] = [];
    for (let tx = tileOf(box.minLng); tx <= tileOf(box.maxLng); tx++) {
      for (let ty = tileOf(box.minLat); ty <= tileOf(box.maxLat); ty++) {
        for (const b of this.byTile.get(`${tx}:${ty}`) ?? []) {
          const lng = this.coords[2 * this.starts[b]];
          const lat = this.coords[2 * this.starts[b] + 1];
          if (
            lng < box.minLng ||
            lng > box.maxLng ||
            lat < box.minLat ||
            lat > box.maxLat
          )
            continue;
          const ring: LngLat[] = [];
          for (let i = this.starts[b]; i < this.starts[b + 1]; i++)
            ring.push([this.coords[2 * i], this.coords[2 * i + 1]]);
          found.push({
            ring,
            heightM: this.heights[b],
            source: SOURCES[this.sources[b]],
          });
        }
      }
    }
    return found;
  }
}
