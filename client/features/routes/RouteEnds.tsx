import { useLayoutEffect, useRef, useState } from "react";
import type { LatLng } from "@shared/schemas/route";
import { t } from "../../lib/i18n";
import { PlaceSearch, type ChosenPlace } from "../places/PlaceSearch";
import { PinIcon, StartDotIcon } from "./RouteIcons";
import styles from "./RouteEnds.module.css";

/**
 * Where a walk goes from and to, as the Figma's route suggestions (1058:525)
 * draw it: two fields, the start light with a yellow dot and the
 * destination dark with a pin. Each opens a search to change it; a small
 * round button in their end corner swaps them.
 *
 * `start` null is the person's own location, shown as `here`.
 */
export function RouteEnds({
  start,
  here,
  destination,
  near,
  canSwap,
  onStart,
  onDestination,
  onSwap,
}: {
  start: ChosenPlace | null;
  here: string;
  destination: ChosenPlace;
  /** Search results near here come first. */
  near: LatLng | null;
  canSwap: boolean;
  onStart: (start: ChosenPlace | null) => void;
  onDestination: (destination: ChosenPlace) => void;
  onSwap: () => void;
}) {
  const [editing, setEditing] = useState<"start" | "destination" | null>(null);

  const startField = useRef<HTMLButtonElement>(null);
  const destinationField = useRef<HTMLButtonElement>(null);

  // On a swap the arrows turn half round and each name slides in from the
  // field it was in.
  const [swaps, setSwaps] = useState(0);
  useLayoutEffect(() => {
    if (swaps === 0 || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    const slides = [startField, destinationField].map((field, i) =>
      field.current?.querySelector("[data-place]")?.animate(
        [
          { opacity: 0, transform: `translateY(${i === 0 ? 28 : -28}px)` },
          { opacity: 1, transform: "none" },
        ],
        { duration: 380, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      ),
    );
    return () => slides.forEach((slide) => slide?.cancel());
  }, [swaps]);

  return (
    <div className={styles.card} data-own-panes>
      <button
        ref={startField}
        type="button"
        aria-haspopup="dialog"
        className={`${styles.row} ${styles.start}`}
        onClick={() => setEditing("start")}
      >
        <span className={styles.icon}>
          <StartDotIcon />
        </span>
        <span className={styles.label}>{t.walk.startFrom}</span>
        <span className={styles.place} dir="auto" data-place>
          {start?.name ?? here}
        </span>
      </button>
      <button
        ref={destinationField}
        type="button"
        aria-haspopup="dialog"
        className={`${styles.row} ${styles.destination}`}
        onClick={() => setEditing("destination")}
      >
        <span className={styles.icon}>
          <PinIcon />
        </span>
        <span className={styles.label}>{t.route.destinationLabel}</span>
        <span className={styles.place} dir="auto" data-place>
          {destination.name}
        </span>
      </button>
      <button
        type="button"
        className={styles.swap}
        aria-label={t.route.swap}
        title={t.route.swap}
        disabled={!canSwap}
        onClick={() => {
          setSwaps((n) => n + 1);
          onSwap();
        }}
      >
        <span
          className={styles.swapIcon}
          style={{ rotate: `${swaps * 180}deg` }}
        >
          <SwapIcon />
        </span>
      </button>

      {editing === "start" ? (
        <PlaceSearch
          field={startField}
          label={t.walk.startFrom}
          placeholder={t.places.startPlaceholder}
          near={near}
          here={start === null ? "chosen" : "offered"}
          onChoose={onStart}
          onClosed={() => setEditing(null)}
        />
      ) : editing === "destination" ? (
        <PlaceSearch
          field={destinationField}
          label={t.route.destinationLabel}
          placeholder={t.places.destinationPlaceholder}
          near={near}
          onChoose={(place) => {
            if (place) onDestination(place);
          }}
          onClosed={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}

/** Up and down arrows: a real swap of two rows, so it does not flip in RTL. */
function SwapIcon() {
  return (
    <svg
      width="22"
      height="22"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M7.5 19V5M4 8.5 7.5 5 11 8.5M16.5 5v14M13 15.5l3.5 3.5 3.5-3.5" />
    </svg>
  );
}
