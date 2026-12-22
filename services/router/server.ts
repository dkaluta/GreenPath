/*
 * The routing service: shaded walking routes on the whole country's graph.
 *
 * A small Node HTTP server with no framework, around the same router the
 * Worker runs for the bundled cities (server/lib/routing/). The Worker
 * forwards route requests here for points outside those cities; the app
 * never calls it directly. The protocol is in server/lib/routing/service.ts.
 *
 *     npm run router:build     # bundles this file into services/router/dist/
 *     GRAPH_PATH=<graph.bin> npm run router:start
 *
 * Set ROUTER_TOKEN to make it ask for that bearer token: needed when it is
 * reachable from the internet, not when only the Worker can reach it.
 *
 * The graph is the packed file `npm run country:build` writes. It is read
 * once at start (well under a second) and kept in memory: about 250 MB for
 * the country. See docs/07-country-routing.markdown.
 */

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import { accessPointSchema, type AccessPoint } from "@shared/schemas/access";
import { placesQuerySchema } from "@shared/schemas/places";
import { z } from "zod";
import { routeRequestSchema, type RouteRequest } from "@shared/schemas/route";
import { israelHour, sunHourIndex } from "@shared/sun";
import { PlaceIndex, type PlacesFile } from "../../server/lib/places/search";
import { TownIndex, type TownsFile } from "../../server/lib/places/towns";
import { PackedTrees } from "../../server/lib/routing/packed-trees";
import { treesQuerySchema } from "@shared/schemas/tree";
import { Graph } from "../../server/lib/routing/graph";
import { decodeGraph } from "../../server/lib/routing/packed";
import { accessKey } from "../../server/lib/routing/access";
import {
  answerRoute,
  failure,
  type ServiceAnswer,
} from "../../server/lib/routing/service";

/** Recent answers, keyed by the request rounded to about 10 m. */
const CACHE_SIZE = 2000;
/** Bodies larger than this are refused. */
const MAX_BODY_BYTES = 16 * 1024;

export type RouterService = {
  graph: Graph;
  built: string;
  /** If set, /route and /search need `Authorization: Bearer <token>`. */
  token?: string;
  /** The places for /search, when places.json is next to the graph. */
  places?: PlaceIndex;
  /** The trees for /trees and route counts, from trees.bin. */
  trees?: PackedTrees;
  /** The towns, from towns.json, for naming where a walk starts. */
  towns?: TownIndex;
};

/**
 * Loads the packed graph from a file, and its build date from the
 * manifest.json the build writes next to it, if there is one.
 */
export function loadService(path: string): RouterService {
  const manifest = join(dirname(path), "manifest.json");
  const built = existsSync(manifest)
    ? String(JSON.parse(readFileSync(manifest, "utf8")).built)
    : "unknown";
  const placesPath = join(dirname(path), "places.json");
  const places = existsSync(placesPath)
    ? new PlaceIndex(JSON.parse(readFileSync(placesPath, "utf8")) as PlacesFile)
    : undefined;
  const treesPath = join(dirname(path), "trees.bin");
  const trees = existsSync(treesPath)
    ? new PackedTrees(new Uint8Array(readFileSync(treesPath)))
    : undefined;
  const townsPath = join(dirname(path), "towns.json");
  const towns = existsSync(townsPath)
    ? new TownIndex(JSON.parse(readFileSync(townsPath, "utf8")) as TownsFile)
    : undefined;
  const bytes = readFileSync(path);
  const graph = new Graph(
    decodeGraph(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length)),
  );
  return { graph, built, places, trees, towns };
}

/**
 * The access phrases the Worker sends with a step-free request: the
 * confirmed ones near the walk (server/lib/routing/access.ts). A list that
 * does not parse is ignored, and the route is found without it.
 */
const accessListSchema = z.array(z.unknown()).max(200);

function accessOf(body: unknown): AccessPoint[] {
  const list = accessListSchema.safeParse(
    (body as { access?: unknown } | null)?.access ?? [],
  );
  if (!list.success) return [];
  // One by one: a phrase from a newer Worker is left out, not the rest.
  return list.data.flatMap((item) => {
    const point = accessPointSchema.safeParse(item);
    return point.success ? [point.data] : [];
  });
}

function cacheKey(request: RouteRequest, access: readonly AccessPoint[]) {
  const p = (point: { lat: number; lng: number }) =>
    `${point.lat.toFixed(4)},${point.lng.toFixed(4)}`;
  const hills = request.hills ?? "avoid";
  const hour = sunHourIndex(
    israelHour(request.at ? new Date(request.at) : new Date()),
  );
  const key =
    request.kind === "destination"
      ? `d|${hills}|${hour}|${p(request.from)}|${p(request.to)}`
      : `f|${hills}|${hour}|${p(request.from)}|${request.target.unit}|${request.target.value}`;
  return hills === "gentle" ? `${key}|${accessKey(access)}` : key;
}

/** The HTTP server. Call `.listen(port)` on it. */
export function createRouterServer(service: RouterService): Server {
  const cache = new Map<string, ServiceAnswer>();

  const route = (body: unknown): ServiceAnswer => {
    const parsed = routeRequestSchema.safeParse(body);
    if (!parsed.success)
      return failure(400, "invalid_input", "Not a valid route request.");
    const access = accessOf(body);
    const key = cacheKey(parsed.data, access);
    const hit = cache.get(key);
    if (hit) return hit;
    const answer = answerRoute(
      service.graph,
      service.built,
      parsed.data,
      service.trees,
      service.towns?.at(parsed.data.from) ?? null,
      access,
    );
    if (answer.status === 200) {
      if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value!);
      cache.set(key, answer);
    }
    return answer;
  };

  return createServer(async (req, res) => {
    try {
      const path = new URL(req.url ?? "/", "http://router").pathname;
      if (req.method === "GET" && path === "/health") {
        return send(res, 200, {
          ok: true,
          area: service.graph.area,
          built: service.built,
          nodes: service.graph.size,
        });
      }
      if (
        service.token &&
        (path === "/route" || path === "/search" || path === "/trees") &&
        req.headers.authorization !== `Bearer ${service.token}`
      )
        return send(res, 401, {
          error: { code: "unauthorized", message: "Not allowed." },
        });
      if (req.method === "GET" && path === "/trees") {
        if (!service.trees)
          return send(res, 404, {
            error: { code: "trees_unavailable", message: "No trees." },
          });
        const params = new URL(req.url ?? "/", "http://router").searchParams;
        const query = treesQuerySchema.safeParse({
          bbox: params.get("bbox") ?? "",
        });
        if (!query.success)
          return send(res, 400, failure(400, "invalid_input", "Bad box.").body);
        return send(res, 200, service.trees.inBox(query.data.bbox));
      }
      if (req.method === "GET" && path === "/search") {
        if (!service.places)
          return send(res, 404, {
            error: { code: "search_unavailable", message: "No places." },
          });
        const params = new URL(req.url ?? "/", "http://router").searchParams;
        const query = placesQuerySchema.safeParse({
          q: params.get("q") ?? "",
          near: params.get("near") ?? undefined,
        });
        if (!query.success)
          return send(
            res,
            400,
            failure(400, "invalid_input", "Bad query.").body,
          );
        const [lat, lng] = query.data.near?.split(",").map(Number) ?? [];
        const places = service.places.search(
          query.data.q,
          query.data.near ? { lat, lng } : undefined,
        );
        return send(res, 200, { places });
      }
      if (req.method === "POST" && path === "/route") {
        const text = await readBody(req);
        if (text === null)
          return send(res, 413, {
            error: { code: "too_large", message: "The request is too large." },
          });
        let json: unknown;
        try {
          json = JSON.parse(text);
        } catch {
          json = undefined;
        }
        const answer = route(json);
        return send(res, answer.status, answer.body);
      }
      send(res, 404, { error: { code: "not_found", message: "Not found." } });
    } catch (error) {
      console.error(error);
      send(res, 500, {
        error: { code: "internal", message: "Something went wrong." },
      });
    }
  });
}

function readBody(req: IncomingMessage): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        resolve(null);
        req.destroy();
      } else chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function send(res: ServerResponse, status: number, body: unknown) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(text),
  });
  res.end(text);
}

/** Run directly (not imported by a test): load the graph and listen. */
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const path = process.env.GRAPH_PATH ?? "/data/graph.bin";
  const started = performance.now();
  const service = { ...loadService(path), token: process.env.ROUTER_TOKEN };
  const port = Number(process.env.PORT ?? 8080);
  createRouterServer(service).listen(port, () =>
    console.log(
      `Routing on ${service.graph.size} nodes from ${path}, loaded in ${Math.round(performance.now() - started)} ms, port ${port}`,
    ),
  );
}
