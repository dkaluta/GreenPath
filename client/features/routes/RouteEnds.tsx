import { useRef, useState } from "react";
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
        <span className={styles.place} dir="auto">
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
        <span className={styles.place} dir="auto">
          {destination.name}
        </span>
      </button>
      <button
        type="button"
        className={styles.swap}
        aria-label={t.route.swap}
        title={t.route.swap}
        disabled={!canSwap}
        onClick={onSwap}
      >
        <SwapIcon />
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
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M8 4v16M4 8l4-4 4 4M16 20V4M12 16l4 4 4-4" />
    </svg>
  );
}
