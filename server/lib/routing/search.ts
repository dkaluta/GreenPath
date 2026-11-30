import type { Graph } from "./graph";

/*
 * Working memory for the router, made once per graph and reused.
 *
 * A search used to allocate four arrays the size of the graph, and every
 * alternative or loop allocated a penalty per edge. That is nothing on a
 * city, but on the whole country (millions of nodes, see
 * docs/07-country-routing.markdown) it is tens of megabytes and milliseconds
 * of filling per search. Here the arrays are kept, and a search only clears
 * what it touched: a node's cost is valid only when its `stamp` equals the
 * current search's number.
 *
 * Routing is synchronous, so one search state per graph is enough. They are
 * keyed by the graph's adjacency array, which a winter copy of a graph
 * shares, so the copy reuses the original's memory too.
 */

export class SearchState {
  readonly cost: Float64Array;
  readonly viaEdge: Int32Array;
  readonly viaNode: Int32Array;
  /** The search that last reached each node. */
  private readonly stamp: Uint32Array;
  /** The search that last settled each node. */
  private readonly closed: Uint32Array;
  readonly heap: MinHeap;
  private current = 0;

  constructor(size: number) {
    this.cost = new Float64Array(size);
    this.viaEdge = new Int32Array(size);
    this.viaNode = new Int32Array(size);
    this.stamp = new Uint32Array(size);
    this.closed = new Uint32Array(size);
    this.heap = new MinHeap(1024);
  }

  /** Starts a new search: every node is unreached and open. */
  begin() {
    this.heap.clear();
    if (++this.current === 0xffffffff) {
      this.stamp.fill(0);
      this.closed.fill(0);
      this.current = 1;
    }
  }

  /** The cheapest cost found so far to the node, or Infinity. */
  costOf(node: number) {
    return this.stamp[node] === this.current ? this.cost[node] : Infinity;
  }

  reach(node: number, cost: number, viaEdge: number, viaNode: number) {
    this.stamp[node] = this.current;
    this.cost[node] = cost;
    this.viaEdge[node] = viaEdge;
    this.viaNode[node] = viaNode;
  }

  close(node: number) {
    this.closed[node] = this.current;
  }

  isClosed(node: number) {
    return this.closed[node] === this.current;
  }
}

const states = new WeakMap<Int32Array, SearchState>();

/** The graph's search state, made on first use. */
export function searchState(graph: Graph): SearchState {
  let state = states.get(graph.first);
  if (!state) {
    state = new SearchState(graph.size);
    states.set(graph.first, state);
  }
  return state;
}

/**
 * A multiplier per edge, 1 unless a path has made it dearer. Backed by one
 * array per graph that is handed out by `withPenalty` and put back to all
 * ones afterwards, clearing only the edges that changed.
 */
export class EdgePenalty {
  private readonly touched: number[] = [];

  constructor(readonly factors: Float32Array) {}

  /** Makes every edge of the path `factor` times dearer. */
  add(edges: readonly number[], factor: number) {
    for (const e of edges) {
      if (this.factors[e] === 1) this.touched.push(e);
      this.factors[e] *= factor;
    }
  }

  reset() {
    for (const e of this.touched) this.factors[e] = 1;
    this.touched.length = 0;
  }
}

const penalties = new WeakMap<Int32Array, Float32Array[]>();

/**
 * Runs `use` with a penalty of all ones for the graph, then resets it. Calls
 * may nest: each gets its own array.
 */
export function withPenalty<T>(
  graph: Graph,
  use: (penalty: EdgePenalty) => T,
): T {
  let free = penalties.get(graph.first);
  if (!free) {
    free = [];
    penalties.set(graph.first, free);
  }
  const penalty = new EdgePenalty(
    free.pop() ?? new Float32Array(graph.edgeCount).fill(1),
  );
  try {
    return use(penalty);
  } finally {
    penalty.reset();
    free.push(penalty.factors);
  }
}

/** A binary min-heap of node ids by priority. Duplicates are fine. */
export class MinHeap {
  private ids: Int32Array;
  private keys: Float64Array;
  size = 0;

  constructor(capacity: number) {
    this.ids = new Int32Array(Math.max(16, capacity));
    this.keys = new Float64Array(Math.max(16, capacity));
  }

  clear() {
    this.size = 0;
  }

  push(id: number, key: number) {
    if (this.size === this.ids.length) this.grow();
    let i = this.size++;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.keys[parent] <= key) break;
      this.ids[i] = this.ids[parent];
      this.keys[i] = this.keys[parent];
      i = parent;
    }
    this.ids[i] = id;
    this.keys[i] = key;
  }

  pop() {
    const top = this.ids[0];
    const lastId = this.ids[--this.size];
    const lastKey = this.keys[this.size];
    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      if (child >= this.size) break;
      if (child + 1 < this.size && this.keys[child + 1] < this.keys[child])
        child++;
      if (this.keys[child] >= lastKey) break;
      this.ids[i] = this.ids[child];
      this.keys[i] = this.keys[child];
      i = child;
    }
    this.ids[i] = lastId;
    this.keys[i] = lastKey;
    return top;
  }

  private grow() {
    const ids = new Int32Array(this.ids.length * 2);
    const keys = new Float64Array(this.keys.length * 2);
    ids.set(this.ids);
    keys.set(this.keys);
    this.ids = ids;
    this.keys = keys;
  }
}
