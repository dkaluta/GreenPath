import { describe, expect, it } from "vitest";
import givatayim from "../../data/givatayim-graph.json?raw";
import { Graph, type RawGraph } from "./graph";
import { findPath } from "./router";
import { searchState, withPenalty } from "./search";

const graph = new Graph(JSON.parse(givatayim) as RawGraph);

/** A fixed sequence of node ids, so the test is the same every run. */
function nodes(count: number) {
  let seed = 7;
  return Array.from({ length: count }, () => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return seed % graph.size;
  });
}

describe("the reused search state", () => {
  it("is made once per graph and shared with copies of it", () => {
    expect(searchState(graph)).toBe(searchState(graph));
    const copy = Object.assign(Object.create(Graph.prototype) as Graph, graph);
    expect(searchState(copy)).toBe(searchState(graph));
  });

  it("gives the same path however many searches came before", () => {
    const [a, b, c, d] = nodes(4);
    const first = findPath(graph, a, b, 3);
    findPath(graph, c, d, 0);
    findPath(graph, b, c, 8);
    expect(findPath(graph, a, b, 3)).toEqual(first);
  });

  it("does not see a node reached in an earlier search", () => {
    // An island: a node with no streets at all is never reached.
    const lonely = new Graph({
      area: "test",
      bbox: [34.8, 32.06, 34.81, 32.07],
      origin: [34.8, 32.06],
      nodes: [0, 0, 1000, 0, 5000, 5000],
      edges: [0, 1, 1000, 50],
    });
    expect(findPath(lonely, 0, 1, 0)).not.toBeNull();
    expect(findPath(lonely, 0, 2, 0)).toBeNull();
    expect(findPath(lonely, 1, 2, 0)).toBeNull();
  });
});

describe("withPenalty", () => {
  it("hands out all ones and puts them back afterwards", () => {
    const [a, b] = nodes(2);
    const path = findPath(graph, a, b, 0)!;
    let factors: Float32Array | undefined;
    withPenalty(graph, (penalty) => {
      factors = penalty.factors;
      penalty.add(path.edges, 4);
      penalty.add(path.edges, 2);
      expect(penalty.factors[path.edges[0]]).toBe(8);
    });
    expect(factors!.every((f) => f === 1)).toBe(true);
  });

  it("gives nested calls their own arrays", () => {
    withPenalty(graph, (outer) =>
      withPenalty(graph, (inner) => {
        expect(inner.factors).not.toBe(outer.factors);
      }),
    );
  });
});

describe("Graph.nearest", () => {
  it("finds the same node as checking every node", () => {
    let seed = 11;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed / 2 ** 31;
    };
    const [minLng, minLat, maxLng, maxLat] = graph.bbox;
    for (let k = 0; k < 200; k++) {
      const lng = minLng - 0.005 + random() * (maxLng - minLng + 0.01);
      const lat = minLat - 0.005 + random() * (maxLat - minLat + 0.01);
      let best = -1;
      let bestM = 300;
      for (let i = 0; i < graph.size; i++) {
        const m = graph.metres(lng, lat, graph.lng[i], graph.lat[i]);
        if (m < bestM) {
          bestM = m;
          best = i;
        }
      }
      expect(graph.nearest(lng, lat)).toBe(best);
    }
  });
});
