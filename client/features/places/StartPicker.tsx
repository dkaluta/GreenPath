import { useState } from "react";
import type { LatLng } from "@shared/schemas/route";
import { t } from "../../lib/i18n";
import { useOrigin } from "../routes/hooks";
import { PlaceSearch, type ChosenPlace } from "./PlaceSearch";
import styles from "./places.module.css";

/** A walk's start other than the person's location: a point and its name. */
export type Start = ChosenPlace;

/**
 * "מתחילים מ · המיקום שלך", and a way to change it: tap it, type a street,
 * and choose; or choose "your location" to go back to it. `value` null is
 * the person's own location, shown as `here` ("המיקום שלך(ם)" unless the
 * screen knows better, such as a rough location by IP). Streets near the
 * current start come first: the chosen street, else the person's location.
 */
export function StartPicker({
  value,
  onChange,
  here = t.walk.yourLocation,
}: {
  value: Start | null;
  onChange: (start: Start | null) => void;
  here?: string;
}) {
  const [picking, setPicking] = useState(false);
  const located = useOrigin(value, picking);
  const near: LatLng | null = located?.point ?? null;

  if (!picking) {
    return (
      <button
        type="button"
        className={styles.start}
        onClick={() => setPicking(true)}
      >
        <span className={styles.startText}>
          <span className={styles.startLabel}>{t.walk.startFrom}</span>
          <span className={styles.startPlace} dir="auto">
            {value?.name ?? here}
          </span>
        </span>
        <span className={styles.change}>{t.places.change}</span>
      </button>
    );
  }

  return (
    <PlaceSearch
      label={t.walk.startFrom}
      placeholder={t.places.startPlaceholder}
      near={near}
      offerHere={value !== null}
      onChoose={(start) => {
        onChange(start);
        setPicking(false);
      }}
      onCancel={() => setPicking(false)}
    />
  );
}
