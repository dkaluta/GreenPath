import {
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { t } from "../../lib/i18n";
import { useBlockSize } from "../../lib/useBlockSize";
import { DESKTOP_QUERY, useMediaQuery } from "../../lib/useMediaQuery";
import { BottomSheet } from "./BottomSheet";
import { BackChevron, MapButton, MapControls } from "./chrome";
import { useBack, useLocate } from "./hooks";
import { ProfileMenu } from "../collection/ProfileMenu";
import { MapView, type MapHandle } from "./MapView";
import { useOpenNearby } from "./startView";
import type { LngLat, MapLine, MapMarker } from "./overlays";
import { RoundButtons } from "./RoundButtons";
import type { VerifyLayer } from "./verifyLayer";
import styles from "./MapScreen.module.css";

export type MapScreenProps = {
  /**
   * A box of the screen's own is where the phone's sheet is: the sheet
   * goes, so there is one box at a time.
   */
  covered?: boolean;
  /** The screen's name: the panel's or sheet's heading (an h1). */
  title: ReactNode;
  /**
   * The back button. A path is where it goes when there is no history to
   * go back to (the default, "/"); `false` hides it.
   */
  back?: string | false;
  /**
   * How it looks on a phone. "sheet" (the default): a bottom sheet over the
   * full-screen map, like walk setup and route choice in the wireframes.
   * "card": the same box, short, without a handle or a visible title, as
   * the walk's.
   * "page": a full-screen page with the back and menu buttons on top, like
   * the summary, match and collection wireframes.
   * "float": no sheet; `banner` floats across the top of the map and the
   * content floats at the bottom, as the Figma's route suggestions
   * (1058:525). Content past the element marked `data-peek-end` starts
   * below the screen's edge and scrolls up into view.
   */
  phone?: "sheet" | "card" | "page" | "float";
  /**
   * The pane the content sits on, on desktop: "light" (the default), the
   * Figma's solid #f5f5f5; "brown", its solid brown (the walking panel);
   * "float", none, for content that brings panes of its own (the route
   * cards). The title is always on a brown pane above it, and the banner
   * between them.
   */
  desktop?: "light" | "brown" | "float";
  /** Phone sheets only: start at full height instead of half. */
  expanded?: boolean;
  /** Drawn on the map: see client/features/map/index.ts. */
  lines?: readonly MapLine[];
  markers?: readonly MapMarker[];
  /** The map moves to show all of these whenever they change. */
  fit?: readonly LngLat[];
  /** Shows `fit` again when this changes: a tap on what is already shown. */
  fitAgain?: number;
  /** Says which line was tapped, by its id. */
  onLineClick?: (id: string) => void;
  /** Says which marker was tapped, by its id. */
  onMarkerClick?: (id: string) => void;
  /** A tap on the map itself, not on a marker or line. */
  onMapClick?: (point: LngLat) => void;
  /** The screen is a box over the map, and a tap outside closes it. */
  onTapOutside?: () => void;
  /** A tap on the map where nothing opens: see MapView. */
  onEmptyTap?: () => void;
  /**
   * The location dot. Leave out for the person's own location (shown once
   * they press "my location"); a screen that follows them passes its own.
   */
  userLocation?: LngLat | null;
  /** Beside the location dot: how far is left on a walk. */
  userLabel?: string | null;
  /** Trees waiting to be verified: see MapView. */
  verify?: VerifyLayer;
  /** A street tree's card opened: see MapView. */
  onTreeCard?: () => void;
  /** The map keeps this point in view, moving whenever it changes. */
  follow?: LngLat | null;
  /**
   * Phones: a card across the top of the map in place of the back and menu
   * buttons, such as the next turn while navigating. Desktop: above the
   * panel's content.
   */
  banner?: ReactNode;
  /**
   * Phone sheets and cards: the map's round buttons over the box, my
   * location and a report, which opens this path.
   */
  report?: string;
  /** The map, for what the props do not cover (for example a snapshot). */
  mapRef?: Ref<Pick<MapHandle, "snapshot" | "printSnapshot">>;
  children: ReactNode;
};

/**
 * A screen that opens over the map, in the same frame as the home screen.
 *
 * Desktop (as Google Maps shows directions and place details): the map
 * behind and the screen in a floating panel on the start side, with the location and zoom buttons in the bottom end corner.
 * Phone (as Apple Maps): the map fills the screen, round back and menu
 * buttons float on top, and the screen is a bottom sheet, or a full page
 * for the screens the wireframes draw that way.
 *
 *     <MapScreen title={t.screens.walk.title} back="/">
 *       ...the screen's content...
 *     </MapScreen>
 *
 * Everything mirrors between right-to-left and left-to-right through
 * logical CSS properties alone.
 */
export function MapScreen({
  title,
  back = "/",
  phone = "sheet",
  desktop = "light",
  expanded: startExpanded = false,
  lines,
  markers,
  fit,
  fitAgain = 0,
  onLineClick,
  onMarkerClick,
  onMapClick,
  onTapOutside,
  onEmptyTap,
  userLocation,
  userLabel,
  verify,
  onTreeCard,
  follow,
  banner,
  report,
  covered = false,
  mapRef: outerMapRef,
  children,
}: MapScreenProps) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const mapRef = useRef<MapHandle>(null);
  const titleId = useId();
  const goBack = useBack(back || "/");
  const { position, locate } = useLocate(mapRef);
  useOpenNearby(mapRef);
  const [expanded, setExpanded] = useState(startExpanded);
  // How much of the map the floating cards cover (phone="float").
  const [peek, setPeek] = useState(300);
  const floatTop = useRef<HTMLDivElement>(null);
  const topSize = useBlockSize(floatTop, 129, isDesktop);
  // How tall the sheet really is: a short one leaves more of the map.
  const sheet = useRef<HTMLElement>(null);
  const sheetSize = useBlockSize(
    sheet,
    Math.round(window.innerHeight * 0.45),
    isDesktop,
  );
  useImperativeHandle(
    outerMapRef,
    () => ({
      snapshot: () => mapRef.current?.snapshot() ?? null,
      printSnapshot: async (options) =>
        (await mapRef.current?.printSnapshot(options)) ?? null,
    }),
    [],
  );

  // Show the whole of `fit` whenever its points change (by value).
  const fitKey = fit?.map((point) => point.join(",")).join(";") ?? "";
  const latestFit = useRef(fit);
  useLayoutEffect(() => {
    latestFit.current = fit;
  });
  useEffect(() => {
    const points = latestFit.current;
    if (!points || points.length === 0) return;
    // Next frame, so new points and the panel they resize are one glide.
    const frame = requestAnimationFrame(() =>
      mapRef.current?.fitTo([...points]),
    );
    return () => cancelAnimationFrame(frame);
  }, [fitKey, fitAgain, isDesktop, peek]);

  const [followLng, followLat] = follow ?? [];
  useEffect(() => {
    if (followLng === undefined || followLat === undefined) return;
    mapRef.current?.flyTo([followLng, followLat]);
  }, [followLng, followLat]);

  const backButton =
    back === false ? null : (
      <MapButton label={t.nav.back} className={styles.back} onClick={goBack}>
        <BackChevron />
      </MapButton>
    );

  const menuButton = <ProfileMenu />;

  if (!isDesktop && phone === "page") {
    return (
      <main className={styles.page} aria-labelledby={titleId}>
        <header className={styles.pageHeader}>
          {backButton}
          <h1 id={titleId} className={styles.pageTitle}>
            {title}
          </h1>
          {menuButton}
        </header>
        <div className={styles.pageBody}>{children}</div>
      </main>
    );
  }

  const map = (
    <MapView
      ref={mapRef}
      lines={lines}
      markers={markers}
      onLineClick={onLineClick}
      onMarkerClick={onMarkerClick}
      onMapClick={onMapClick}
      onTapOutside={onTapOutside}
      onEmptyTap={onEmptyTap}
      userLocation={userLocation === undefined ? position : userLocation}
      userLabel={userLabel}
      verify={verify}
      onTreeCard={(change) => {
        if (change === "opened") onTreeCard?.();
      }}
      credit={isDesktop ? "end" : "start"}
      insets={
        isDesktop
          ? { start: PANEL_INSET, top: 16, bottom: 16 }
          : {
              top: phone === "float" ? 21 + topSize : banner ? 160 : 80,
              bottom:
                phone === "float"
                  ? Math.min(peek, window.innerHeight - 260)
                  : Math.min(
                      sheetSize + 15,
                      Math.round(window.innerHeight * 0.6),
                    ),
            }
      }
    />
  );

  if (isDesktop) {
    return (
      <div className={styles.desktop}>
        <div className={styles.stage}>{map}</div>
        <main
          className={
            desktop === "light"
              ? `${styles.column} ${styles.lightColumn}`
              : styles.column
          }
          aria-labelledby={titleId}
        >
          {desktop !== "light" && banner ? (
            // Panes of its own with fields across the top (the route's
            // start and destination, the next turn): as the phone's
            // frames, the round back
            // button beside them and no title pane over them, which would
            // stack two brown bars. The title stays, for screen readers.
            <>
              <h1 id={titleId} className={styles.visuallyHidden}>
                {title}
              </h1>
              <div className={styles.panelTop}>
                {backButton}
                <div className={styles.panelTopBanner}>{banner}</div>
                {/* The menu at the row's end, where the home screen has
                    its profile ring beside the search. */}
                <div className={styles.panelMenu}>{menuButton}</div>
              </div>
            </>
          ) : (
            <>
              <header className={styles.panelHeader}>
                {back === false ? null : (
                  <button
                    type="button"
                    className={styles.panelBack}
                    aria-label={t.nav.back}
                    title={t.nav.back}
                    onClick={goBack}
                  >
                    <BackChevron />
                  </button>
                )}
                <h1 id={titleId} className={styles.panelTitle}>
                  {title}
                </h1>
                <div className={styles.panelMenu}>{menuButton}</div>
              </header>
              {banner ? (
                <div className={styles.panelBanner}>{banner}</div>
              ) : null}
            </>
          )}
          <div className={`${styles.panelBody} ${styles[desktop]}`}>
            {children}
          </div>
        </main>
        <MapControls mapRef={mapRef} onLocate={locate} />
      </div>
    );
  }

  if (phone === "float") {
    return (
      <main className={styles.phone} aria-labelledby={titleId}>
        {map}
        <h1 id={titleId} className={styles.visuallyHidden}>
          {title}
        </h1>
        {/* The Figma draws no way back here; the app's round back button
            stands at the start of the fields. */}
        {banner || backButton ? (
          <div ref={floatTop} className={styles.floatTop}>
            {backButton}
            {banner ? <div className={styles.floatBanner}>{banner}</div> : null}
          </div>
        ) : null}
        <FloatBottom onPeek={setPeek}>{children}</FloatBottom>
      </main>
    );
  }

  return (
    <main className={styles.phone}>
      {map}
      <div className={styles.phoneTop}>
        {banner ?? (
          <>
            {backButton ?? <span />}
            {menuButton}
          </>
        )}
      </div>
      <BottomSheet
        ref={sheet}
        title={title}
        heading="h1"
        tone={desktop === "brown" ? "brown" : "light"}
        plain={phone === "card"}
        className={covered ? styles.covered : styles.uncovered}
        above={
          report ? (
            <RoundButtons
              onLocate={locate}
              report={report}
              reportLabel={t.actions.report}
            />
          ) : null
        }
        expanded={expanded}
        onExpandedChange={setExpanded}
      >
        <div className={styles.stack}>{children}</div>
      </BottomSheet>
    </main>
  );
}

/**
 * The content floating at the bottom of the map (phone="float"). It shows
 * up to the end of the element marked `data-peek-end` (all of it when none
 * is marked); the rest scrolls up from below. A spacer above the content
 * lets the map through, so only the content itself takes touches.
 */
function FloatBottom({
  children,
  onPeek,
}: {
  children: ReactNode;
  /** Told how tall the part in sight is, in pixels. */
  onPeek: (height: number) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [spacer, setSpacer] = useState(0);
  useLayoutEffect(() => {
    const outer = scroller.current;
    const inner = content.current;
    if (!outer || !inner) return;
    const measure = () => {
      const end = inner.querySelector<HTMLElement>("[data-peek-end]");
      // Below the marked end, the same space as below all of it.
      const peek = end
        ? end.getBoundingClientRect().bottom -
          inner.getBoundingClientRect().top +
          parseFloat(getComputedStyle(inner).paddingBlockEnd)
        : inner.scrollHeight;
      setSpacer(Math.max(0, outer.clientHeight - peek));
      onPeek(Math.round(peek));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(outer);
    observer.observe(inner);
    return () => observer.disconnect();
  }, [onPeek]);
  return (
    <div ref={scroller} className={styles.floatBottom}>
      <div aria-hidden="true" style={{ blockSize: spacer, flex: "none" }} />
      <div ref={content} className={styles.floatContent}>
        {children}
      </div>
    </div>
  );
}

/** The column and its margins, in pixels: what the panes cover of the map. */
const PANEL_INSET = 440;
