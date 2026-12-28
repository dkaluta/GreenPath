import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { ProfileMenu } from "../../features/collection/ProfileMenu";
import {
  MapControls,
  MapView,
  OPEN_RECENTS,
  useLocate,
  type LngLat,
  type MapHandle,
} from "../../features/map";
import { viewBounds } from "../../features/map/treesToVerify";
import { useTreesInView } from "../../features/map/useTreesInView";
import { stopTreeFrom } from "../../features/map/useTreesToVerify";
import { useOpenNearby } from "../../features/map/startView";
import { placeName, type Place } from "../../features/places/search";
import { usePlaceSearch } from "../../features/places/usePlaceSearch";
import { useServerPlaces } from "../../features/places/useServerPlaces";
import { useOrigin } from "../../features/routes/hooks";
import { WalkSetup } from "../../features/routes/WalkSetup";
import { ScanIcon } from "../../features/contributions/ScanIcon";
import { clearKeptRoute } from "../../features/routes/keptRoute";
import { LANG } from "../../lib/config";
import { cx } from "../../lib/cx";
import { t } from "../../lib/i18n";
import { useBlockSize } from "../../lib/useBlockSize";
import { DESKTOP_QUERY, useMediaQuery } from "../../lib/useMediaQuery";
import {
  FreeWalkPill,
  Greeting,
  Legend,
  Recents,
  SearchBox,
  SearchResults,
} from "./controls";
import styles from "./HomePage.module.css";
import { addRecent, readRecents } from "./recents";

/** How high the phone's greeting reaches, in pixels from the bottom. */
const GREETING_TOP = 145;

/**
 * Home: the map, full screen. Wireframe 644:27938 (28.11).
 *
 * Phone: floating on top, the search and "me" (the rank avatar, which opens
 * the menu with the guide first), then a free walk pill; my location and
 * photographing a tree over the greeting (Figma 1841:3736). The free walk setup opens at /walk as the full flow draws it
 * (Figma 1841:4204): a sky pane over the map, "חזרה" where the search was,
 * and the location button above the pane. The shaded-street key is at the bottom.
 * Desktop: the Figma's solid panes over the full-bleed map, as Google
 * Maps lays it out: a brown rail on the start side, a column beside it with
 * the search, the free walk and the brown greeting, and the map controls
 * in the bottom end corner. Both mirror between right-to-left and left-to-right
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
  // The map keeps clear of the walk pane, however tall it is.
  const walkPane = useRef<HTMLDivElement>(null);
  const walkHeight = useBlockSize(walkPane, 380, walkOpen);
  // The rail's recents button on another screen comes here to open them.
  const openRecents =
    (location.state as Record<string, unknown> | null)?.[OPEN_RECENTS] === true;
  useEffect(() => {
    if (!openRecents) return;
    searchRef.current?.focus();
    // Once: a reload or going back should not open them again.
    void navigate(location.pathname, { replace: true, state: null });
  }, [openRecents, navigate, location.pathname]);
  // The home map: no walk is going on, so there is none to come back to.
  useEffect(() => clearKeptRoute(), []);
  const [query, setQuery] = useState("");
  const [recents, setRecents] = useState(readRecents);
  /** Phone only: searching, with the recents or results dropped down under
      the field (the Figma's light card), not in a sheet the keyboard
      would cover. */
  const [searching, setSearching] = useState(false);
  const stopSearching = () => {
    setSearching(false);
    setQuery("");
    searchRef.current?.blur();
  };

  const { position, locate } = useLocate(mapRef);

  // The trees waiting to be verified around where the map is (Figma
  // 723:6364): pills far out, each tree close up; a tap opens its card.
  const toVerify = useTreesInView();
  const { trees, byId } = toVerify;
  const verify = useMemo(
    () => ({
      trees,
      cluster: true,
      onSelect: (tree: { id: string; position: LngLat }) => {
        const record = byId.get(tree.id);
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
    [trees, byId, navigate, position],
  );
  useOpenNearby(mapRef);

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
      userLocation={position}
      onWalkTo={([lng, lat], name) =>
        navigate(
          `/route?to=${lat.toFixed(6)},${lng.toFixed(6)}&name=${encodeURIComponent(name)}`,
        )
      }
      verify={verify}
      onMoveEnd={(center, zoom) =>
        toVerify.look(
          viewBounds(center, zoom, window.innerWidth, window.innerHeight),
          zoom,
        )
      }
      credit={isDesktop ? "end" : "start"}
      insets={
        isDesktop
          ? { start: PANEL_INSET, top: 64 }
          : // The greeting's top edge (HomePage.module.css, .greeting: 31px
            // up, 110px tall), so the "© OpenStreetMap" sits just above it.
            { top: 140, bottom: walkOpen ? walkHeight + 21 : GREETING_TOP }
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

  const profileButton = <ProfileMenu />;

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

        <Legend className={styles.desktopLegend} />

        <MapControls mapRef={mapRef} onLocate={locate} />
      </div>
    );
  }

  const locateButton = (
    <button
      type="button"
      className={styles.locate}
      aria-label={t.map.myLocation}
      title={t.map.myLocation}
      onClick={locate}
    >
      <svg width={18} height={18} viewBox="0 0 16 16" aria-hidden="true">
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
  );

  // Report a tree (the phone app's button too): the live camera.
  const reportLink = (
    <Link
      to="/contribute"
      className={styles.report}
      aria-label={t.contribute.button}
      title={t.contribute.button}
    >
      <ScanIcon />
    </Link>
  );

  return (
    <div className={styles.phone}>
      {map}

      <div className={styles.phoneTop}>
        {walkOpen ? (
          /* The free walk (full flow, 1363:4178): the profile and "חזרה"
             where the search was. */
          <div className={cx(styles.searchRow, styles.walkTop)}>
            <button
              type="button"
              className={styles.backPill}
              onClick={closeWalk}
            >
              <span aria-hidden="true">{"<"}</span>
              {t.nav.back}
            </button>
            {profileButton}
          </div>
        ) : (
          <>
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
          </>
        )}
      </div>

      {walkOpen ? (
        <div className={styles.walkBottom}>
          <div className={styles.walkButtons}>
            {locateButton}
            {reportLink}
          </div>
          <div ref={walkPane} className={styles.walkPane}>
            <WalkSetup />
          </div>
        </div>
      ) : searching ? null : (
        <>
          <div className={styles.mapButtons}>
            {locateButton}
            {reportLink}
          </div>
          <Greeting />
        </>
      )}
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
