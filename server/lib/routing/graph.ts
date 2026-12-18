/*
 * A street graph, in memory.
 *
 * The data is built offline by scripts/pilot/build.ts into
 * server/data/<city>-graph.json and bundled with the Worker. It is parsed
 * once per Worker instance, then kept in typed arrays so routing is fast.
 * The same graph can also come from the packed binary form in packed.ts,
 * which needs no parsing (see docs/07-country-routing.markdown).
 */

import { israelHour, sunHourIndex } from "@shared/sun";

/** The JSON the build script writes. */
export type RawGraph = {
  area: string;
  bbox: number[];
  origin: number[];
  /** Pairs of millionths of a degree from `origin`: lng, lat, lng, lat... */
  nodes: number[];
  /** Quads: a, b, length in decimetres, shade in percent. */
  edges: number[];
  /**
   * Node heights above sea level in decimetres: node 0's, then each node's
   * change from the one before. Missing in graphs built before heights were
   * added, which then count as flat.
   */
  elevation?: number[];
  /**
   * Shade with building shadows, for a few clock hours of a summer day:
   * `shade[h * edges + e]` is edge e's shade at `hours[h]`, in percent, trees
   * and buildings together. Written by scripts/pilot/sun.ts; missing in
   * graphs without it, which then have the trees-only shade at every hour.
   */
  sun?: { day: string; hours: number[]; shade: number[] };
  /**
   * Per edge, what gentle routes care about, as one byte: bit 0 set when
   * the piece is stairs (OSM highway=steps), and the bits above it the
   * benches whose nearest piece it is, within BENCH_REACH_M, up to 127
   * (each bench counts on one piece only, so a route can add them up). Written by the
   * builds (accessByte); missing in graphs built before it, where gentle
   * routes keep only to gentle slopes.
   */
  access?: number[];
};

/** A bench this close to a street piece, in metres, is on the way. */
export const BENCH_REACH_M = 20;

/** The access byte of one edge (RawGraph.access). */
export function accessByte(stairs: boolean, benches: number) {
  return (
    (Math.min(127, Math.max(0, Math.round(benches))) << 1) | (stairs ? 1 : 0)
  );
}

/** Whether an access byte says stairs. */
export function isStairs(access: number) {
  return (access & 1) === 1;
}

/** The benches an access byte counts. */
export function benchesOf(access: number) {
  return access >> 1;
}

/**
 * What a Graph is made from: the JSON above, or the same arrays as typed
 * arrays (packed.ts).
 */
export type GraphSource = Omit<
  RawGraph,
  "nodes" | "edges" | "elevation" | "sun" | "access"
> & {
  nodes: ArrayLike<number>;
  edges: ArrayLike<number>;
  elevation?: ArrayLike<number>;
  access?: ArrayLike<number>;
  sun?: { day: string; hours: number[]; shade: ArrayLike<number> };
};

/** Which shade a walk is routed on: an hour's, or the trees-only one. */
export type ShadeChoice = {
  /** Per edge, 0 to 1. */
  shade: Float32Array;
  /** The clock hour (Israel time) whose building shadows are in it, or null. */
  hour: number | null;
};

/** Metres per degree, close enough at Israel's latitude for short distances. */
export const M_PER_DEG_LAT = 111_320;

export class Graph {
  readonly area: string;
  readonly bbox: [number, number, number, number];
  readonly size: number;
  readonly lng: Float64Array;
  readonly lat: Float64Array;
  /** Metres per degree of longitude at this graph's latitude. */
  readonly mPerDegLng: number;
  /** Per node: metres above sea level (0 everywhere if the data has none). */
  readonly elevation: Float32Array;

  /*
   * Adjacency in compressed form: the arcs leaving node i are
   * first[i] .. first[i + 1] - 1. Each street piece is two arcs, one each way,
   * and both carry the same `edge` number.
   */
  readonly first: Int32Array;
  readonly to: Int32Array;
  readonly edge: Int32Array;
  /** Per edge. */
  readonly length: Float32Array;
  /** Trees only, the same at every hour. */
  readonly shade: Float32Array;
  /** Per edge: stairs and benches (RawGraph.access), 0 where unknown. */
  readonly access: Uint8Array;
  /** Whether the graph was built with stairs and benches. */
  readonly hasAccess: boolean;
  /** The clock hours with building shadows (empty without them). */
  readonly sunHours: readonly number[];
  private readonly sunShade?: ArrayLike<number>;
  private readonly shadeByHour: (Float32Array | undefined)[] = [];

  /*
   * A grid of cells CELL_DEG on a side (about 200 m) for finding the nodes
   * near a point: the nodes of cell c are cellNodes[cellStart[c] ..
   * cellStart[c + 1] - 1]. Two typed arrays instead of a map of lists, so a
   * country-wide graph's index stays a few megabytes.
   */
  private static readonly CELL_DEG = 0.002;
  /** The grid's first column and row, in whole cells from 0°. */
  private readonly cellX0: number;
  private readonly cellY0: number;
  private readonly cols: number;
  private readonly rows: number;
  private readonly cellStart: Int32Array;
  private readonly cellNodes: Int32Array;

  constructor(raw: GraphSource) {
    this.area = raw.area;
    this.bbox = raw.bbox as [number, number, number, number];
    this.size = raw.nodes.length / 2;
    this.lng = new Float64Array(this.size);
    this.lat = new Float64Array(this.size);
    for (let i = 0; i < this.size; i++) {
      this.lng[i] = raw.origin[0] + raw.nodes[2 * i] / 1e6;
      this.lat[i] = raw.origin[1] + raw.nodes[2 * i + 1] / 1e6;
    }
    this.elevation = new Float32Array(this.size);
    if (raw.elevation) {
      for (let i = 0, dm = 0; i < this.size; i++) {
        dm += raw.elevation[i];
        this.elevation[i] = dm / 10;
      }
    }
    this.mPerDegLng =
      M_PER_DEG_LAT *
      Math.cos((((this.bbox[1] + this.bbox[3]) / 2) * Math.PI) / 180);

    const edges = raw.edges.length / 4;
    this.length = new Float32Array(edges);
    this.shade = new Float32Array(edges);
    const degree = new Int32Array(this.size + 1);
    for (let e = 0; e < edges; e++) {
      degree[raw.edges[4 * e]]++;
      degree[raw.edges[4 * e + 1]]++;
      this.length[e] = raw.edges[4 * e + 2] / 10;
      this.shade[e] = raw.edges[4 * e + 3] / 100;
    }
    this.hasAccess = !!raw.access;
    if (raw.access && raw.access.length !== edges)
      throw new Error("One access byte per edge");
    this.access = raw.access
      ? Uint8Array.from(raw.access)
      : new Uint8Array(edges);
    this.sunHours = raw.sun?.hours ?? [];
    if (raw.sun) {
      if (raw.sun.shade.length !== this.sunHours.length * edges)
        throw new Error("One shade per edge and hour");
      this.sunShade = raw.sun.shade;
    }
    this.first = new Int32Array(this.size + 1);
    for (let i = 0; i < this.size; i++) {
      this.first[i + 1] = this.first[i] + degree[i];
    }
    this.to = new Int32Array(edges * 2);
    this.edge = new Int32Array(edges * 2);
    const fill = this.first.slice(0, this.size);
    for (let e = 0; e < edges; e++) {
      const a = raw.edges[4 * e];
      const b = raw.edges[4 * e + 1];
      this.to[fill[a]] = b;
      this.edge[fill[a]++] = e;
      this.to[fill[b]] = a;
      this.edge[fill[b]++] = e;
    }

    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let i = 0; i < this.size; i++) {
      x0 = Math.min(x0, Graph.cellOf(this.lng[i]));
      y0 = Math.min(y0, Graph.cellOf(this.lat[i]));
      x1 = Math.max(x1, Graph.cellOf(this.lng[i]));
      y1 = Math.max(y1, Graph.cellOf(this.lat[i]));
    }
    this.cellX0 = this.size > 0 ? x0 : 0;
    this.cellY0 = this.size > 0 ? y0 : 0;
    this.cols = this.size > 0 ? x1 - x0 + 1 : 0;
    this.rows = this.size > 0 ? y1 - y0 + 1 : 0;
    const cells = this.cols * this.rows;
    const cellOfNode = new Int32Array(this.size);
    this.cellStart = new Int32Array(cells + 1);
    for (let i = 0; i < this.size; i++) {
      const c =
        (Graph.cellOf(this.lat[i]) - this.cellY0) * this.cols +
        (Graph.cellOf(this.lng[i]) - this.cellX0);
      cellOfNode[i] = c;
      this.cellStart[c + 1]++;
    }
    for (let c = 0; c < cells; c++) this.cellStart[c + 1] += this.cellStart[c];
    this.cellNodes = new Int32Array(this.size);
    const next = this.cellStart.slice(0, cells);
    for (let i = 0; i < this.size; i++)
      this.cellNodes[next[cellOfNode[i]]++] = i;
  }

  /**
   * The shade to route on at a moment: that hour's, with building shadows,
   * when the graph has them and the sun is up (see sunHourIndex), else the
   * trees-only shade. Each hour's array is made on first use and kept.
   */
  shadeAt(at: Date): ShadeChoice {
    const h = sunHourIndex(israelHour(at), this.sunHours);
    if (h < 0 || !this.sunShade) return { shade: this.shade, hour: null };
    let shade = this.shadeByHour[h];
    if (!shade) {
      const edges = this.edgeCount;
      shade = new Float32Array(edges);
      for (let e = 0; e < edges; e++)
        shade[e] = this.sunShade[h * edges + e] / 100;
      this.shadeByHour[h] = shade;
    }
    return { shade, hour: this.sunHours[h] };
  }

  get edgeCount() {
    return this.length.length;
  }

  /** Straight-line metres between two nodes. */
  distance(a: number, b: number) {
    return this.metres(this.lng[a], this.lat[a], this.lng[b], this.lat[b]);
  }

  metres(lng1: number, lat1: number, lng2: number, lat2: number) {
    const dx = (lng1 - lng2) * this.mPerDegLng;
    const dy = (lat1 - lat2) * M_PER_DEG_LAT;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /** The nearest node within `maxM` metres, or -1. */
  nearest(lng: number, lat: number, maxM = 300) {
    let best = -1;
    let bestM = maxM;
    this.forEachNear(lng, lat, maxM, (i) => {
      const m = this.metres(lng, lat, this.lng[i], this.lat[i]);
      if (m < bestM) {
        bestM = m;
        best = i;
      }
    });
    return best;
  }

  /**
   * Calls `visit` with every node in the grid cells within about `maxM`
   * metres of the point (a superset: check the distance yourself).
   */
  forEachNear(
    lng: number,
    lat: number,
    maxM: number,
    visit: (node: number) => void,
  ) {
    const reach = Math.ceil(maxM / (Graph.CELL_DEG * M_PER_DEG_LAT)) + 1;
    const cx = Graph.cellOf(lng) - this.cellX0;
    const cy = Graph.cellOf(lat) - this.cellY0;
    const xFrom = Math.max(0, cx - reach);
    const xTo = Math.min(this.cols - 1, cx + reach);
    const yFrom = Math.max(0, cy - reach);
    const yTo = Math.min(this.rows - 1, cy + reach);
    for (let y = yFrom; y <= yTo; y++) {
      for (let x = xFrom; x <= xTo; x++) {
        const c = y * this.cols + x;
        for (let k = this.cellStart[c]; k < this.cellStart[c + 1]; k++)
          visit(this.cellNodes[k]);
      }
    }
  }

  private static cellOf(degrees: number) {
    return Math.floor(degrees / Graph.CELL_DEG);
  }
}
