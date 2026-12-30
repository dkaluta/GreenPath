import type { Route, RouteRequest } from "@shared/schemas/route";
import { directions, type Step } from "@client/features/routes/directions";
import {
  reachedTree,
  verifyTreeFrom,
} from "@client/features/map/treesToVerify";
import { walkLines } from "@client/features/routes/lines";
import { rerouteRequest } from "@client/features/routes/navigation";
import {
  measureLine,
  OFF_ROUTE_M,
  ON_ROUTE,
  pointAlong,
  progressAlong,
  routeAhead,
  snapToLine,
  spacedAlong,
  TREE_SPACING_M,
  trackOffRoute,
  type OffRoute,
  type Snap,
} from "@client/features/routes/progress";
import { useQuery } from "@tanstack/react-query";
import * as Location from "expo-location";
import * as Haptics from "expo-haptics";
import { useKeepAwake } from "expo-keep-awake";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { recordFix, routeChanged } from "@client/features/walks/session";
import { getRoutes } from "@/lib/api";
import { DIRECTION, fill, LANG, t } from "@/lib/i18n";
import { words } from "@/lib/words";
import { useLocation } from "@/map/location";
import type { LngLat, MapLine, MapMarker } from "@/map/MapView";
import type { WalkState } from "@/navigation/handoff";
import { readReported } from "@/navigation/reported";
import { turnSymbol } from "@/navigation/symbols";
import { alertTree, useTreePrompts } from "@/navigation/useTreePrompts";
import { useVoice, type Voice } from "@/navigation/useVoice";
import { useWalkActivity } from "@/navigation/useWalkActivity";
import { treeToSay, turnToSay, type TurnWords } from "@/navigation/voice";

/*
 * Turn by turn along a route, without the screen: where the person is on
 * the line, the step ahead and the words for it, leaving the route and the
 * new route from here, the trees to verify on the way, the spoken turns
 * (with earbuds in) or else the taps at each turn, and the Live Activity. The steps, the snapping and the rerouting
 * are the web's (client/features/routes/), so both apps guide the same
 * way. app/navigate.tsx (iOS) and app/navigate.android.tsx draw it.
 */

/** A tree this close ahead, in metres, is being passed: not the next one. */
const PASSED_M = 5;

/** A tap of the phone this close to each turn. */
const BUZZ_M = 20;

/** Distances as spoken: "40 מטרים", not "40 מ׳". */
const spokenMetres = new Intl.NumberFormat(LANG, {
  style: "unit",
  unit: "meter",
  unitDisplay: "long",
  maximumFractionDigits: 0,
});
const sayDistance = (m: number) => spokenMetres.format(m);

const TURN_WORDS: TurnWords = {
  template: t.screens.navigate.voice.turn,
  distance: sayDistance,
  step: (step) => words.formatStep(step),
};

export function useGuidance(
  state: WalkState,
  onNewRoute: (state: WalkState) => void,
) {
  useKeepAwake();
  const { route } = state;
  const steps = useMemo(() => directions(route), [route]);
  const line = useMemo(() => measureLine(route.geometry.coordinates), [route]);
  const here = useLocation(true, Location.Accuracy.BestForNavigation, true);

  // Each fix moves the person along the line; kept with the fix it came
  // from and updated while rendering, as on the web.
  // A new route from here: asked for when off the route, and at once when
  // the first fix shows the route starts somewhere else.
  const [reroute, setReroute] = useState<RouteRequest | null>(null);

  const [tracked, setTracked] = useState<{
    timestamp: number | null;
    snap: Snap | null;
    off: OffRoute;
  }>({ timestamp: null, snap: null, off: ON_ROUTE });
  if (here.status === "found" && here.timestamp !== tracked.timestamp) {
    const position: LngLat = [here.point.lng, here.point.lat];
    const snap = snapToLine(line, position, tracked.snap?.along ?? 0);
    if (
      tracked.timestamp === null &&
      snap.distance > OFF_ROUTE_M &&
      !state.fromHere
    ) {
      setReroute(rerouteRequest(state, here.point, line.total));
    }
    setTracked({
      timestamp: here.timestamp,
      snap,
      off: trackOffRoute(
        tracked.off,
        snap.distance,
        here.accuracy,
        here.timestamp,
      ),
    });
  }
  const { snap, off } = tracked;
  // The walk actually taken, for the summary: each fix adds the metres since
  // the last and, along this route, their shade. A new route from here
  // starts measuring along it afresh.
  useEffect(() => routeChanged(), []);
  useEffect(() => {
    if (!snap || here.status !== "found") return;
    recordFix(route, line, {
      point: [here.point.lng, here.point.lat],
      accuracy: here.accuracy,
      snap,
    });
    // Once per fix: the fix's time stands for it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracked.timestamp]);
  const progress = progressAlong(line, steps, snap?.along ?? 0);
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

  // Spoken with earbuds in (or when switched on); else a tap of the phone.
  const voice = useVoice();
  useSayTurns(voice, progress.current, step, progress.toStep, progress.arrived);
  useBuzzAtTurns(
    progress.current,
    step,
    progress.toStep,
    progress.arrived,
    voice.on,
  );

  const found = useQuery({
    queryKey: ["reroute", reroute],
    queryFn: ({ signal }) => getRoutes(reroute!, signal),
    enabled: reroute !== null,
  });
  useEffect(() => {
    const routes = found.data?.routes;
    if (!routes || !reroute) return;
    // מסלול הגילוי is the last loop; any other, the same kind as before.
    const same: Route =
      (state.discovery && reroute.kind === "free"
        ? routes.at(-1)
        : routes.find((r) => r.kind === route.kind)) ?? routes[0];
    onNewRoute({
      route: same,
      request: reroute.kind === "destination" ? reroute : state.request,
      discovery: state.discovery,
      fromHere: true,
    });
  }, [
    found.data,
    reroute,
    route.kind,
    state.request,
    state.discovery,
    onNewRoute,
  ]);

  const remaining = ahead?.length ?? line.total;
  const seconds =
    route.distance_m > 0
      ? (route.duration_s * remaining) / route.distance_m
      : 0;

  const instruction =
    step.kind === "arrive" && !progress.arrived
      ? t.screens.navigate.ahead[step.loop ? "start" : "destination"]
      : words.formatStep(step);

  const countdown =
    progress.arrived || progress.toStep < 5
      ? ""
      : fill(t.screens.navigate.inDistance, {
          distance: words.formatDistance(progress.toStep),
        });
  const detail = `${words.formatDistance(remaining)} · ${words.formatShade(ahead?.shade ?? route.shade)}`;

  // A tree to photograph just ahead: often on מסלול הגילוי, rarely
  // otherwise, never off the route or at a corner.
  const trees = useTreePrompts({
    route,
    line,
    along:
      snap && here.status === "found" && !off.off && !progress.arrived
        ? snap.along
        : null,
    now: tracked.timestamp ?? 0,
    discovery: state.discovery ?? false,
    quiet: voice.on,
  });
  const prompt = trees.prompt;
  // A new tree to check is said once, as it appears.
  const promptId = prompt?.tree.tree.id ?? null;
  useEffect(() => {
    if (!prompt) return;
    voice.say(
      treeToSay(
        t.screens.navigate.voice.tree,
        t.verify.side[prompt.tree.side],
        sayDistance(Math.round(prompt.distance / 10) * 10),
      ),
    );
    // Only for a new prompt, not as its distance counts down.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promptId]);
  // The trees to verify on the way, of any species and spaced along it as on
  // the web: a badge each, the one the person has reached large and yellow.
  const walkedTo = snap?.along ?? 0;
  // Spaced out, and each on the road where the route passes it, not beside
  // it where it grows, as the web's (features/routes/treesAlong.ts).
  const onRoute = useMemo(
    () =>
      spacedAlong(
        trees.onMap.flatMap((t) => {
          const tree = verifyTreeFrom(t.tree, { anySpecies: true });
          const snap = pointAlong(line, t.along);
          return tree
            ? [
                {
                  tree: { ...tree, position: snap.point },
                  snap,
                  // One that is asked about rather than its neighbour.
                  asked: verifyTreeFrom(t.tree) !== null,
                },
              ]
            : [];
        }),
        TREE_SPACING_M,
        ({ asked }) => asked,
      ),
    [trees.onMap, line],
  );
  const yellow =
    reachedTree(
      onRoute.map((t) => t.tree),
      here.status === "found" ? [here.point.lng, here.point.lat] : null,
    )?.id ?? null;
  // Its sound and taps as it turns yellow, once for each: most trees have no
  // species yet, so no prompt of their own (useTreePrompts.ts) has sounded.
  const heard = useRef(new Set<string>());
  useEffect(() => {
    if (promptId) heard.current.add(promptId);
    if (!yellow || heard.current.has(yellow)) return;
    heard.current.add(yellow);
    if (!voice.on) alertTree();
  }, [promptId, yellow, voice.on]);
  // One small line under the numbers (client/features/routes/moments.ts):
  // the next tree, a kilometre, halfway, the trees reported on this walk.
  const [reportedBefore] = useState(() => readReported().size);
  const nextAlong = onRoute.find((t) => t.snap.along > walkedTo + PASSED_M)
    ?.snap.along;
  const moment =
    snap && here.status === "found"
      ? words.formatMoment({
          along: walkedTo,
          total: line.total,
          nextTreeM:
            prompt?.distance ??
            (nextAlong === undefined ? null : nextAlong - walkedTo),
          checked: Math.max(0, readReported().size - reportedBefore),
          arrived: progress.arrived,
        })
      : null;
  const verify = useMemo(
    () => ({
      trees: onRoute.map((t) => t.tree),
      next: yellow,
      onSelect: (tree: { id: string }) => photograph(tree.id),
    }),
    // photograph is made anew each render; it only reads `trees.dismiss`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onRoute, yellow],
  );
  const promptDetail = prompt
    ? fill(t.verify.side[prompt.tree.side], {
        distance: words.formatDistance(Math.round(prompt.distance)),
      })
    : "";
  const photograph = (treeId?: string) => {
    void Haptics.selectionAsync();
    trees.dismiss();
    if (treeId) router.push({ pathname: "/check", params: { tree: treeId } });
    else router.push("/contribute");
  };

  useWalkActivity(
    here.status === "found"
      ? {
          instruction,
          countdown,
          symbol: turnSymbol(step),
          time: words.formatDuration(seconds),
          detail,
          distance: prompt
            ? words.formatDistance(Math.round(prompt.distance))
            : progress.arrived
              ? ""
              : words.formatDistance(progress.toStep),
          rtl: DIRECTION === "rtl",
          prompt: prompt ? t.verify.stop.title : "",
          promptDetail,
          promptAction: prompt ? t.verify.stop.photograph : "",
          promptUrl: prompt
            ? `greenpath://check?tree=${encodeURIComponent(prompt.tree.tree.id)}`
            : "",
        }
      : null,
    progress.arrived,
  );

  return {
    route,
    line,
    here,
    progress,
    step,
    next,
    off,
    ahead,
    lines,
    markers,
    found,
    reroute,
    setReroute,
    remaining,
    seconds,
    moment,
    instruction,
    countdown,
    prompt,
    promptDetail,
    dismissPrompt: trees.dismiss,
    verify,
    photograph,
    voice,
  };
}

/** Each turn said once as the person nears it, while the voice is on. */
function useSayTurns(
  voice: Voice,
  current: number,
  step: Step,
  toStep: number,
  arrived: boolean,
) {
  const said = useRef<number | null>(null);
  const { on, say } = voice;
  useEffect(() => {
    if (!on || arrived) return;
    const text = turnToSay(current, step, toStep, said.current, TURN_WORDS);
    if (!text) return;
    said.current = current;
    say(text);
  }, [on, say, current, step, toStep, arrived]);
}

/**
 * A tap as the person nears each turn, unless the turn is spoken, and a
 * success tap at the end (the end is never spoken).
 */
function useBuzzAtTurns(
  current: number,
  step: Step,
  toStep: number,
  arrived: boolean,
  spoken: boolean,
) {
  const buzzed = useRef<number | null>(null);
  useEffect(() => {
    if (arrived) {
      if (buzzed.current !== -1) {
        buzzed.current = -1;
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        );
      }
      return;
    }
    if (step.kind !== "turn" || toStep > BUZZ_M || buzzed.current === current)
      return;
    buzzed.current = current;
    if (!spoken) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  }, [current, step.kind, toStep, arrived, spoken]);
}
