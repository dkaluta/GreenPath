import {
  isInSupportedArea,
  PILOT_AREA,
  type LatLng,
  type RouteRequest,
  type RoutesResponse,
} from "@shared/schemas/route";
import {
  insideCoverage,
  type CoverageResponse,
} from "@shared/schemas/coverage";
import type { TreesResponse } from "@shared/schemas/tree";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { useRoughLocation } from "../map/startView";

/*
 * Talking to /api/routes and /api/trees. See docs/06-shade-routing.markdown.
 */

export const routeKeys = {
  routes: (request: RouteRequest | null) => ["routes", request] as const,
  trees: (bbox: string) => ["trees", bbox] as const,
  coverage: ["coverage"] as const,
};

/**
 * Where routes can be found: the whole country when the routing service is
 * on, else the bundled cities (GET /api/coverage).
 */
export function useCoverage() {
  return useQuery({
    queryKey: routeKeys.coverage,
    queryFn: ({ signal }) => api<CoverageResponse>("/api/coverage", { signal }),
    staleTime: 60 * 60 * 1000,
  });
}

/** Whether a walk can start at the point, by the coverage if it has loaded. */
export function canStartAt(point: LatLng, coverage?: CoverageResponse) {
  return (
    isInSupportedArea(point) ||
    (coverage !== undefined && insideCoverage(point, coverage))
  );
}

/**
 * Shaded routes for a request, shadiest first. Pass `null` while the request
 * is not ready (for example while the location is still being found).
 *
 * It is a POST, but asking twice gives the same answer, so it is cached
 * like a GET.
 */
export function useRoutes(request: RouteRequest | null) {
  return useQuery({
    queryKey: routeKeys.routes(request),
    queryFn: ({ signal }) =>
      api<RoutesResponse>("/api/routes", {
        method: "POST",
        body: request,
        signal,
      }),
    enabled: request !== null,
    staleTime: 10 * 60 * 1000,
  });
}

/** The trees in a box: [minLng, minLat, maxLng, maxLat]. */
export function useTrees(bbox: [number, number, number, number] | null) {
  const key = bbox ? bbox.map((n) => n.toFixed(5)).join(",") : "";
  return useQuery({
    queryKey: routeKeys.trees(key),
    queryFn: ({ signal }) =>
      api<TreesResponse>(`/api/trees?bbox=${key}`, { signal }),
    enabled: bbox !== null,
    staleTime: 60 * 60 * 1000,
  });
}

/** How long a walk waits for the exact location before starting roughly. */
export const LOCATE_WAIT_MS = 5000;

export type Origin = {
  point: LatLng;
  /** True when we could not use the person's own location. */
  fallback: boolean;
  /**
   * With `fallback`: the walk starts roughly where the person is, from
   * their IP address (GET /api/where), rather than in Givatayim.
   */
  rough?: boolean;
};

/**
 * Where a walk starts: the given point, else the person's location if
 * routes can start there (a bundled city, or anywhere in the country when
 * the routing service is on), else roughly where they are by their IP
 * address if routes start there, else the middle of Givatayim. `null`
 * while the browser is still finding the location, or when `enabled` is
 * false.
 *
 * The location is used only if the person already allowed it, so the
 * permission prompt never appears on its own, unless `ask` is set: the
 * route screen asks, as the person just asked for a walk from where they
 * are. (Safari on the iPhone keeps that permission for the visit only, so
 * without asking it would start from the IP address nearly every time.)
 */
export function useOrigin(
  given: LatLng | null,
  enabled = true,
  { ask = false }: { ask?: boolean } = {},
): Origin | null {
  const [located, setLocated] = useState<Origin | null>(null);
  // Wait for the coverage (or its failure) before judging the location.
  const coverage = useCoverage();
  const rough = useRoughLocation();
  const ready = coverage.isFetched && rough.isFetched;
  const covered = coverage.data;
  const roughPoint = rough.data?.point ?? null;

  useEffect(() => {
    if (given || !enabled || !ready) return;
    const fallback = () =>
      setLocated(
        roughPoint && canStartAt(roughPoint, covered)
          ? { point: roughPoint, fallback: true, rough: true }
          : { point: PILOT_AREA.center, fallback: true },
      );
    if (!("geolocation" in navigator)) {
      fallback();
      return;
    }
    let cancelled = false;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    const locate = () => {
      // The browser's own timeout starts only once the location is
      // allowed, so a missed permission prompt (small on a desktop) or a
      // slow Mac would leave "Finding where you are" up for good. After a
      // few seconds the walk starts from the rough location; if the exact
      // one comes later, the walk moves there.
      deadline = setTimeout(() => {
        if (!cancelled) fallback();
      }, LOCATE_WAIT_MS);
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          clearTimeout(deadline);
          if (cancelled) return;
          const point = { lat: coords.latitude, lng: coords.longitude };
          if (canStartAt(point, covered))
            setLocated({ point, fallback: false });
          else fallback();
        },
        () => {
          clearTimeout(deadline);
          if (!cancelled) fallback();
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
      );
    };
    if (ask) {
      locate();
    } else if (!navigator.permissions) {
      fallback();
    } else {
      // Not asking: the exact location only if it is already allowed;
      // otherwise the walk starts from the IP address.
      navigator.permissions
        .query({ name: "geolocation" })
        .then((status) => {
          if (cancelled) return;
          if (status.state === "granted") locate();
          else fallback();
        })
        .catch(() => {
          if (!cancelled) fallback();
        });
    }
    return () => {
      cancelled = true;
      clearTimeout(deadline);
    };
  }, [given, enabled, ready, covered, roughPoint, ask]);

  if (!enabled) return null;
  return given ? { point: given, fallback: false } : located;
}
