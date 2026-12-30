import type { RouteRequest } from "@shared/schemas/route";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import {
  MapScreen,
  useUserLocation,
  type LngLat,
  type MapLine,
  type MapMarker,
} from "../../features/map";
import { reachedTree } from "../../features/map/treesToVerify";
import { directions, type Step } from "../../features/routes/directions";
import {
  formatDistance,
  formatDuration,
  formatMoment,
  formatStep,
} from "../../features/routes/format";
import { useRoutes } from "../../features/routes/hooks";
import { stopTreeFrom } from "../../features/map/useTreesToVerify";
import { useTreesAlong } from "../../features/routes/treesAlong";
import { walkLines } from "../../features/routes/lines";
import {
  readNavigationState,
  rerouteRequest,
  type NavigationState,
} from "../../features/routes/navigation";
import {
  keepRoute,
  readKeptRoute,
  type KeptRoute,
} from "../../features/routes/keptRoute";
import {
  measureLine,
  ON_ROUTE,
  progressAlong,
  routeAhead,
  snapToLine,
  trackOffRoute,
  type OffRoute,
  type Snap,
} from "../../features/routes/progress";
import actions from "../../features/verifications/actions.module.css";
import type { StopTree } from "../../features/verifications/flow";
import { readWalk } from "../../features/walks/session";
import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import { DESKTOP_QUERY, useMediaQuery } from "../../lib/useMediaQuery";
import styles from "./NavigatePage.module.css";
import { StopPrompt } from "./StopPrompt";
import { recordFix, routeChanged } from "../../features/walks/session";
import {
  cancelLockScreenAlerts,
  scheduleLockScreenAlerts,
  walkAlert,
} from "../../features/walks/alert";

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
 * are. Opened from a link there is no route, so the screen sends them back
 * to the map.
 */
export default function NavigatePage() {
  const location = useLocation();
  // Back from a check, a report or the camera there is no route in the
  // state: the walk goes on along the one kept (features/routes/keptRoute).
  const [kept] = useState(readKeptRoute);
  const passed = readNavigationState(location.state);
  const state = passed ?? kept;

  // No walk going on (the app opened here, say): the opening screen.
  if (!state) return <Navigate to="/" replace />;
  // A new route (after leaving the old one) replaces the history entry, so
  // its key starts the tracking afresh.
  return (
    <Navigation key={location.key} state={state} from={resumed(passed, kept)} />
  );
}

/**
 * How far along the route to pick the walk up from: where it was left, when
 * this is the walk that was left; else its start.
 */
function resumed(passed: NavigationState | null, kept: KeptRoute | null) {
  return !passed ||
    JSON.stringify(passed.route.geometry) ===
      JSON.stringify(kept?.route.geometry)
    ? (kept?.along ?? 0)
    : 0;
}

/** A tree this close ahead, in metres, is being passed: not the next one. */
const PASSED_M = 5;

/**
 * The "עץ לאימות" panel opens by itself this close to the next tree, once
 * a tree (Figma 1058:685); a tapped tree's opens at any distance.
 */
const PROMPT_M = 30;

/** Walking pace, metres a second, when the route gives none. */
const WALK_PACE = 1.3;

/** At most this many trees ahead are handed to the server at a time. */
const LOCK_SCREEN_ALERTS = 10;

/** Vibrate once this close to a turn. */
const BUZZ_M = 20;

function Navigation({
  state,
  from,
}: {
  state: NavigationState;
  /** Metres along the route already walked, back from a check. */
  from: number;
}) {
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
    accuracy: number | null;
    snap: Snap | null;
    off: OffRoute;
  }>({ position: null, accuracy: null, snap: null, off: ON_ROUTE });
  if (here.position !== tracked.position) {
    const snap = here.position
      ? snapToLine(line, here.position, tracked.snap?.along ?? from)
      : null;
    setTracked({
      position: here.position,
      accuracy: here.accuracy,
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

  // The walk actually taken, for the summary: each fix adds the metres
  // since the last and, along this route, their shade (walks/walkShade.ts).
  // A new route (or a reload) starts measuring along it afresh.
  useEffect(() => routeChanged(), []);
  useEffect(() => {
    if (!tracked.position || !tracked.snap) return;
    recordFix(route, line, {
      point: tracked.position,
      accuracy: tracked.accuracy,
      snap: tracked.snap,
    });
  }, [tracked, route, line]);

  // Kept for the way back from a check (features/routes/keptRoute.ts).
  const reached = snap?.along ?? from;
  useEffect(
    () => keepRoute({ ...state, along: Math.round(reached) }),
    [state, reached],
  );

  const progress = progressAlong(line, steps, reached);
  const step = steps[progress.current];
  const next = progress.next === null ? null : steps[progress.next];
  const ahead = useMemo(
    () => (snap ? routeAhead(route, line, snap) : null),
    [route, line, snap],
  );

  // What is left is yellow, dashed where it is in the sun, what is walked
  // dotted (Figma 723:5958).
  const lines = useMemo<MapLine[]>(
    () => walkLines(route, line, snap),
    [route, line, snap],
  );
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

  // The trees to verify on the way, the one the person has reached large
  // and yellow.
  const toVerify = useTreesAlong(route.geometry.coordinates);
  const { onRoute } = toVerify;
  const along = reached;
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
  // The one they tapped, which the map has glided to.
  const [lookedAt, setLookedAt] = useState<string | null>(null);
  const closeStop = useCallback(() => setStopTree(null), []);
  // Walking up to the next tree opens its panel, once a tree: "Not now"
  // is not asked again. Worked out while rendering, as the fixes come.
  const [prompted, setPrompted] = useState<ReadonlySet<string>>(
    // Nor is a tree already checked on this walk.
    () => new Set(readWalk()?.trees.flatMap((tree) => tree.treeId ?? [])),
  );
  // The tree just walked up to, for the alert below.
  const [alert, setAlert] = useState<{
    id: string;
    metres: number;
    needsSpecies?: boolean;
  } | null>(null);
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
      const metres = Math.max(0, nextTree.snap.along - along);
      const { needsSpecies } = nextTree.tree;
      setStopTree(
        stopTreeFrom(record, { side: "ahead", metres }, needsSpecies),
      );
      setAlert({ id: nextTree.tree.id, metres, needsSpecies });
    }
  }
  // Walking up to it also chimes, buzzes and, with the page out of view,
  // notifies (features/walks/alert.ts). A tapped tree's panel does not.
  useEffect(() => {
    if (!alert) return;
    walkAlert({
      title: alert.needsSpecies
        ? t.verify.stop.whichTitle
        : t.verify.stop.title,
      body: t.verify.side.ahead.replace(
        "{distance}",
        formatDistance(alert.metres),
      ),
      tag: `verify-${alert.id}`,
    });
  }, [alert]);
  const yellow =
    reachedTree(
      onRoute.map(({ tree }) => tree),
      here.position,
    )?.id ?? null;
  const verify = useMemo(
    () => ({
      trees: onRoute.map(({ tree }) => tree),
      next: yellow,
      open: stopTree?.id ?? null,
      focus: STOP_VIEW,
      onSelect: (tree: { id: string }) => {
        const record = toVerify.byId.get(tree.id);
        const at = onRoute.find((t) => t.tree.id === tree.id);
        if (!record || !at) return;
        setLookedAt(tree.id);
        setStopTree(
          stopTreeFrom(
            record,
            {
              side: "ahead",
              metres: Math.abs(at.snap.along - along),
            },
            at.tree.needsSpecies,
          ),
        );
      },
    }),
    [onRoute, yellow, toVerify, along, stopTree],
  );
  const fit = useMemo<LngLat[]>(() => route.geometry.coordinates, [route]);

  useWakeLock(!progress.arrived);

  // The screen locked or the page out of view: the server alerts for the
  // trees still ahead, at when the walker should be PROMPT_M from each at
  // the route's pace (features/walks/alert.ts). Back in view, the page
  // geofences again itself.
  const lockScreen = useRef({
    onRoute,
    prompted,
    along,
    arrived: false,
    current: 0,
  });
  useLayoutEffect(() => {
    lockScreen.current = {
      onRoute,
      prompted,
      along,
      arrived: progress.arrived,
      current: progress.current,
    };
  });
  const pace =
    route.duration_s > 0 ? route.distance_m / route.duration_s : WALK_PACE;
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void cancelLockScreenAlerts();
        return;
      }
      const { onRoute, prompted, along, arrived, current } = lockScreen.current;
      if (arrived) return;
      const inSeconds = (metres: number) =>
        Math.round(Math.max(0, metres) / Math.max(pace, 0.3));
      const alerts = onRoute
        .filter(
          ({ tree, snap }) =>
            snap.along > along + PASSED_M && !prompted.has(tree.id),
        )
        .sort((a, b) => a.snap.along - b.snap.along)
        .slice(0, LOCK_SCREEN_ALERTS)
        .map(({ tree, snap }) => ({
          in_s: inSeconds(snap.along - along - PROMPT_M),
          title: t.verify.stop.title,
          body: t.verify.side.ahead.replace(
            "{distance}",
            formatDistance(Math.min(PROMPT_M, snap.along - along)),
          ),
          tag: `verify-${tree.id}`,
        }));
      // The turns ahead too, each BUZZ_M before it, as on the page.
      const turns = steps
        .map((step, n) => ({ step, n, at: line.along[step.at] }))
        .filter(
          ({ step, n, at }) =>
            n >= current && step.kind !== "depart" && at > along + PASSED_M,
        )
        .slice(0, LOCK_SCREEN_ALERTS)
        .map(({ step, n, at }) => ({
          in_s: inSeconds(at - along - BUZZ_M),
          title: formatStep(step),
          body: t.screens.navigate.inDistance.replace(
            "{distance}",
            formatDistance(Math.min(BUZZ_M, at - along)),
          ),
          tag: `turn-${n}`,
        }));
      void scheduleLockScreenAlerts([...alerts, ...turns]);
    };
    document.addEventListener("visibilitychange", onVisibility);
    // Leaving the walk (or the end of it): none left behind.
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      void cancelLockScreenAlerts();
    };
  }, [pace, steps, line]);
  useEffect(() => {
    if (progress.arrived) void cancelLockScreenAlerts();
  }, [progress.arrived]);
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

  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const now = useNow();
  const remaining = ahead?.length ?? line.total;
  // One small line under the numbers: the next tree, a kilometre, halfway.
  const moment = snap
    ? formatMoment({
        along,
        total: line.total,
        nextTreeM: nextTree ? nextTree.snap.along - along : null,
        checked: readWalk()?.trees.length ?? 0,
        arrived: progress.arrived,
      })
    : null;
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
        onTreeCard={closeStop}
        onEmptyTap={closeStop}
        // Not away from a tree they tapped, until its box closes.
        follow={stopTree && stopTree.id === lookedAt ? null : here.position}
        covered={Boolean(stopTree)}
        phone="card"
        // Not over the tree's panel, which stands where they are.
        report={stopTree ? undefined : "/navigate/report"}
        banner={
          isDesktop || progress.arrived ? (
            banner
          ) : (
            <div className={styles.top}>
              {banner}
              {/* In the walk's place: back from the summary is not
                  walking again. */}
              <Link to="/summary" replace className={styles.stop}>
                <span aria-hidden="true">{"<"}</span>
                {t.screens.navigate.stop}
              </Link>
            </div>
          )
        }
      >
        {/* While the tree panel is open it covers the sheet. The sheet keeps
            its content, hidden and out of reach, so it does not shrink
            under the panel as it rises: nothing behind it jumps. */}
        <div className={styles.sheetBody} inert={Boolean(stopTree)}>
          <>
            {progress.arrived ? null : (
              <p className={styles.numbers}>
                <span className={styles.time}>{formatDuration(seconds)}</span>
                <span className={styles.arrival}>
                  <span className={styles.visuallyHidden}>
                    {t.screens.navigate.arrival}{" "}
                  </span>
                  {clock.format(now + seconds * 1000)} ·{" "}
                  {formatDistance(remaining)}
                </span>
                {moment ? (
                  <span className={styles.moment}>{moment}</span>
                ) : null}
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

            {progress.arrived ? (
              <nav className={styles.actions} aria-label={t.stub.next}>
                <Link
                  to="/summary"
                  replace
                  state={{ arrived: state.route.kind !== "loop" }}
                  className={actions.primary}
                >
                  {t.actions.finish}
                </Link>
              </nav>
            ) : isDesktop ? (
              // On a phone: the round button over the box, and the pill
              // under the turn.
              <nav className={styles.actions} aria-label={t.stub.next}>
                <Link to="/navigate/report" className={actions.secondary}>
                  {t.actions.report}
                </Link>
                <Link to="/summary" replace className={actions.primary}>
                  {t.actions.finish}
                </Link>
              </nav>
            ) : null}
          </>
        </div>
      </MapScreen>
      {stopTree ? <StopPrompt tree={stopTree} onLater={closeStop} /> : null}
    </>
  );
}

/** A tapped tree stands clear of its box (StopPrompt). */
const STOP_VIEW = { bottom: 256 };

/** "12:45", the phone's own time. */
const clock = new Intl.DateTimeFormat(LANG, {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** The time now, looked at again every 15 s: standing still, arrival moves. */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);
  return now;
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

/**
 * As the person nears each turn, and the end: the turn's sound and a buzz,
 * and with the page out of view a notification (features/walks/alert.ts).
 */
function useBuzzAtTurns(current: number, step: Step, toStep: number) {
  const buzzed = useRef(-1);
  const near = step.kind !== "depart" && toStep <= BUZZ_M;
  useEffect(() => {
    if (!near || buzzed.current === current) return;
    buzzed.current = current;
    walkAlert({
      kind: "turn",
      title: formatStep(step),
      body: t.screens.navigate.inDistance.replace(
        "{distance}",
        formatDistance(toStep),
      ),
      tag: `turn-${current}`,
    });
    // Only once per turn, as it is reached: not again as the metres change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near, current, step]);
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
