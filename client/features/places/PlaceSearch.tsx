import type { LatLng } from "@shared/schemas/route";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { DIRECTION, LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import { CheckIcon, ClockIcon, LocateIcon } from "../map/icons";
import { PinIcon } from "../routes/RouteIcons";
import { readRecents } from "./recents";
import { placeDetail, placeName, type Place } from "./search";
import { usePlaceSearch } from "./usePlaceSearch";
import { useServerPlaces } from "./useServerPlaces";
import styles from "./PlaceSearch.module.css";

/** A place someone chose: a point and its name. */
export type ChosenPlace = { lat: number; lng: number; name: string };

/** As long as the card takes to close (PlaceSearch.module.css, --move). */
const CLOSE_MS = 420;

/**
 * Typing a street or place and choosing one, for the start or the
 * destination of a walk. Streets near `near` come first.
 *
 * The `field` tapped grows into a card that fills the screen above the
 * keyboard, and the card shrinks back into it when done. Nothing on the
 * screen under it moves, and the card keeps its size whatever is found, so
 * nothing jumps while typing. It opens from the top, where a phone does not
 * have to scroll the page to show what is typed.
 *
 * Mount it to open it; it calls `onClosed` once it is back in its field,
 * after `onChoose` if a place was chosen.
 */
export function PlaceSearch({
  field,
  label,
  placeholder,
  near,
  here,
  onChoose,
  onClosed,
}: {
  field: RefObject<HTMLElement | null>;
  label: string;
  placeholder: string;
  near: LatLng | null;
  /**
   * Adds "your location" at the top, which chooses null; "chosen" when that
   * is what is chosen now.
   */
  here?: "offered" | "chosen";
  /** `found` is the place as the search knows it, to keep in the recents. */
  onChoose: (place: ChosenPlace | null, found?: Place) => void;
  onClosed: () => void;
}) {
  const [query, setQuery] = useState("");
  const [recents] = useState(readRecents);
  const { ready, results } = usePlaceSearch(
    query,
    near,
    useServerPlaces(query, near),
  );
  const recentsId = useId();
  const root = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const closing = useRef(false);
  const latestOnClosed = useRef(onClosed);
  useLayoutEffect(() => {
    latestOnClosed.current = onClosed;
  });

  // Before the first paint: over the field and looking like it, then open.
  // Focused in the same tap, or a phone would not bring up its keyboard.
  useLayoutEffect(() => {
    const card = root.current;
    const from = field.current;
    if (!card) return;
    const app = document.getElementById("root");
    card.dataset.state = "closed";
    if (from) standOver(card, ghost.current, from);
    void card.offsetHeight;
    card.dataset.state = "open";
    if (from) from.style.setProperty("visibility", "hidden");
    input.current?.focus({ preventScroll: true });
    if (app) app.inert = true;
    return () => {
      if (from) from.style.removeProperty("visibility");
      if (app) app.inert = false;
    };
  }, [field]);

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    input.current?.blur();
    // A frame later, once the field shows what was chosen.
    requestAnimationFrame(() => {
      const card = root.current;
      const to = field.current;
      if (!card) return;
      if (to) standOver(card, ghost.current, to);
      card.dataset.state = "closed";
      const still = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      timer.current = setTimeout(
        () => {
          latestOnClosed.current();
          // Its own effect has made the page live again by the next frame.
          requestAnimationFrame(() => to?.focus({ preventScroll: true }));
        },
        still ? 160 : CLOSE_MS,
      );
    });
  };

  const choose = (place: Place) => {
    if (closing.current) return;
    onChoose(
      { lat: place.lat, lng: place.lng, name: placeName(place, LANG) },
      place,
    );
    close();
  };

  const typed = query.trim() !== "";

  return createPortal(
    <div
      ref={root}
      className={styles.root}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onKeyDown={(event) => {
        if (event.key === "Escape") close();
      }}
    >
      <div className={styles.scrim} onClick={close} />
      <div className={styles.surface} />
      <div ref={ghost} className={styles.ghost} aria-hidden="true" inert />
      <div className={styles.content}>
        <form
          role="search"
          className={styles.bar}
          onSubmit={(event) => {
            event.preventDefault();
            if (results[0]) choose(results[0]);
          }}
        >
          <input
            ref={input}
            type="search"
            className={styles.input}
            dir={query ? "auto" : undefined}
            placeholder={placeholder}
            aria-label={label}
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <button type="button" className={styles.cancel} onClick={close}>
            {t.places.cancel}
          </button>
        </form>

        <div
          className={styles.results}
          // As in the phone's own lists: scrolling puts the keyboard away.
          onTouchMove={() => input.current?.blur()}
        >
          {here && !typed ? (
            <Row
              icon={<LocateIcon />}
              sun
              name={t.walk.yourLocation}
              chosen={here === "chosen"}
              onClick={() => {
                if (closing.current) return;
                if (here !== "chosen") onChoose(null);
                close();
              }}
            />
          ) : null}
          {!typed && recents.length ? (
            <section aria-labelledby={recentsId}>
              <h2 id={recentsId} className={styles.heading}>
                {t.home.recents}
              </h2>
              <Places places={recents} icon={<ClockIcon />} onPick={choose} />
            </section>
          ) : null}
          {typed && results.length ? (
            <Places places={results} icon={<PinIcon />} onPick={choose} />
          ) : null}
          {typed && !results.length ? (
            // After a moment: most searches answer before it would show.
            <p key={String(ready)} role="status" className={styles.none}>
              {ready ? t.home.noResults : t.home.searching}
            </p>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Places({
  places,
  icon,
  onPick,
}: {
  places: readonly Place[];
  icon: ReactNode;
  onPick: (place: Place) => void;
}) {
  return (
    <ul className={styles.list}>
      {places.map((place) => (
        <li key={place.id}>
          <Row
            icon={icon}
            name={placeName(place, LANG)}
            detail={placeDetail(place, LANG, t.places.kinds)}
            onClick={() => onPick(place)}
          />
        </li>
      ))}
    </ul>
  );
}

function Row({
  icon,
  name,
  detail,
  sun = false,
  chosen = false,
  onClick,
}: {
  icon: ReactNode;
  name: string;
  detail?: string;
  /** On the Figma's yellow, not its light blue. */
  sun?: boolean;
  chosen?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.row}
      aria-current={chosen || undefined}
      onClick={onClick}
    >
      <span className={sun ? `${styles.icon} ${styles.sun}` : styles.icon}>
        {icon}
      </span>
      <span className={styles.words}>
        <span className={styles.name} dir="auto">
          {name}
        </span>
        {detail ? <span className={styles.detail}>{detail}</span> : null}
      </span>
      {chosen ? <CheckIcon /> : null}
    </button>
  );
}

/**
 * Tells the closed card where the field is and how it looks, and puts a
 * copy of the field in `ghost`, whose words travel with the card.
 */
function standOver(
  card: HTMLElement,
  ghost: HTMLElement | null,
  field: HTMLElement,
) {
  // Around its middle at its own size: a pressed button is drawn smaller.
  const box = field.getBoundingClientRect();
  const width = field.offsetWidth;
  const height = field.offsetHeight;
  const left = box.left + (box.width - width) / 2;
  const look = getComputedStyle(field);
  const set = (name: string, value: string) =>
    card.style.setProperty(`--field-${name}`, value);
  set(
    "start",
    `${DIRECTION === "rtl" ? document.documentElement.clientWidth - left - width : left}px`,
  );
  set("top", `${box.top + (box.height - height) / 2}px`);
  set("width", `${width}px`);
  set("height", `${height}px`);
  set("radius", look.borderRadius);
  set("color", backgroundBehind(field));

  if (!ghost) return;
  const copy = field.cloneNode(true) as HTMLElement;
  copy.style.visibility = "";
  copy.removeAttribute("data-pressed");
  ghost.replaceChildren(copy);
}

/** The colour seen behind an element's words, its own or what it is on. */
function backgroundBehind(element: HTMLElement): string {
  for (let at: HTMLElement | null = element; at; at = at.parentElement) {
    const color = getComputedStyle(at).backgroundColor;
    if (color !== "transparent" && !/[,/]\s*0\)$/.test(color)) return color;
  }
  return "transparent";
}
