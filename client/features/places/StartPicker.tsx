import { useRef, useState } from "react";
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
  label = t.walk.startFrom,
  action = t.places.change,
  classNames,
}: {
  value: Start | null;
  onChange: (start: Start | null) => void;
  here?: string;
  /** The small line over the place, "מתחילים מ" unless the screen says. */
  label?: string;
  /** The word at the end that opens the search, "שינוי" unless said. */
  action?: string;
  /** Styles for the closed field and its parts, in place of the default
      light box. */
  classNames?: { field: string; label: string; place: string; action: string };
}) {
  const [picking, setPicking] = useState(false);
  const field = useRef<HTMLButtonElement>(null);
  const located = useOrigin(value, picking);
  const near: LatLng | null = located?.point ?? null;

  return (
    <>
      <button
        ref={field}
        type="button"
        className={classNames?.field ?? styles.start}
        aria-haspopup="dialog"
        onClick={() => setPicking(true)}
      >
        <span className={styles.startText}>
          <span className={classNames?.label ?? styles.startLabel}>
            {label}
          </span>
          <span className={classNames?.place ?? styles.startPlace} dir="auto">
            {value?.name ?? here}
          </span>
        </span>
        <span className={classNames?.action ?? styles.change}>{action}</span>
      </button>
      {picking ? (
        <PlaceSearch
          field={field}
          label={label}
          placeholder={t.places.startPlaceholder}
          near={near}
          here={value === null ? "chosen" : "offered"}
          onChoose={onChange}
          onClosed={() => setPicking(false)}
        />
      ) : null}
    </>
  );
}
