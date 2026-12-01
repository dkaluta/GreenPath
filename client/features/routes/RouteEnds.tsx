import { useState } from "react";
import type { LatLng } from "@shared/schemas/route";
import { t } from "../../lib/i18n";
import { PlaceSearch, type ChosenPlace } from "../places/PlaceSearch";
import styles from "./RouteEnds.module.css";

/**
 * Where a walk goes from and to, as Apple Maps shows directions: two rows,
 * the start (a green dot) and the destination (a pin), each of which opens
 * a search to change it, and a button that swaps them.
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

  if (editing === "start") {
    return (
      <PlaceSearch
        label={t.walk.startFrom}
        placeholder={t.places.startPlaceholder}
        near={near}
        offerHere={start !== null}
        onChoose={(place) => {
          onStart(place);
          setEditing(null);
        }}
        onCancel={() => setEditing(null)}
      />
    );
  }

  if (editing === "destination") {
    return (
      <PlaceSearch
        label={t.route.destinationLabel}
        placeholder={t.places.destinationPlaceholder}
        near={near}
        onChoose={(place) => {
          if (place) onDestination(place);
          setEditing(null);
        }}
        onCancel={() => setEditing(null)}
      />
    );
  }

  return (
    <div className={styles.card}>
      <div className={styles.rows}>
        <button
          type="button"
          className={styles.row}
          onClick={() => setEditing("start")}
        >
          <span className={styles.startDot} aria-hidden="true" />
          <span className={styles.text}>
            <span className={styles.label}>{t.walk.startFrom}</span>
            <span className={styles.place} dir="auto">
              {start?.name ?? here}
            </span>
          </span>
        </button>
        <span className={styles.divider} aria-hidden="true" />
        <button
          type="button"
          className={styles.row}
          onClick={() => setEditing("destination")}
        >
          <span className={styles.pin} aria-hidden="true">
            <PinIcon />
          </span>
          <span className={styles.text}>
            <span className={styles.label}>{t.route.destinationLabel}</span>
            <span className={styles.place} dir="auto">
              {destination.name}
            </span>
          </span>
        </button>
      </div>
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
    </div>
  );
}

function PinIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" />
    </svg>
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
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M8 4v16M4 8l4-4 4 4M16 20V4M12 16l4 4 4-4" />
    </svg>
  );
}
