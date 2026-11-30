import { LANG } from "../../lib/config";
import { placeName, placeTown, type Place } from "./search";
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
            <span className={styles.city}>{placeTown(place, LANG)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
