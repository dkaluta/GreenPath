import {
  latLngSchema,
  walkTargetSchema,
  walkTimeSchema,
  type LatLng,
  type Route,
  type RouteRequest,
  type WalkTarget,
} from "@shared/schemas/route";
import { COUNTRY_ID } from "@shared/schemas/city";
import { walkTime } from "@shared/sun";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button, Spinner, useToast } from "../../components";
import { directions } from "../../features/routes/directions";
import {
  formatClimb,
  formatGentle,
  formatDistance,
  formatDuration,
  formatNewTrees,
  formatTimeInShade,
  formatShade,
  formatStep,
  formatSunny,
  formatWalkValue,
} from "../../features/routes/format";
import {
  describeRoutes,
  type DescribedRoute,
} from "../../features/routes/names";
import { fill } from "../../features/walks/format";
import { startWalk } from "../../features/walks/session";
import { primeWalkAlerts } from "../../features/walks/alert";
import {
  MapScreen,
  useBack,
  type LngLat,
  type MapHandle,
  type MapMarker,
} from "../../features/map";
import { BackChevron } from "../../features/map/chrome";
import { StartPicker, type Start } from "../../features/places/StartPicker";
import { HillsChoice } from "../../features/routes/HillsChoice";
import { RouteEnds } from "../../features/routes/RouteEnds";
import { ClockIcon, ShadeIcon } from "../../features/routes/RouteIcons";
import { useHills } from "../../features/routes/hills";
import { useCoverage, useOrigin, useRoutes } from "../../features/routes/hooks";
import { OUTSIDE_CODES, outsideText } from "../../features/routes/outside";
import type { NavigationState } from "../../features/routes/navigation";
import { clearKeptRoute } from "../../features/routes/keptRoute";
import { routeLines } from "../../features/routes/lines";
import { useTreesAlong } from "../../features/routes/treesAlong";
import { shareUrl } from "../../features/routes/share";
import { readStart } from "../../features/routes/startParams";
import styles from "../../features/routes/screen.module.css";
import {
  accessNoteLine,
  accessSummary,
  routeAccessNotes,
} from "../../features/access/words";
import { TreeMorph } from "../../features/routes/TreeMorph";
import { ApiRequestError } from "../../lib/api";
import { LANG } from "../../lib/config";
import { canNavigateHere } from "../../lib/device";
import { t } from "../../lib/i18n";

/** Borochov junction to Givatayim park, for trying the screen out. */
const EXAMPLE = "/route?from=32.0647,34.8074&to=32.0776,34.8142";

/**
 * Screen 3, choose a route (wireframes 644:28141, 644:28453, 644:28495):
 * two to four routes with their time and share of shade, shadiest first,
 * named "המסלול הכי מוצל", "המסלול הירוק" and "המסלול המהיר" (or "מסלול
 * הגילוי" on a free walk; see features/routes/names.ts). Where even the
 * shadiest has little shade, it says so in a tag rather than a paragraph.
 * Each also shows its climb, and a switch above them asks for fewer
 * climbs (the default) or more (`&hills=seek`).
 *
 *   /route?to=lat,lng[&name=...][&from=lat,lng[&fromName=...]]   to a destination
 *   ...&toHere=1   the destination is the person's own location (after a swap)
 *   /route?walk=minutes:30[&from=...]  a free walk (units: minutes, meters, steps)
 *
 * Without `from`, the walk starts where the person is (asking for the
 * location if need be), or in the middle of Givatayim when they are
 * elsewhere. To a destination, the start and destination show as two rows,
 * as in Apple Maps: either can be changed, and they can be swapped.
 *
 * The routes are drawn on the map (Figma Ready for dev, 1841:3875): the
 * chosen one yellow, the others brown, each dashed where it is in the sun;
 * tapping one chooses it. On phones the start and destination (on a free
 * walk, its length) float across the top of the map and the route cards at
 * the bottom with "המשך" under them; the rest (the longest sunny stretch,
 * sharing, the climbs switch, the credits) scrolls up from below. On desktop
 * it is all in the floating panel.
 *
 * "יוצאים" (turn-by-turn) shows only on a phone walking from where it is
 * (features/routes/share.ts). Otherwise the screen offers sharing a link
 * to the same walk (`&route=d1` selects the route) and printing it: the
 * print sheet below is the map, the heading, the start and the chosen
 * route on one page.
 */
export default function RouteChoicePage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const from = useMemo(() => parsePoint(params.get("from")), [params]);
  const to = useMemo(() => parsePoint(params.get("to")), [params]);
  const walk = useMemo(() => parseWalk(params.get("walk")), [params]);
  /** When the walk starts: `?at=` (ISO 8601 with an offset), else now. */
  const atParam = params.get("at");
  const start = useMemo(() => {
    const given = readStart(params);
    // A shared link carries the sender's location without a name.
    return given && !params.get("fromName")?.trim()
      ? { ...given, name: t.route.sharedStart }
      : given;
  }, [params]);
  const changeStart = (next: Start | null) =>
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        if (next) {
          updated.set("from", `${next.lat},${next.lng}`);
          updated.set("fromName", next.name);
        } else {
          updated.delete("from");
          updated.delete("fromName");
        }
        return updated;
      },
      { replace: true },
    );
  /** The destination is the person's own location (after a swap). */
  const toHere = to !== null && params.get("toHere") === "1";
  /** The destination's name, from the search, for the heading. */
  const name = to
    ? toHere
      ? t.walk.yourLocation
      : params.get("name")?.trim()
    : undefined;
  const wanted = Boolean(to || walk);

  const origin = useOrigin(from, wanted, { ask: true });
  /** The start's name when no start was chosen. */
  const here = origin?.rough
    ? t.route.roughStartName
    : origin?.fallback
      ? t.route.startCenter
      : t.walk.yourLocation;
  // The whole country when the routing service is on, else the cities.
  const coverage = useCoverage().data;
  const country = coverage?.country ?? false;
  const hills = useHills();
  const request = useMemo<RouteRequest | null>(() => {
    if (!origin) return null;
    // The shade is for the hour the walk starts (shared/sun.ts).
    const at =
      atParam && walkTimeSchema.safeParse(atParam).success
        ? atParam
        : walkTime();
    if (walk)
      return { kind: "free", from: origin.point, target: walk, hills, at };
    if (to) return { kind: "destination", from: origin.point, to, hills, at };
    return null;
  }, [origin, walk, to, hills, atParam]);

  const query = useRoutes(request);
  const routes = useMemo(() => query.data?.routes ?? [], [query.data]);
  /** The hour whose building shadows the shade includes; null: trees only. */
  const shadeHour = query.data?.shade_hour ?? null;
  /** The city the routes were found in; none outside any town. */
  const cityRef = query.data?.city;
  const city =
    cityRef && cityRef.id !== COUNTRY_ID
      ? cityRef.name[LANG] || cityRef.name.he
      : null;
  const [chosenId, setChosenId] = useState(() => params.get("route"));

  /** Changes the ends of the walk: a new start, destination or both. */
  const changeEnds = (next: {
    from?: Start | null;
    to?: Start;
    toHere?: boolean;
  }) => {
    setChosenId(null);
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        updated.delete("route");
        if (next.from !== undefined) {
          if (next.from) {
            updated.set("from", `${next.from.lat},${next.from.lng}`);
            updated.set("fromName", next.from.name);
          } else {
            updated.delete("from");
            updated.delete("fromName");
          }
        }
        if (next.to) {
          updated.set("to", `${next.to.lat},${next.to.lng}`);
          updated.set("name", next.to.name);
          if (next.toHere) updated.set("toHere", "1");
          else updated.delete("toHere");
        }
        return updated;
      },
      { replace: true },
    );
  };
  const destination: Start | null = to
    ? { ...to, name: name || `${to.lat}, ${to.lng}` }
    : null;
  // The person's own location can only swap to the end when it is known.
  const canSwap =
    destination !== null &&
    (toHere || start !== null || (origin !== null && !origin.fallback));
  const swap = () => {
    if (!destination) return;
    if (toHere) {
      // Back to walking from here.
      changeEnds({ from: null, to: start ?? undefined, toHere: false });
    } else if (start) {
      changeEnds({ from: destination, to: start, toHere: false });
    } else if (origin && !origin.fallback) {
      changeEnds({
        from: destination,
        to: { ...origin.point, name: t.walk.yourLocation },
        toHere: true,
      });
    }
  };
  const selected = routes.find((r) => r.id === chosenId) ?? routes[0];
  const described = useMemo(() => describeRoutes(routes), [routes]);
  const chosen = described.find((option) => option.route === selected);

  // "Let's go" whenever there are routes, on a computer too and from a start
  // chosen elsewhere: the walking screen follows the person's location, asks
  // for it if need be, and offers a new route if they are off this one.
  const [phone] = useState(canNavigateHere);
  const canGo = origin !== null;

  const title = walk
    ? fill(t.route.freeHeading, { length: walkLength(walk) })
    : name
      ? fill(t.route.toPlace, { name })
      : t.route.destinationHeading;

  const toast = useToast();
  const share = async () => {
    if (!origin) return;
    const url = shareUrl(window.location.href, {
      to,
      name,
      walk,
      // A start without a name (from a shared link) stays without one.
      start: params.get("fromName")?.trim() ? start : null,
      origin: origin.point,
      hills,
      routeId: selected?.id,
    });
    if (navigator.share) {
      // Closing the share sheet rejects; there is nothing to say then.
      await navigator.share({ title, url }).catch(() => undefined);
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.add({ title: t.route.copied });
    } catch {
      toast.add({ title: t.route.copyFailed, type: "error" });
    }
  };

  // The WebGL map does not print, so a picture of it goes on the sheet,
  // in the light map style whatever the app's theme: paper is light.
  const mapRef = useRef<Pick<MapHandle, "snapshot" | "printSnapshot">>(null);
  const [mapImage, setMapImage] = useState<string | null>(null);
  const printing = useRef(false);
  const print = useCallback(async () => {
    if (printing.current) return;
    printing.current = true;
    try {
      const image =
        selected &&
        ((await mapRef.current?.printSnapshot({
          ...PRINT_MAP_PX,
          fit: selected.geometry.coordinates,
          lines: routeLines([selected], selected),
          markers: markersFor(selected),
          dot: selected.geometry.coordinates[0],
        })) ??
          null);
      flushSync(() => setMapImage(image));
      await document
        .querySelector<HTMLImageElement>("img[data-print-map]")
        ?.decode()
        .catch(() => undefined);
      window.print();
    } finally {
      printing.current = false;
    }
  }, [selected]);
  useEffect(() => {
    // ⌘P / Ctrl+P prints the same way as the button.
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "p") {
        event.preventDefault();
        void print();
      }
    };
    // The browser's own Print menu cannot wait for the light map: it gets
    // the map as it is on screen.
    const before = () => {
      if (printing.current) return;
      const image = mapRef.current?.snapshot() ?? null;
      flushSync(() => setMapImage(image));
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeprint", before);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeprint", before);
    };
  }, [print]);

  const lines = useMemo(() => routeLines(routes, selected), [routes, selected]);
  const markers = useMemo(() => markersFor(selected), [selected]);
  // The trees to check along the chosen route, the first one large and
  // yellow, as Ready for dev's routes (1058:525). Not tappable here.
  const { onRoute } = useTreesAlong(
    selected?.geometry.coordinates ?? NO_LINE,
    ROUTE_TREE_SPACING_M,
  );
  const length = selected?.distance_m ?? 0;
  const verify = useMemo(() => {
    // Not over the dot where the route starts, nor under the pin at its end.
    const ahead = onRoute.filter(
      ({ snap }) =>
        snap.along >= CLEAR_OF_ENDS_M && snap.along <= length - CLEAR_OF_ENDS_M,
    );
    return {
      trees: ahead.map(({ tree }) => tree),
      next: ahead[0]?.tree.id ?? null,
    };
  }, [onRoute, length]);
  const fit = useMemo<LngLat[]>(
    () => routes.flatMap((route) => route.geometry.coordinates),
    [routes],
  );

  // The start and destination: across the top of the map on phones.
  const ends = destination ? (
    <RouteEnds
      start={start}
      here={here}
      destination={destination}
      near={origin?.point ?? null}
      canSwap={canSwap}
      onStart={(next) =>
        changeEnds(
          // Starting from here again while the end is here: no swap.
          toHere && next === null ? { from: null } : { from: next },
        )
      }
      onDestination={(next) => changeEnds({ to: next, toHere: false })}
      onSwap={swap}
    />
  ) : walk ? (
    <WalkTitle walk={walk} accessible={hills === "gentle"} />
  ) : undefined;

  return (
    <MapScreen
      title={title}
      mapRef={mapRef}
      // A free walk's title is its own way back, to the length.
      back={walk ? false : "/"}
      phone="float"
      desktop="float"
      lines={lines}
      markers={markers}
      verify={verify}
      // The dot with its yellow halo where the chosen route starts.
      userLocation={selected?.geometry.coordinates[0] ?? null}
      fit={fit}
      banner={ends}
      onLineClick={(id) => {
        const route = routes.find((r) => id.startsWith(`${r.id}:`));
        if (route) setChosenId(route.id);
      }}
    >
      {!wanted ? (
        <div className={styles.status}>
          <p className={styles.subtitle}>{t.route.noDestination}</p>
          <Link to={EXAMPLE}>{t.route.example}</Link>
        </div>
      ) : !origin ? (
        <p className={`${styles.status} ${styles.loading}`}>
          <Spinner /> {t.route.locating}
        </p>
      ) : query.isPending ? (
        <div className={`${styles.status} ${styles.morphing}`}>
          <TreeMorph />
          <p>{t.route.loading}</p>
        </div>
      ) : query.isError ? (
        <div className={styles.status}>
          {isCode(query.error, "too_far") ? (
            <p className={styles.error} role="alert">
              {t.route.tooFar}
            </p>
          ) : isOutside(query.error) ? (
            <p className={styles.error} role="alert">
              {outsideText(
                t.route,
                request,
                coverage,
                (query.error as ApiRequestError).code,
              )}
            </p>
          ) : (
            <>
              <p className={styles.error} role="alert">
                {t.route.error}
              </p>
              <Button variant="secondary" onClick={() => void query.refetch()}>
                {t.route.retry}
              </Button>
            </>
          )}
          {/* A free walk's start is set with its length; when nothing was
              found from it, it can be changed right here. */}
          {walk ? (
            <StartPicker value={start} onChange={changeStart} here={here} />
          ) : null}
          <HillsChoice />
        </div>
      ) : (
        <>
          {origin.fallback ? (
            <p className={styles.note}>
              {origin.rough
                ? t.route.roughStart
                : country
                  ? t.route.pilotStartCountry
                  : t.route.pilotStart}
            </p>
          ) : null}
          {/* On phones the cards show, as in the Figma, with "יוצאים" just
              under them; the rest scrolls up from below. */}
          <fieldset className={styles.options}>
            <legend className={styles.visuallyHidden}>{t.route.options}</legend>
            {described.map((option) => (
              <RouteOption
                key={option.route.id}
                option={option}
                shadeHour={shadeHour}
                checked={option.route === selected}
                onChoose={() => setChosenId(option.route.id)}
              />
            ))}
          </fieldset>
          {/* The cards and "המשך" show whole above the bottom edge; the
              rest scrolls up from under it. */}
          <div className={styles.actions} data-peek-end>
            {canGo ? (
              <button
                type="button"
                className={styles.go}
                onClick={() => {
                  // Sound and notifications need a tap: this one.
                  primeWalkAlerts();
                  // A new walk, measured from here on, against this plan.
                  startWalk(selected?.shade ?? null);
                  clearKeptRoute();
                  navigate("/navigate", {
                    state: {
                      route: selected,
                      request: request ?? undefined,
                    } satisfies NavigationState,
                  });
                }}
              >
                {t.route.go}
              </button>
            ) : null}
          </div>
          {/* The key to the dashes on the chosen route: its sunny stretches,
              and how long the longest is. */}
          {selected ? (
            <p className={styles.sunnyKey}>
              <span className={styles.sunnySwatch} aria-hidden />
              {formatSunny(selected)}
            </p>
          ) : null}
          {/* Step-free: what people said about the pavement by the way,
              each on the map at its tree. */}
          {selected && routeAccessNotes(selected).length > 0 ? (
            <ul className={styles.accessNotes}>
              {routeAccessNotes(selected).map((note) => (
                <li
                  key={`${note.tree_id}:${note.phrase}`}
                  className={styles.accessNote}
                >
                  <span className={styles.accessSwatch} aria-hidden />
                  {accessNoteLine(t, note, LANG)}
                </li>
              ))}
            </ul>
          ) : null}
          {/* The Figma shows only the routes; sharing, printing, the
              climbs and the credits wait behind one quiet line. */}
          {/* Step-free where the graph has no stairs or benches yet: say
              that only the slopes were looked at. */}
          {hills === "gentle" &&
          routes.some((route) => route.stairs_m === undefined) ? (
            <p className={styles.note}>{t.hills.gentleUnknown}</p>
          ) : null}
          {/* Open when the walk is not the default one, so the choice
              that made these routes shows. */}
          <details className={styles.extras} open={hills !== "avoid"}>
            <summary className={styles.extrasToggle}>
              {t.route.moreOptions}
            </summary>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.action}
                onClick={() => void share()}
              >
                {t.route.share}
              </button>
              {phone ? null : (
                <button
                  type="button"
                  className={styles.action}
                  onClick={() => void print()}
                >
                  {t.route.print}
                </button>
              )}
            </div>
            <div className={styles.more}>
              <HillsChoice />
              {city ? (
                <p className={styles.subtitle}>
                  {fill(t.route.inCity, { city })}
                </p>
              ) : null}
              <p className={styles.credits}>{t.route.credits}</p>
            </div>
          </details>
          {chosen
            ? createPortal(
                <PrintSheet
                  title={title}
                  start={start?.name ?? here}
                  option={chosen}
                  shadeHour={shadeHour}
                  mapImage={mapImage}
                />,
                document.body,
              )
            : null}
        </>
      )}
    </MapScreen>
  );
}

/**
 * A route as Ready for dev's cards draw it (1841:3875, 1841:4350): its name,
 * with any tag beside it, and under it its time and the minutes of it in the
 * shade; the chosen one yellow. The share of shade, the longer detail and
 * the climb are read out.
 */
function RouteOption({
  option,
  shadeHour,
  checked,
  onChoose,
}: {
  option: DescribedRoute;
  shadeHour: number | null;
  checked: boolean;
  onChoose: () => void;
}) {
  const { route } = option;
  const newTrees = formatNewTrees(option);
  return (
    <label className={styles.option} data-route={option.name}>
      <input
        type="radio"
        name="route"
        value={route.id}
        checked={checked}
        onChange={onChoose}
      />
      <span className={styles.kindRow}>
        <span className={styles.kind}>{t.route.names[option.name]}</span>
        {option.lowShade ? (
          <span className={styles.tag}>{t.route.lowShade}</span>
        ) : null}
        {newTrees ? <span className={styles.tag}>{newTrees}</span> : null}
      </span>
      <span className={styles.optionDetail}>
        {fill(t.route.details.joined, {
          a: option.detail,
          b:
            formatGentle(route) ?? formatClimb(route.ascent_m, route.descent_m),
        })}
        {" · "}
        {formatSunny(route)}
        {accessSummary(t, route, LANG) ? (
          <>
            {" · "}
            {accessSummary(t, route, LANG)}
          </>
        ) : null}
        {" · "}
        {formatShade(route.shade, shadeHour)}
      </span>
      <span className={styles.metrics}>
        <span className={styles.metric}>
          <ClockIcon />
          {formatDuration(route.duration_s)}
        </span>
        <span className={styles.metric}>
          <ShadeIcon />
          {formatTimeInShade(route)}
        </span>
      </span>
    </label>
  );
}

/**
 * What a printed route is: hidden on screen, the only thing on the page in
 * print (screen.module.css hides every other child of <body>).
 */
function PrintSheet({
  title,
  start,
  option,
  shadeHour,
  mapImage,
}: {
  title: string;
  start: string;
  option: DescribedRoute;
  shadeHour: number | null;
  mapImage: string | null;
}) {
  const { route } = option;
  const steps = useMemo(() => directions(route), [route]);
  return (
    <article className={styles.printSheet}>
      <header className={styles.printHeader}>
        <h1 className={styles.printTitle}>{title}</h1>
        <p className={styles.printStart}>
          {fill(t.route.startLine, { name: start })}
        </p>
      </header>
      {mapImage ? (
        <img
          className={styles.printMap}
          src={mapImage}
          alt={t.route.map}
          data-print-map
        />
      ) : null}
      <div className={styles.printRoute}>
        <span className={styles.optionName}>
          <span className={styles.kind}>{t.route.names[option.name]}</span>
          <span className={styles.detail}>{option.detail}</span>
          <span className={styles.detail}>
            {formatGentle(route) ??
              formatClimb(route.ascent_m, route.descent_m)}
          </span>
          <span className={styles.detail}>{formatSunny(route)}</span>
        </span>
        <span className={styles.optionNumbers}>
          <span className={styles.time}>
            {formatDuration(route.duration_s)}
          </span>
          <span className={styles.shade}>
            {formatShade(route.shade, shadeHour)}
          </span>
        </span>
      </div>
      <section className={styles.printDirections}>
        <h2 className={styles.printSubtitle}>{t.directions.title}</h2>
        <ol className={styles.printSteps}>
          {steps.map((step) => (
            <li key={step.at} className={styles.printStep}>
              <span className={styles.printStepRow}>
                <span>{formatStep(step)}</span>
                {step.kind === "arrive" ? null : (
                  <span className={styles.detail}>
                    {formatDistance(step.distance_m)} ·{" "}
                    {formatShade(step.shade)}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ol>
      </section>
      <p className={styles.credits}>{t.route.credits}</p>
    </article>
  );
}

/**
 * "30 דק׳ הליכה חופשית" across the top of the map, a way back to the
 * length, with "מסלול נגיש" under it on a step-free walk (1841:4350).
 */
function WalkTitle({
  walk,
  accessible,
}: {
  walk: WalkTarget;
  accessible: boolean;
}) {
  const back = useBack("/walk");
  return (
    <div className={styles.walkTitle} data-own-panes>
      <button type="button" className={styles.walkTitleButton} onClick={back}>
        <BackChevron />
        <span>{fill(t.route.freeTitle, { length: walkLength(walk) })}</span>
      </button>
      {accessible ? (
        <span className={styles.accessible}>{t.route.accessible}</span>
      ) : null}
    </div>
  );
}

/** The destination marker at the end of the chosen route. */
/** No route yet: no line to find trees along. */
const NO_LINE: LngLat[] = [];

/**
 * Trees to check this close to either end, in metres, would cover the
 * start's dot or the destination's pin when the whole route is in view.
 */
const CLEAR_OF_ENDS_M = 80;

/**
 * One tree to check in this many metres of a route to choose: a handful
 * along it, as Ready for dev's routes (1058:525), not every one the walk
 * will ask about.
 */
const ROUTE_TREE_SPACING_M = 200;

function markersFor(route: Route | undefined): MapMarker[] {
  const end = route?.geometry.coordinates.at(-1);
  // Each note about the pavement once, at its tree.
  const trees = new Map<string, MapMarker>();
  for (const note of route ? routeAccessNotes(route) : [])
    trees.set(note.tree_id, {
      id: `access:${note.tree_id}`,
      position: [note.lng, note.lat],
      kind: "access",
    });
  return [
    ...trees.values(),
    ...(end
      ? [{ id: "end", position: end, kind: "destination" as const }]
      : []),
  ];
}

/**
 * The printed map's size in CSS pixels: 174 × 100 mm, the width of A4
 * inside 18 mm margins. screen.module.css gives .printMap the same size.
 */
const MM = 96 / 25.4;
const PRINT_MAP_PX = { width: 174 * MM, height: 100 * MM };

/** "30 דק׳", "2 ק״מ": the length asked for, for the screen's heading. */
function walkLength(walk: WalkTarget) {
  const { number, unit } = formatWalkValue(walk.unit, walk.value);
  return `${number} ${unit}`;
}

function isCode(error: Error, code: string) {
  return error instanceof ApiRequestError && error.code === code;
}

function isOutside(error: Error) {
  return error instanceof ApiRequestError && OUTSIDE_CODES.includes(error.code);
}

/** "32.07,34.81" -> { lat, lng }, or null. */
function parsePoint(value: string | null): LatLng | null {
  if (!value) return null;
  const [lat, lng] = value.split(",").map(Number);
  const result = latLngSchema.safeParse({ lat, lng });
  return result.success ? result.data : null;
}

/** "minutes:30" -> { unit, value }, or null. */
function parseWalk(value: string | null): WalkTarget | null {
  if (!value) return null;
  const [unit, amount] = value.split(":");
  const result = walkTargetSchema.safeParse({ unit, value: Number(amount) });
  return result.success ? result.data : null;
}
