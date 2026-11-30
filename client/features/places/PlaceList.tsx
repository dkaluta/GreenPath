import { LANG } from "../../lib/config";
import { cityName, placeName, type Place } from "./search";
import styles from "./places.module.css";

/** Streets to choose from: the name, and the city under it. */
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
            <span className={styles.city}>{cityName(place.city, LANG)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
