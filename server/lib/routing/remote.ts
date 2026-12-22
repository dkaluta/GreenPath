import type { AccessPoint } from "@shared/schemas/access";
import { COUNTRY_ID, type CityRef } from "@shared/schemas/city";
import type { RouteRequest, RoutesResponse } from "@shared/schemas/route";
import type { CheckableTree, ServiceError, ServiceRoutes } from "./service";

/*
 * The Worker's side of the routing service (services/router/): shaded routes
 * on the whole country's graph, for points outside the bundled cities.
 *
 * The service is optional: the ROUTER container binding, else ROUTER_URL.
 * Without either, the Worker routes in its
 * bundled cities only, as before; when the service is slow or down, the
 * Worker answers as if it were not there. See docs/07-country-routing.markdown.
 */

/** How long to wait for the service before answering without it. */
export const ROUTER_TIMEOUT_MS = 8000;

/** Sends a request to the service; `path` starts with a slash. */
export type RouterFetch = (
  path: string,
  init: RequestInit,
) => Promise<Response>;

/**
 * The part of a Durable Object namespace this file uses. Written out so the
 * routing service's Node build (tsconfig.service.json) needs no Workers types.
 */
type ContainerNamespace = {
  idFromName(name: string): object;
  get(id: object): { fetch(request: Request): Promise<Response> };
};

/** The service, from the Worker's settings, or null when there is none. */
export function routerFetch(env: {
  ROUTER_URL?: string;
  ROUTER_TOKEN?: string;
  ROUTER?: ContainerNamespace;
}): RouterFetch | null {
  // The container binding: one instance, named as getContainer() names it.
  const container = env.ROUTER;
  if (container) {
    const stub = container.get(container.idFromName("cf-singleton-container"));
    return (path, init) =>
      stub.fetch(new Request(`http://router${path}`, init));
  }
  const base = env.ROUTER_URL?.replace(/\/+$/, "");
  if (!base) return null;
  return (path, init) =>
    fetch(`${base}${path}`, {
      ...init,
      headers: {
        ...(init.headers as Record<string, string> | undefined),
        ...(env.ROUTER_TOKEN
          ? { Authorization: `Bearer ${env.ROUTER_TOKEN}` }
          : {}),
      },
    });
}

/** The city named in answers from the country graph outside any town. */
export const COUNTRY: CityRef = {
  id: COUNTRY_ID,
  name: { he: "ישראל", ar: "إسرائيل", en: "Israel" },
};

export type RemoteAnswer =
  | {
      ok: true;
      body: RoutesResponse;
      /** Per route id, the trees near it someone could check (free walks). */
      checkable?: Record<string, CheckableTree[]>;
    }
  | { ok: false; status: 404 | 422; code: string; message: string };

/**
 * Asks the service for routes. Null when it could not answer (down, slow,
 * or an error of its own), so the caller can answer without it. A
 * step-free request carries the confirmed access phrases near the walk
 * (`access`), which the service cannot read itself.
 */
export async function routeRemotely(
  send: RouterFetch,
  request: RouteRequest & { access?: AccessPoint[] },
  timeoutMs = ROUTER_TIMEOUT_MS,
): Promise<RemoteAnswer | null> {
  let response: Response;
  try {
    response = await send("/route", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    console.error("Routing service unreachable:", error);
    return null;
  }
  if (response.status === 200) {
    const body = (await response.json()) as ServiceRoutes;
    return {
      ok: true,
      body: {
        area: body.area,
        city: body.town ?? COUNTRY,
        routes: body.routes,
        shade_hour: body.shade_hour ?? null,
      },
      checkable: body.checkable,
    };
  }
  if (response.status === 404 || response.status === 422) {
    const body = (await response.json()) as ServiceError;
    return {
      ok: false,
      status: response.status,
      code: body.error.code,
      message: body.error.message,
    };
  }
  console.error(`Routing service answered ${response.status}`);
  return null;
}
