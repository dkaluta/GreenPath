import type { ReactNode } from "react";
import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import { CheckIcon } from "../map/icons";
import { placeDetail, placeName, type Place } from "./search";
import styles from "./places.module.css";

/** Places to choose from: the name, and under it what and where it is. */
export function PlaceList({
  places,
  icon,
  onPick,
}: {
  places: readonly Place[];
  /** What they are: a clock for the recent ones, a pin for a search's. */
  icon: ReactNode;
  onPick: (place: Place) => void;
}) {
  return (
    <ul className={styles.list}>
      {places.map((place) => (
        <li key={place.id}>
          <PlaceRow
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

export function PlaceRow({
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
