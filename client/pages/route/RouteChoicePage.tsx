import {
  latLngSchema,
  walkTargetSchema,
  type LatLng,
  type Route,
  type RoutePreference,
  type RouteRequest,
  type WalkTarget,
} from "@shared/schemas/route";
import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button, Spinner } from "../../components";
import {
  formatDistance,
  formatDuration,
  formatShade,
  formatTrees,
} from "../../features/routes/format";
import { MapScreen, type LngLat, type MapMarker } from "../../features/map";
import { useOrigin, useRoutes } from "../../features/routes/hooks";
import { routeLines } from "../../features/routes/lines";
import styles from "../../features/routes/screen.module.css";
import { ApiRequestError } from "../../lib/api";
import { t } from "../../lib/i18n";
import { usePreference } from "../../lib/winter";

/** Borochov junction to Givatayim park, for trying the screen out. */
const EXAMPLE = "/route?from=32.0647,34.8074&to=32.0776,34.8142";

/**
 * Screen 3, choose a route (wireframe 100:112): two to four routes with
 * their time and share of shade, shadiest first. In winter mode
 * (client/lib/winter.ts) they are ranked by sun instead, sunniest first,
 * with their share of sun.
 *
 *   /route?to=lat,lng[&from=lat,lng]   to a destination
 *   /route?walk=minutes:30[&from=...]  a free walk (units: minutes, meters, steps)
 *
 * Without `from`, the walk starts where the person is, or in the middle of
 * Givatayim when they are elsewhere.
 *
 * The routes are drawn on the map: the chosen one in shaded (green) and
 * sunny stretches (in winter, warm sun and cold shade), the others faded; tapping one chooses it. The list is a
 * bottom sheet on phones and the floating panel on desktop.
 */
export default function RouteChoicePage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const from = useMemo(() => parsePoint(params.get("from")), [params]);
  const to = useMemo(() => parsePoint(params.get("to")), [params]);
  const walk = useMemo(() => parseWalk(params.get("walk")), [params]);
  const wanted = Boolean(to || walk);

  const origin = useOrigin(from, wanted);
  const preference = usePreference();
  const request = useMemo<RouteRequest | null>(() => {
    if (!origin) return null;
    if (walk)
      return { kind: "free", from: origin.point, target: walk, preference };
    if (to) return { kind: "destination", from: origin.point, to, preference };
    return null;
  }, [origin, walk, to, preference]);

  const query = useRoutes(request);
  const routes = useMemo(() => query.data?.routes ?? [], [query.data]);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const selected = routes.find((r) => r.id === chosenId) ?? routes[0];

  const lines = useMemo(
    () => routeLines(routes, selected, preference),
    [routes, selected, preference],
  );
  const markers = useMemo<MapMarker[]>(() => {
    const end = selected?.geometry.coordinates.at(-1);
    return end ? [{ id: "end", position: end, kind: "destination" }] : [];
  }, [selected]);
  const fit = useMemo<LngLat[]>(
    () => routes.flatMap((route) => route.geometry.coordinates),
    [routes],
  );

  return (
    <MapScreen
      title={
        walk
          ? preference === "sun"
            ? t.route.freeTitleSun
            : t.route.freeTitle
          : t.route.destinationTitle
      }
      back={walk ? "/walk" : "/"}
      expanded
      lines={lines}
      markers={markers}
      fit={fit}
      onLineClick={(id) => {
        const route = routes.find((r) => id.startsWith(`${r.id}:`));
        if (route) setChosenId(route.id);
      }}
    >
      {!wanted ? (
        <>
          <p className={styles.subtitle}>{t.route.noDestination}</p>
          <Link to={EXAMPLE}>{t.route.example}</Link>
        </>
      ) : !origin ? (
        <p className={styles.loading}>
          <Spinner /> {t.route.locating}
        </p>
      ) : query.isPending ? (
        <p className={styles.loading}>
          <Spinner />{" "}
          {preference === "sun" ? t.route.loadingSun : t.route.loading}
        </p>
      ) : query.isError ? (
        isOutside(query.error) ? (
          <p className={styles.error} role="alert">
            {t.route.outsideArea}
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
        )
      ) : (
        <>
          {/* TODO(cities): when routing covers more cities than Givatayim,
          say here which city the walk is in (the other branch owns the
          city data; keep this screen visual until it lands). */}
          {origin.fallback ? (
            <p className={styles.note}>{t.route.pilotStart}</p>
          ) : null}
          <fieldset className={styles.options}>
            <legend className={styles.visuallyHidden}>{t.route.options}</legend>
            {routes.map((route, i) => (
              <RouteOption
                key={route.id}
                route={route}
                index={i}
                preference={preference}
                checked={route === selected}
                onChoose={() => setChosenId(route.id)}
              />
            ))}
          </fieldset>
          <Button
            size="lg"
            className={styles.primary}
            onClick={() =>
              navigate("/navigate", {
                state: { route: selected, preference },
              })
            }
          >
            {t.route.go}
          </Button>
          <p className={styles.credits}>{t.route.credits}</p>
        </>
      )}
    </MapScreen>
  );
}

function RouteOption({
  route,
  index,
  preference,
  checked,
  onChoose,
}: {
  route: Route;
  index: number;
  preference: RoutePreference;
  checked: boolean;
  onChoose: () => void;
}) {
  // Loops are all "loops"; the first one is the shadiest (or sunniest).
  const best = preference === "sun" ? "sunniest" : "shadiest";
  const kind = route.kind === "loop" && index === 0 ? best : route.kind;
  return (
    <label className={styles.option}>
      <input
        type="radio"
        name="route"
        value={route.id}
        checked={checked}
        onChange={onChoose}
      />
      <span className={styles.optionName}>
        <span className={styles.kind}>{t.route.kinds[kind]}</span>
        <span className={styles.detail}>
          {formatDistance(route.distance_m)} · {formatTrees(route.trees)}
        </span>
      </span>
      <span className={styles.optionNumbers}>
        <span className={styles.time}>{formatDuration(route.duration_s)}</span>
        <span className={styles.shade}>
          {formatShade(route.shade, preference)}
        </span>
      </span>
    </label>
  );
}

function isOutside(error: Error) {
  return (
    error instanceof ApiRequestError && error.code === "outside_pilot_area"
  );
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
