import type { Ref } from "react";
import { toggleDemoMode } from "../../features/demo/mode";
import { useLongPress } from "../../features/demo/useLongPress";
import { ClockIcon } from "../../features/map/icons";
import { PinIcon } from "../../features/routes/RouteIcons";
import { Invite } from "../../features/places/Invite";
import { PlaceList } from "../../features/places/PlaceList";
import type { Place } from "../../features/places/search";
import { cx } from "../../lib/cx";
import { t } from "../../lib/i18n";
import { greetingFor, greetingLineFor } from "../../lib/i18n/greetings";
import { useWeather } from "../../features/weather/useWeather";
import styles from "./HomePage.module.css";

/*
 * The floating controls the phone and desktop home layouts share. The ones
 * every map screen shares (the app menu, the round map buttons)
 * are in client/features/map/chrome.tsx.
 */

export function SearchBox({
  value,
  onChange,
  onSubmit,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  className?: string;
}) {
  return (
    <form
      role="search"
      className={cx(styles.search, className)}
      onSubmit={(event) => {
        event.preventDefault();
        const query = value.trim();
        if (query) onSubmit(query);
      }}
    >
      <button type="submit" className={styles.searchButton}>
        <SearchIcon />
        <span className={styles.visuallyHidden}>{t.home.search}</span>
      </button>
      <input
        type="search"
        // Typed text picks its own direction, but an empty field with
        // dir="auto" is left to right, which pushed the placeholder to the
        // wrong side in Hebrew and Arabic. Empty, it follows the page.
        dir={value ? "auto" : undefined}
        className={styles.searchInput}
        placeholder={t.home.searchPlaceholder}
        aria-label={t.home.searchLabel}
        enterKeyHint="search"
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </form>
  );
}

/**
 * The same field on a phone, where it only opens the search: typing is in
 * the card that grows out of it (features/places/PlaceSearch.tsx), so
 * nothing on the home screen moves for the keyboard.
 */
export function SearchField({
  ref,
  onOpen,
}: {
  ref: Ref<HTMLButtonElement>;
  onOpen: () => void;
}) {
  return (
    <button
      ref={ref}
      type="button"
      className={cx(styles.search, styles.searchField)}
      aria-label={t.home.searchLabel}
      aria-haspopup="dialog"
      onClick={onOpen}
    >
      <SearchIcon />
      <span className={styles.searchWords}>{t.home.searchPlaceholder}</span>
    </button>
  );
}

/** Figma Ready for dev, home (1058:970). */
function SearchIcon() {
  return (
    <svg
      width={22}
      height={22}
      viewBox="0 0 22 22"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="9" cy="9" r="5.7" strokeWidth="2.6" stroke="currentColor" />
      <path
        d="M14.5 14.5L19.5 19.5"
        strokeWidth="3"
        strokeLinecap="round"
        stroke="currentColor"
      />
    </svg>
  );
}

/**
 * Free walk, under the search (wireframe 644:27938): a pill that opens the
 * walk setup, and turns dark with a × while it is open, so nothing on the
 * screen disappears when switching between a destination and a free walk.
 */
export function FreeWalkPill({
  open,
  onOpen,
  onClose,
}: {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  if (open) {
    return (
      <button
        type="button"
        className={cx(styles.pill, styles.pillActive)}
        aria-label={t.home.closeFreeWalk}
        onClick={onClose}
      >
        <LoopIcon />
        {t.home.freeWalkActive}
        <span aria-hidden="true" className={styles.pillClose}>
          ×
        </span>
      </button>
    );
  }
  return (
    <button type="button" className={styles.pill} onClick={onOpen}>
      {t.home.freeWalkPill}
      <span aria-hidden="true" className={styles.pillChevron}>
        ›
      </span>
    </button>
  );
}

function LoopIcon() {
  return (
    <svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M20 12a8 8 0 1 1-2.34-5.66" />
      <path d="M20 4v5h-5" />
    </svg>
  );
}

/**
 * The brown panel along the bottom of home (Figma Ready for dev 1058:926):
 * A hello in yellow (no name: usernames run long) and a line about the sun. Holding it turns demo
 * mode on and off (features/demo/mode.ts), as the legend does on desktop.
 */
export function Greeting() {
  const hold = useLongPress(toggleDemoMode);
  const weather = useWeather();
  const mood = weather?.mood ?? null;
  return (
    <section className={styles.greeting} {...hold}>
      <h1 className={styles.greetingTitle}>{greetingFor(t.home, mood)}</h1>
      <p className={styles.greetingLine}>{greetingLineFor(t.home, weather)}</p>
    </section>
  );
}

/** The shaded-street key: a leaf-green line and its name. */
/** Holding it turns demo mode on and off (features/demo/mode.ts). */
export function Legend({ className }: { className?: string }) {
  const hold = useLongPress(toggleDemoMode);
  return (
    <p className={cx(styles.legend, className)} {...hold}>
      <span className={styles.legendLine} aria-hidden="true" />
      {t.map.legendShade}
    </p>
  );
}

/**
 * Under the search before anything is typed: the last places chosen, or,
 * until there are any, what can be searched for, beside the Figma's trees.
 */
export function Recents({
  recents,
  onPick,
}: {
  recents: readonly Place[];
  onPick: (place: Place) => void;
}) {
  if (recents.length === 0) return <Invite />;
  return (
    <section aria-label={t.home.recents}>
      <h2 className={styles.sectionTitle}>{t.home.recents}</h2>
      <PlaceList places={recents} icon={<ClockIcon />} onPick={onPick} />
    </section>
  );
}

/** The streets matching the search, as the person types. */
export function SearchResults({
  results,
  ready,
  onPick,
}: {
  results: readonly Place[];
  ready: boolean;
  onPick: (place: Place) => void;
}) {
  return (
    <section aria-label={t.home.results} aria-live="polite">
      {!ready ? (
        <p className={styles.muted}>{t.home.searching}</p>
      ) : results.length === 0 ? (
        <p className={styles.muted}>{t.home.noResults}</p>
      ) : (
        <PlaceList places={results} icon={<PinIcon />} onPick={onPick} />
      )}
    </section>
  );
}
