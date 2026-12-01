import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import { placeDetail, placeName, type Place } from "./search";
import styles from "./places.module.css";

/** Places to choose from: the name, and under it what and where it is. */
export function PlaceList({
  places,
  onPick,
}: {
  places: readonly Place[];
  onPick: (place: Place) => void;
}) {
  return (
    <ul className={styles.list}>
      {places.map((place) => (
        <li key={place.id}>
          <button
            type="button"
            className={styles.item}
            onClick={() => onPick(place)}
          >
            <span className={styles.name} dir="auto">
              {placeName(place, LANG)}
            </span>
            <span className={styles.city}>
              {placeDetail(place, LANG, t.places.kinds)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
