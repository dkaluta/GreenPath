import { useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { Popover } from "../../components";
import { Avatar } from "../../features/collection/Avatar";
import { useCollection } from "../../features/collection/hooks";
import { challengeFor, rankFor } from "../../features/collection/progress";
import {
  ALL_FILTERS_ON,
  AppMenu,
  BottomSheet,
  MapButton,
  MapControls,
  MapView,
  Rail,
  RailButton,
  useLocate,
  type MapFilter,
  type MapFilters,
  type MapHandle,
} from "../../features/map";
import { ClockIcon, LayersIcon, LocateIcon } from "../../features/map/icons";
import { useOpenNearby } from "../../features/map/startView";
import { placeName, type Place } from "../../features/places/search";
import { usePlaceSearch } from "../../features/places/usePlaceSearch";
import { useServerPlaces } from "../../features/places/useServerPlaces";
import { useOrigin } from "../../features/routes/hooks";
import { TreeAddIcon } from "../../features/verifications/icons";
import { WalkSetup } from "../../features/routes/WalkSetup";
import { LANG } from "../../lib/config";
import { useAuth } from "../../lib/auth";
import { fill } from "../../features/walks/format";
import { t } from "../../lib/i18n";
import { DESKTOP_QUERY, useMediaQuery } from "../../lib/useMediaQuery";
import {
  ChallengePill,
  FilterChips,
  FreeWalkPill,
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
 * Desktop: laid out like Google Maps, with a rail on the start side, a
 * floating search panel, filter chips along the top and the map controls in
 * the bottom end corner. Both mirror between right-to-left and left-to-right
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
  const [query, setQuery] = useState("");
  const [recents, setRecents] = useState(readRecents);
  const [filters, setFilters] = useState<MapFilters>(ALL_FILTERS_ON);
  /** Phone only: the search sheet, up while searching. */
  const [searching, setSearching] = useState(false);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const sheet = walkOpen ? "walk" : searching ? "search" : null;

  const { position, locate } = useLocate(mapRef);
  useOpenNearby(mapRef);
  const { user } = useAuth();
  const collection = useCollection({ enabled: Boolean(user) });
  const rank = rankFor(collection.data?.trees_verified ?? 0);
  const challenge = challengeFor(collection.data);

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
    setSheetExpanded(false);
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

  const pills = (
    <>
      <FreeWalkPill open={walkOpen} onOpen={openWalk} onClose={closeWalk} />
      <ChallengePill
        challenge={challenge}
        onClick={() => navigate("/collection")}
      />
    </>
  );

  if (isDesktop) {
    return (
      <div className={styles.desktop}>
        <Rail>
          <RailButton
            icon={<ClockIcon />}
            label={t.home.recents}
            onClick={() => {
              if (walkOpen) closeWalk();
              searchRef.current?.focus();
            }}
          />
        </Rail>

        <div className={styles.stage}>
          {map}

          <aside className={styles.panel} aria-label={t.home.searchLabel}>
            {searchBox}
            <div className={styles.pills}>{pills}</div>
            <div className={styles.panelBody}>
              {walkOpen ? <WalkSetup /> : destinationContent}
            </div>
          </aside>

          <FilterChips
            className={styles.desktopChips}
            filters={filters}
            onToggle={toggleFilter}
          />

          <Legend className={styles.desktopLegend} />

          <MapControls
            mapRef={mapRef}
            onLocate={locate}
            before={
              <Popover
                side="inline-start"
                title={t.map.filtersLabel}
                trigger={
                  <MapButton label={t.map.layers}>
                    <LayersIcon />
                  </MapButton>
                }
              >
                <FilterChips
                  className={styles.chipsColumn}
                  filters={filters}
                  onToggle={toggleFilter}
                />
              </Popover>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className={styles.phone}>
      {map}

      <div className={styles.phoneTop}>
        <div className={styles.searchRow}>
          {searchBox}
          <AppMenu
            trigger={
              <MapButton
                label={fill(t.progress.avatarLabel, {
                  level: rank.level,
                  rank: t.progress.ranks[rank.key],
                })}
                className={styles.profile}
              >
                <Avatar rank={rank} />
              </MapButton>
            }
          />
        </div>
        {pills}
      </div>

      {sheet ? null : (
        <div className={styles.phoneBottom}>
          <div className={styles.phoneButtons}>
            <MapButton
              label={t.contribute.button}
              onClick={() => navigate("/contribute")}
            >
              <TreeAddIcon />
            </MapButton>
            <MapButton label={t.map.myLocation} onClick={locate}>
              <LocateIcon />
            </MapButton>
          </div>
          <Legend />
        </div>
      )}

      {sheet ? (
        <BottomSheet
          title={sheet === "walk" ? t.walk.question : t.home.searchLabel}
          expanded={sheet === "walk" || sheetExpanded}
          onExpandedChange={setSheetExpanded}
          onClose={() => {
            setSearching(false);
            setSheetExpanded(false);
            if (walkOpen) closeWalk();
          }}
        >
          {sheet === "walk" ? (
            <WalkSetup heading={false} />
          ) : (
            destinationContent
          )}
        </BottomSheet>
      ) : null}
    </div>
  );
}

/** Rail plus panel plus gaps, in pixels: what the panel covers of the map. */
const PANEL_INSET = 400;
