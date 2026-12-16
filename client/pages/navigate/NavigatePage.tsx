import type { RouteRequest } from "@shared/schemas/route";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import {
  MapScreen,
  useUserLocation,
  type LngLat,
  type MapLine,
  type MapMarker,
} from "../../features/map";
import { directions, type Step } from "../../features/routes/directions";
import {
  formatDistance,
  formatDuration,
  formatShade,
  formatStep,
} from "../../features/routes/format";
import { useRoutes } from "../../features/routes/hooks";
import { tilesAlongLine } from "../../features/map/treesToVerify";
import {
  stopTreeFrom,
  useTreesToVerify,
} from "../../features/map/useTreesToVerify";
import {
  readNavigationState,
  rerouteRequest,
  type NavigationState,
} from "../../features/routes/navigation";
import {
  measureLine,
  ON_ROUTE,
  progressAlong,
  routeAhead,
  snapToLine,
  trackOffRoute,
  walkedPart,
  type OffRoute,
  type Snap,
} from "../../features/routes/progress";
import actions from "../../features/verifications/actions.module.css";
import type { StopTree } from "../../features/verifications/flow";
import { t } from "../../lib/i18n";
import styles from "./NavigatePage.module.css";
import { StopPrompt } from "./StopPrompt";
import { setMap3D } from "../../features/map/view3d";

/**
 * Figma 1058:685, navigation: turn-by-turn along the route chosen on
 * /route, which passes it as location state (NavigationState). A light card
 * across the top counts down to the next turn and says it; the sheet has
 * the time and distance left and the ways on. A tree to verify on the way,
 * tapped, opens the brown "עץ לאימות" panel over the map (StopPrompt)
 * while the walk goes on underneath.
 *
 * The person's location is snapped to the route (features/routes/
 * progress.ts) to know how far along they are and which step comes next.
 * Off the route for a while, they can ask for a new one from where they
 * are. Opened from a link there is no route in the state (a reload keeps
 * it), so the screen sends them back to the map.
 */
export default function NavigatePage() {
  // Navigation opens flat (2D); the map's 2D/3D button tilts it.
  useEffect(() => setMap3D(false), []);
  const location = useLocation();
  const state = readNavigationState(location.state);

  if (!state) {
    return (
      <MapScreen title={t.screens.navigate.title} back="/route">
        <p className={styles.detail}>{t.screens.navigate.noRoute}</p>
        <Link to="/" className={actions.primary}>
          {t.actions.backToMap}
        </Link>
      </MapScreen>
    );
  }
  // A new route (after leaving the old one) replaces the history entry, so
  // its key starts the tracking afresh.
  return <Navigation key={location.key} state={state} />;
}

/** Trees this close to the route, in metres, are on the way. */
const TREE_NEAR_ROUTE_M = 15;
/** A tree this close ahead, in metres, is being passed: not the next one. */
const PASSED_M = 5;

/**
 * One tree to verify in this many metres of route, as Ready for dev's
 * navigation spaces them (1058:685): every street tree would crowd it.
 */
const TREE_SPACING_M = 50;

/** The trees along the line, the first of each TREE_SPACING_M, in order. */
function spacedAlong<T extends { snap: { along: number } }>(trees: T[]): T[] {
  const kept: T[] = [];
  for (const tree of [...trees].sort((a, b) => a.snap.along - b.snap.along)) {
    const last = kept.at(-1);
    if (!last || tree.snap.along - last.snap.along >= TREE_SPACING_M) {
      kept.push(tree);
    }
  }
  return kept;
}

/**
 * The "עץ לאימות" panel opens by itself this close to the next tree, once
 * a tree (Figma 1058:685); a tapped tree's opens at any distance.
 */
const PROMPT_M = 30;

/** Vibrate once this close to a turn. */
const BUZZ_M = 20;

function Navigation({ state }: { state: NavigationState }) {
  const { route } = state;
  const navigate = useNavigate();
  const steps = useMemo(() => directions(route), [route]);
  const line = useMemo(() => measureLine(route.geometry.coordinates), [route]);

  const here = useUserLocation({ auto: false });
  const { start } = here;
  useEffect(() => start(), [start]);

  // Each new fix moves the person along the line. Stored with the fix it
  // came from, and updated while rendering (not in an effect), so the
  // screen never shows a fix without its place on the route.
  const [tracked, setTracked] = useState<{
    position: LngLat | null;
    snap: Snap | null;
    off: OffRoute;
  }>({ position: null, snap: null, off: ON_ROUTE });
  if (here.position !== tracked.position) {
    const snap = here.position
      ? snapToLine(line, here.position, tracked.snap?.along ?? 0)
      : null;
    setTracked({
      position: here.position,
      snap,
      off:
        snap && here.timestamp !== null
          ? trackOffRoute(
              tracked.off,
              snap.distance,
              here.accuracy,
              here.timestamp,
            )
          : tracked.off,
    });
  }
  const { snap, off } = tracked;

  const progress = progressAlong(line, steps, snap?.along ?? 0);
  const step = steps[progress.current];
  const next = progress.next === null ? null : steps[progress.next];
  const ahead = useMemo(
    () => (snap ? routeAhead(route, line, snap) : null),
    [route, line, snap],
  );

  // What is left is yellow, what is walked dotted (Figma 723:5958).
  const lines = useMemo<MapLine[]>(() => {
    if (!snap || !ahead)
      return [
        { id: "route", coordinates: route.geometry.coordinates, kind: "route" },
      ];
    return [
      { id: "walked", coordinates: walkedPart(line, snap), kind: "walked" },
      {
        id: "route",
        coordinates: ahead.route.geometry.coordinates,
        kind: "route",
      },
    ];
  }, [route, line, snap, ahead]);
  const markers = useMemo<MapMarker[]>(() => {
    const coords = route.geometry.coordinates;
    const start: MapMarker = {
      id: "start",
      position: coords[0],
      kind: "start",
    };
    return route.kind === "loop"
      ? [start]
      : [
          start,
          { id: "destination", position: coords.at(-1)!, kind: "destination" },
        ];
  }, [route]);

  // The trees to verify on the way, the next one ahead large and yellow.
  const tiles = useMemo(
    () => tilesAlongLine(route.geometry.coordinates),
    [route],
  );
  // Every tree along the way, as Ready for dev's navigation draws them.
  const toVerify = useTreesToVerify(tiles, { anySpecies: true });
  const onRoute = useMemo(
    () =>
      spacedAlong(
        toVerify.trees
          .map((tree) => ({ tree, snap: snapToLine(line, tree.position) }))
          .filter(({ snap }) => snap.distance <= TREE_NEAR_ROUTE_M),
      ),
    [toVerify, line],
  );
  const along = snap?.along ?? 0;
  const nextTree = useMemo(
    () =>
      onRoute
        // Ahead of the walker: the one they are passing is no longer next.
        .filter(({ snap }) => snap.along > along + PASSED_M)
        .sort((a, b) => a.snap.along - b.snap.along)[0] ?? null,
    [onRoute, along],
  );
  // The tree whose "עץ לאימות" panel is open, if any.
  const [stopTree, setStopTree] = useState<StopTree | null>(null);
  const closeStop = useCallback(() => setStopTree(null), []);
  // Walking up to the next tree opens its panel, once a tree: "Not now"
  // is not asked again. Worked out while rendering, as the fixes come.
  const [prompted, setPrompted] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  if (
    snap &&
    !off.off &&
    !progress.arrived &&
    nextTree &&
    !stopTree &&
    !prompted.has(nextTree.tree.id) &&
    nextTree.snap.along - along <= PROMPT_M
  ) {
    const record = toVerify.byId.get(nextTree.tree.id);
    setPrompted(new Set([...prompted, nextTree.tree.id]));
    if (record) {
      setStopTree(
        stopTreeFrom(record, {
          side: "ahead",
          metres: Math.max(0, nextTree.snap.along - along),
        }),
      );
    }
  }
  const verify = useMemo(
    () => ({
      trees: onRoute.map(({ tree }) => tree),
      next: nextTree?.tree.id ?? null,
      open: stopTree?.id ?? null,
      onSelect: (tree: { id: string }) => {
        const record = toVerify.byId.get(tree.id);
        const at = onRoute.find((t) => t.tree.id === tree.id);
        if (!record || !at) return;
        setStopTree(
          stopTreeFrom(record, {
            side: "ahead",
            metres: Math.abs(at.snap.along - along),
          }),
        );
      },
    }),
    [onRoute, nextTree, toVerify, along, stopTree],
  );
  const fit = useMemo<LngLat[]>(() => route.geometry.coordinates, [route]);

  useWakeLock(!progress.arrived);
  useBuzzAtTurns(progress.current, step, progress.toStep);

  // Leaving the route: a new one from here, on request.
  const [reroute, setReroute] = useState<RouteRequest | null>(null);
  const found = useRoutes(reroute);
  useEffect(() => {
    const routes = found.data?.routes;
    if (!routes || !reroute) return;
    const same = routes.find((r) => r.kind === route.kind) ?? routes[0];
    navigate("/navigate", {
      replace: true,
      state: {
        route: same,
        // A destination stays the same; a loop keeps its first request.
        request: reroute.kind === "destination" ? reroute : state.request,
      } satisfies NavigationState,
    });
  }, [found.data, reroute, route.kind, navigate, state.request]);
  const askReroute = () => {
    if (!here.position) return;
    const [lng, lat] = here.position;
    setReroute(rerouteRequest(state, { lat, lng }, progress.remaining));
  };

  const remaining = ahead?.length ?? line.total;
  const seconds =
    route.distance_m > 0
      ? (route.duration_s * remaining) / route.distance_m
      : 0;

  // The Figma's card: the count to the turn small above, the turn large.
  // Right at the turn the small line says what comes after it instead.
  const above =
    progress.arrived || progress.toStep < 5
      ? next && step.kind !== "depart"
        ? t.screens.navigate.then.replace("{step}", formatStep(next))
        : null
      : t.screens.navigate.inDistance.replace(
          "{distance}",
          formatDistance(progress.toStep),
        );
  const banner = (
    <div className={styles.banner} data-own-panes>
      <TurnIcon step={step} />
      <div className={styles.instruction}>
        {above ? <p className={styles.countdown}>{above}</p> : null}
        {/* Only the instruction is announced, not every metre of the count. */}
        <p className={styles.turn} aria-live="polite">
          {step.kind === "arrive" && !progress.arrived
            ? // On the last stretch: where it ends, not "you have arrived".
              t.screens.navigate.ahead[step.loop ? "start" : "destination"]
            : formatStep(step)}
        </p>
      </div>
    </div>
  );

  return (
    <>
      <MapScreen
        title={t.screens.navigate.title}
        back="/route"
        desktop="brown"
        lines={lines}
        markers={markers}
        fit={fit}
        userLocation={here.position}
        userLabel={
          progress.arrived
            ? null
            : t.screens.navigate.left.replace(
                "{distance}",
                formatDistance(ahead?.length ?? line.total),
              )
        }
        verify={verify}
        follow={here.position}
        banner={banner}
      >
        {/* While the tree panel is open it covers the sheet. The sheet keeps
            its content, hidden and out of reach, so it does not shrink
            under the panel as it rises: nothing behind it jumps. */}
        <div className={styles.sheetBody} inert={Boolean(stopTree)}>
          <>
            {progress.arrived ? null : (
              <p className={styles.numbers}>
                <span className={styles.time}>{formatDuration(seconds)}</span>
                <span className={styles.detail}>
                  {formatDistance(remaining)} ·{" "}
                  {formatShade(ahead?.shade ?? route.shade)}
                </span>
              </p>
            )}

            {here.error ? (
              <p className={styles.notice} role="alert">
                {here.error === "denied"
                  ? t.map.locationDenied
                  : t.map.locationUnavailable}
              </p>
            ) : !here.position ? (
              <p className={styles.detail}>{t.screens.navigate.locating}</p>
            ) : null}

            {off.off && !progress.arrived ? (
              <div className={styles.offRoute} role="alert">
                <p>
                  {found.isError
                    ? t.screens.navigate.rerouteFailed
                    : t.screens.navigate.offRoute}
                </p>
                <button
                  type="button"
                  className={actions.primary}
                  onClick={askReroute}
                  disabled={found.isFetching}
                >
                  {found.isFetching
                    ? t.screens.navigate.rerouting
                    : t.screens.navigate.reroute}
                </button>
              </div>
            ) : null}

            <nav className={styles.actions} aria-label={t.stub.next}>
              {progress.arrived ? (
                <Link to="/summary" className={actions.primary}>
                  {t.actions.finish}
                </Link>
              ) : (
                <>
                  <Link to="/navigate/stop" className={actions.secondary}>
                    {t.actions.stopHere}
                  </Link>
                  <Link to="/navigate/report" className={actions.secondary}>
                    {t.actions.report}
                  </Link>
                  <Link to="/summary" className={actions.secondary}>
                    {t.actions.finish}
                  </Link>
                </>
              )}
            </nav>
          </>
        </div>
      </MapScreen>
      {stopTree ? <StopPrompt tree={stopTree} onLater={closeStop} /> : null}
    </>
  );
}

/** Keeps the screen on while `on`, where the browser can. */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    const take = () => {
      if (document.visibilityState !== "visible" || lock) return;
      navigator.wakeLock
        .request("screen")
        .then((taken) => {
          if (done) void taken.release();
          else {
            lock = taken;
            taken.addEventListener("release", () => {
              if (lock === taken) lock = null;
            });
          }
        })
        .catch(() => {
          // Low battery or a browser setting: the screen may dim.
        });
    };
    take();
    // The browser lets go when the page is hidden; take it again on return.
    document.addEventListener("visibilitychange", take);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", take);
      void lock?.release();
    };
  }, [on]);
}

/** A short buzz as the person nears each turn, and at the end. */
function useBuzzAtTurns(current: number, step: Step, toStep: number) {
  const buzzed = useRef(-1);
  const near = step.kind !== "depart" && toStep <= BUZZ_M;
  useEffect(() => {
    if (!near || buzzed.current === current) return;
    buzzed.current = current;
    navigator.vibrate?.(step.kind === "arrive" ? [200, 100, 200] : 200);
  }, [near, current, step.kind]);
}

/**
 * The turn as an arrow. Turns are real-world directions, so the arrow does
 * not flip in right-to-left (docs/00-product.markdown).
 */
function TurnIcon({ step }: { step: Step }) {
  const turn = step.kind === "turn" ? step.turn : null;
  const left = turn?.toLowerCase().includes("left");
  // A plain turn is the Figma's arrow (a left turn), mirrored for right.
  if (turn === "left" || turn === "right")
    return (
      <span
        className={turn === "right" ? styles.turnRight : styles.turnLeft}
        aria-hidden="true"
      />
    );
  const path =
    step.kind === "arrive" ? (
      <>
        <path d="M12 21s-6-5.6-6-10.5a6 6 0 0 1 12 0C18 15.4 12 21 12 21z" />
        <circle cx="12" cy="10.5" r="2" />
      </>
    ) : turn === "slightRight" || turn === "slightLeft" ? (
      <path d="M8 21v-7l8-8M10 6h6v6" />
    ) : turn === "sharpRight" || turn === "sharpLeft" ? (
      <path d="M8 21V7l9 10M17 11v6h-6" />
    ) : (
      <path d="M12 21V4M6 10l6-6 6 6" />
    );
  return (
    <svg
      className={styles.icon}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <g transform={left ? "matrix(-1 0 0 1 24 0)" : undefined}>{path}</g>
    </svg>
  );
}
