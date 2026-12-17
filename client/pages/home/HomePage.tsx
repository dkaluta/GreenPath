import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { Avatar } from "../../features/collection/Avatar";
import { useCollection } from "../../features/collection/hooks";
import { rankFor } from "../../features/collection/progress";
import {
  AppMenu,
  BottomSheet,
  MapControls,
  MapView,
  OPEN_RECENTS,
  startFilters,
  useLocate,
  type MapFilter,
  type MapFilters,
  type LngLat,
  type MapHandle,
} from "../../features/map";
import {
  tilesForView,
  VERIFY_MIN_ZOOM,
  viewBounds,
} from "../../features/map/treesToVerify";
import {
  stopTreeFrom,
  useTreesToVerify,
} from "../../features/map/useTreesToVerify";
import { useOpenNearby } from "../../features/map/startView";
import { placeName, type Place } from "../../features/places/search";
import { usePlaceSearch } from "../../features/places/usePlaceSearch";
import { useServerPlaces } from "../../features/places/useServerPlaces";
import { useOrigin } from "../../features/routes/hooks";
import { WalkSetup } from "../../features/routes/WalkSetup";
import { LANG } from "../../lib/config";
import { useAuth } from "../../lib/auth";
import { fill } from "../../features/walks/format";
import { cx } from "../../lib/cx";
import { t } from "../../lib/i18n";
import { DESKTOP_QUERY, useMediaQuery } from "../../lib/useMediaQuery";
import {
  FilterChips,
  FreeWalkPill,
  Greeting,
  Legend,
  Recents,
  SearchBox,
  SearchResults,
} from "./controls";
import styles from "./HomePage.module.css";
import { addRecent, readRecents } from "./recents";

/**
 * Home: the map, full screen. Wireframe 644:27938 (28.11).
 *
 * Phone: floating on top, the search and "me" (the rank avatar, which opens
 * the menu with the guide first), then a free walk pill and the month's
 * challenge. The free walk setup (wireframe 644:28041) opens in a bottom
 * sheet at /walk, with the pill turned dark and a × to close it; nothing
 * else on the screen goes away. The shaded-street key is at the bottom.
 * Desktop: the Figma's solid panes over the full-bleed map, as Google
 * Maps lays it out: a brown rail on the start side, a column beside it with
 * the search, the free walk and the brown greeting, filter chips along the
 * top and the map controls in the bottom end corner. Both mirror between right-to-left and left-to-right
 * through logical CSS properties alone. The other screens open in the same
 * frame through <MapScreen> (client/features/map/MapScreen.tsx).
 */
export default function HomePage() {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const navigate = useNavigate();
  const mapRef = useRef<MapHandle>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const location = useLocation();
  const walkOpen = location.pathname === "/walk";
  // The rail's recents button on another screen comes here to open them.
  const openRecents =
    (location.state as Record<string, unknown> | null)?.[OPEN_RECENTS] === true;
  useEffect(() => {
    if (!openRecents) return;
    searchRef.current?.focus();
    // Once: a reload or going back should not open them again.
    void navigate(location.pathname, { replace: true, state: null });
  }, [openRecents, navigate, location.pathname]);
  const [query, setQuery] = useState("");
  const [recents, setRecents] = useState(readRecents);
  const [filters, setFilters] = useState<MapFilters>(startFilters);
  /** Phone only: searching, with the recents or results dropped down under
      the field (the Figma's light card), not in a sheet the keyboard
      would cover. */
  const [searching, setSearching] = useState(false);
  const sheet = walkOpen ? "walk" : null;
  const stopSearching = () => {
    setSearching(false);
    setQuery("");
    searchRef.current?.blur();
  };

  const { position, locate } = useLocate(mapRef);

  // The trees waiting to be verified around where the map is (Figma
  // 723:6364): pills far out, each tree close up; a tap opens its card.
  const [view, setView] = useState<{ center: LngLat; zoom: number } | null>(
    null,
  );
  const tiles = useMemo(
    () =>
      view && view.zoom >= VERIFY_MIN_ZOOM
        ? tilesForView(
            viewBounds(
              view.center,
              view.zoom,
              window.innerWidth,
              window.innerHeight,
            ),
          )
        : [],
    [view],
  );
  const toVerify = useTreesToVerify(tiles);
  const verify = useMemo(
    () => ({
      trees: toVerify.trees,
      cluster: true,
      onSelect: (tree: { id: string; position: LngLat }) => {
        const record = toVerify.byId.get(tree.id);
        if (!record) return;
        navigate("/navigate/stop", {
          state: {
            tree: stopTreeFrom(record, {
              side: "ahead",
              metres: position ? metresBetween(position, tree.position) : 0,
            }),
          },
        });
      },
    }),
    [toVerify, navigate, position],
  );
  useOpenNearby(mapRef);
  const { user } = useAuth();
  const collection = useCollection({ enabled: Boolean(user) });
  const rank = rankFor(collection.data?.trees_verified ?? 0);

  // Search the streets as the person types, the ones near where the walk
  // will start first: the person's location (or the middle of Givatayim
  // when they are outside the cities we cover, as /route does).
  const typing = query.trim() !== "";
  const origin = useOrigin(null, typing && !position);
  const near = useMemo(
    () =>
      position
        ? { lat: position[1], lng: position[0] }
        : (origin?.point ?? null),
    [position, origin],
  );
  const { ready, results } = usePlaceSearch(
    query,
    near,
    useServerPlaces(query, near),
  );

  const choose = (place: Place) => {
    setRecents(addRecent(place));
    setQuery("");
    setSearching(false);
    const to = `${place.lat},${place.lng}`;
    const name = encodeURIComponent(placeName(place, LANG));
    navigate(`/route?to=${to}&name=${name}`);
  };

  const openWalk = () => {
    setSearching(false);
    navigate("/walk");
  };
  const closeWalk = () => navigate("/", { replace: true });

  const toggleFilter = (filter: MapFilter) =>
    setFilters((current) => ({ ...current, [filter]: !current[filter] }));

  const searchBox = (
    <SearchBox
      inputRef={searchRef}
      value={query}
      onChange={setQuery}
      onSubmit={() => {
        if (results[0]) choose(results[0]);
      }}
      onFocus={() => {
        if (isDesktop) return;
        if (walkOpen) closeWalk();
        setSearching(true);
      }}
    />
  );

  const map = (
    <MapView
      ref={mapRef}
      filters={filters}
      userLocation={position}
      onWalkTo={([lng, lat], name) =>
        navigate(
          `/route?to=${lat.toFixed(6)},${lng.toFixed(6)}&name=${encodeURIComponent(name)}`,
        )
      }
      verify={verify}
      onMoveEnd={(center, zoom) => setView({ center, zoom })}
      attribution={isDesktop ? "end" : "start"}
      insets={
        isDesktop
          ? { start: PANEL_INSET, top: 64 }
          : { top: 140, bottom: sheet ? 240 : 0 }
      }
    />
  );

  const destinationContent = query.trim() ? (
    <SearchResults results={results} ready={ready} onPick={choose} />
  ) : (
    <>
      <p className={styles.hint}>{t.home.destinationHint}</p>
      <Recents recents={recents} onPick={choose} />
    </>
  );

  const profileButton = (
    <AppMenu
      trigger={
        <button
          type="button"
          className={styles.profile}
          aria-label={fill(t.progress.avatarLabel, {
            level: rank.level,
            rank: t.progress.ranks[rank.key],
          })}
        >
          <Avatar rank={rank} />
        </button>
      }
    />
  );

  const pills = (
    <FreeWalkPill open={walkOpen} onOpen={openWalk} onClose={closeWalk} />
  );

  if (isDesktop) {
    return (
      <div className={styles.desktop}>
        <div className={styles.stage}>{map}</div>

        {/* The phone's panes, docked in a column at the start side: the
            search and the free walk on top, the greeting at the bottom. */}
        <div className={styles.column}>
          <aside className={styles.panel} aria-label={t.home.searchLabel}>
            {/* The Figma's top bar (1058:954): the search, the profile
                ring beside it (the menu), the free walk under them. */}
            <div className={styles.searchRow}>
              {searchBox}
              {profileButton}
            </div>
            <div className={styles.pills}>{pills}</div>
            {/* The recents or results open under the search while it is
                in use, as a dropdown; the map stays clear otherwise. */}
            <div
              className={cx(
                styles.panelBody,
                walkOpen && styles.panelBodyBare,
                (walkOpen || query.trim()) && styles.panelBodyOpen,
              )}
            >
              {walkOpen ? <WalkSetup /> : destinationContent}
            </div>
          </aside>
          {/* Desktop says hello without the username. */}
          <Greeting />
        </div>

        <FilterChips
          className={styles.desktopChips}
          filters={filters}
          onToggle={toggleFilter}
        />

        <Legend className={styles.desktopLegend} />

        <MapControls mapRef={mapRef} onLocate={locate} />
      </div>
    );
  }

  return (
    <div className={styles.phone}>
      {map}

      <div className={styles.phoneTop}>
        <div className={styles.searchRow}>
          {searchBox}
          {searching ? (
            <button
              type="button"
              className={styles.cancelSearch}
              onClick={stopSearching}
            >
              {t.places.cancel}
            </button>
          ) : (
            profileButton
          )}
        </div>
        {searching ? (
          <div className={styles.dropdown}>{destinationContent}</div>
        ) : (
          pills
        )}
      </div>

      {sheet || searching ? null : (
        <>
          <button
            type="button"
            className={styles.locate}
            aria-label={t.map.myLocation}
            title={t.map.myLocation}
            onClick={locate}
          >
            <svg width={16} height={16} viewBox="0 0 16 16" aria-hidden="true">
              <circle
                cx="8"
                cy="8"
                r="7"
                fill="none"
                strokeWidth="2"
                stroke="currentColor"
              />
              <circle cx="8" cy="8" r="3" fill="currentColor" />
            </svg>
          </button>
          <Greeting />
        </>
      )}

      {sheet ? (
        <BottomSheet
          title={t.walk.question}
          tone="brown"
          expanded
          onExpandedChange={() => {}}
          onClose={closeWalk}
        >
          <WalkSetup heading={false} />
        </BottomSheet>
      ) : null}
    </div>
  );
}

/** The column and its margins, in pixels: what the panes cover of the map. */
const PANEL_INSET = 440;

/** Metres between two points, flat-earth: plenty for a street. */
function metresBetween([lng1, lat1]: LngLat, [lng2, lat2]: LngLat) {
  const x =
    (lng2 - lng1) * 111_320 * Math.cos((((lat1 + lat2) / 2) * Math.PI) / 180);
  const y = (lat2 - lat1) * 111_320;
  return Math.hypot(x, y);
}
