/*
 * A street graph, in memory.
 *
 * The data is built offline by scripts/pilot/build.ts into
 * server/data/<city>-graph.json and bundled with the Worker. It is parsed
 * once per Worker instance, then kept in typed arrays so routing is fast.
 * The same graph can also come from the packed binary form in packed.ts,
 * which needs no parsing (see docs/07-country-routing.markdown).
 */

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
};

/**
 * What a Graph is made from: the JSON above, or the same arrays as typed
 * arrays (packed.ts).
 */
export type GraphSource = Omit<RawGraph, "nodes" | "edges" | "elevation"> & {
  nodes: ArrayLike<number>;
  edges: ArrayLike<number>;
  elevation?: ArrayLike<number>;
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
  readonly shade: Float32Array;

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
