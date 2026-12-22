import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import givatayim from "../../server/data/givatayim-graph.json?raw";
import { Graph, type RawGraph } from "../../server/lib/routing/graph";
import {
  answerRoute,
  type ServiceError,
  type ServiceRoutes,
} from "../../server/lib/routing/service";
import { PlaceIndex } from "../../server/lib/places/search";
import { createRouterServer } from "./server";

const server = createRouterServer({
  graph: new Graph(JSON.parse(givatayim) as RawGraph),
  built: "2026-11-30",
});
let base = "";

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

const post = (body: unknown) =>
  fetch(`${base}/route`, { method: "POST", body: JSON.stringify(body) });

describe("the routing service", () => {
  it("says what it routes on", async () => {
    const res = await fetch(`${base}/health`);
    expect(await res.json()).toEqual({
      ok: true,
      area: "givatayim",
      built: "2026-11-30",
      nodes: 7853,
    });
  });

  it("finds routes to a destination, shadiest first", async () => {
    const res = await post({
      kind: "destination",
      from: { lat: 32.0712, lng: 34.8105 },
      to: { lat: 32.0655, lng: 34.8031 },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as ServiceRoutes;
    expect(body.area).toBe("givatayim");
    expect(body.built).toBe("2026-11-30");
    expect(body.routes.length).toBeGreaterThanOrEqual(2);
    expect(body.routes[0].kind).toBe("shadiest");
  });

  it("finds free walks", async () => {
    const res = await post({
      kind: "free",
      from: { lat: 32.0712, lng: 34.8105 },
      target: { unit: "minutes", value: 30 },
    });
    expect(res.status).toBe(200);
    expect(((await res.json()) as ServiceRoutes).routes[0].kind).toBe("loop");
  });

  it("goes round confirmed access phrases on step-free routes", async () => {
    const walk = {
      kind: "destination",
      from: { lat: 32.0712, lng: 34.8105 },
      to: { lat: 32.0655, lng: 34.8031 },
      hills: "gentle",
    };
    const plain = (await (await post(walk)).json()) as ServiceRoutes;
    const line = plain.routes[0].geometry.coordinates;
    // Roots by the middle of the first route's longest piece, said by
    // enough people.
    let longest = 0;
    for (let i = 1; i + 1 < line.length; i++)
      if (
        Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]) >
        Math.hypot(
          line[longest + 1][0] - line[longest][0],
          line[longest + 1][1] - line[longest][1],
        )
      )
        longest = i;
    const lng = (line[longest][0] + line[longest + 1][0]) / 2;
    const lat = (line[longest][1] + line[longest + 1][1]) / 2;
    const roots = { tree_id: "T", lat, lng, phrase: "roots", people: 3 };
    const res = await post({
      ...walk,
      // One from a newer Worker is left out, not the whole list.
      access: [roots, { ...roots, tree_id: "U", phrase: "puddle" }],
    });
    expect(res.status).toBe(200);
    const round = (await res.json()) as ServiceRoutes;
    expect(round.routes[0].geometry.coordinates).not.toEqual(line);

    // The same without enough people: as if nothing were said.
    const few = (await (
      await post({ ...walk, access: [{ ...roots, people: 2 }] })
    ).json()) as ServiceRoutes;
    expect(few.routes[0].geometry.coordinates).toEqual(line);
  });

  it("answers outside_pilot_area far from the graph", async () => {
    const res = await post({
      kind: "destination",
      from: { lat: 31.902, lng: 35.205 },
      to: { lat: 31.905, lng: 35.21 },
    });
    expect(res.status).toBe(422);
    expect(((await res.json()) as ServiceError).error.code).toBe(
      "outside_pilot_area",
    );
  });

  it("refuses what is not a route request", async () => {
    expect((await post({ kind: "nope" })).status).toBe(400);
    const res = await fetch(`${base}/route`, {
      method: "POST",
      body: "not json",
    });
    expect(res.status).toBe(400);
    expect((await fetch(`${base}/elsewhere`)).status).toBe(404);
  });

  it("refuses a body that is too large", async () => {
    const res = await fetch(`${base}/route`, {
      method: "POST",
      body: "x".repeat(20_000),
    }).catch(() => null);
    // The server may close the connection instead of answering.
    if (res) expect(res.status).toBe(413);
  });
});

describe("with a token", () => {
  it("refuses requests without it", async () => {
    const locked = createRouterServer({
      graph: new Graph(JSON.parse(givatayim) as RawGraph),
      built: "2026-11-30",
      token: "secret",
    });
    await new Promise<void>((resolve) => locked.listen(0, resolve));
    const url = `http://127.0.0.1:${(locked.address() as AddressInfo).port}/route`;
    const body = JSON.stringify({
      kind: "destination",
      from: { lat: 32.0712, lng: 34.8105 },
      to: { lat: 32.0655, lng: 34.8031 },
    });
    expect((await fetch(url, { method: "POST", body })).status).toBe(401);
    const ok = await fetch(url, {
      method: "POST",
      body,
      headers: { Authorization: "Bearer secret" },
    });
    expect(ok.status).toBe(200);
    await new Promise<void>((resolve) => locked.close(() => resolve()));
  });
});

describe("search", () => {
  it("is unavailable without places", async () => {
    const res = await fetch(`${base}/search?q=x`);
    expect(res.status).toBe(404);
  });

  it("answers from the place index", async () => {
    const searching = createRouterServer({
      graph: new Graph(JSON.parse(givatayim) as RawGraph),
      built: "2026-11-30",
      places: new PlaceIndex({
        version: 1,
        built: "2026-11-30",
        kinds: ["street", "address", "place"],
        towns: [["גבעתיים", "Givatayim", "جفعاتايم"]],
        rows: [[0, 0, 32.0705, 34.8052, "כצנלסון", "Katznelson", "", ""]],
      }),
    });
    await new Promise<void>((resolve) => searching.listen(0, resolve));
    const at = `http://127.0.0.1:${(searching.address() as AddressInfo).port}`;
    const res = await fetch(
      `${at}/search?q=${encodeURIComponent("כצנ")}&near=32.07,34.81`,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { places: { name: { en: string } }[] };
    expect(body.places.map((p) => p.name.en)).toEqual(["Katznelson"]);
    expect((await fetch(`${at}/search?q=`)).status).toBe(400);
    await new Promise<void>((resolve) => searching.close(() => resolve()));
  });
});

describe("answerRoute with trees", () => {
  const graph = new Graph(JSON.parse(givatayim) as RawGraph);
  const trees = {
    countNear: () => 2,
    checkableNear: (route: { id: string }) => [
      { id: `near-${route.id}`, species: "Olea europaea" },
    ],
  };
  const from = { lat: 32.0712, lng: 34.8105 };

  it("lists the checkable trees near each loop of a free walk", () => {
    const answer = answerRoute(
      graph,
      "x",
      { kind: "free", from, target: { unit: "minutes", value: 30 } },
      trees,
    );
    if (answer.status !== 200) throw new Error("no route");
    const { routes, checkable } = answer.body;
    expect(Object.keys(checkable ?? {})).toEqual(routes.map((r) => r.id));
    expect(checkable?.[routes[0].id]).toEqual([
      { id: `near-${routes[0].id}`, species: "Olea europaea" },
    ]);
  });

  it("lists none for a walk to a destination", () => {
    const answer = answerRoute(
      graph,
      "x",
      { kind: "destination", from, to: { lat: 32.0655, lng: 34.8031 } },
      trees,
    );
    expect(answer.status === 200 && answer.body.checkable).toBeUndefined();
  });
});
