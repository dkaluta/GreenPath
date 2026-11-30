import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import { cityName, formatPoint, placeName, type Place } from "./search";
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
            <span className={styles.city}>{placeDetail(place)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** "תחנה · רמת גן", "32.07120, 34.81050 · גבעתיים", or the city. */
function placeDetail(place: Place) {
  const city = place.city ? cityName(place.city, LANG) : "";
  const what =
    place.kind === "point"
      ? // Named by what is there, or by the point itself.
        place.name.he === formatPoint(place)
        ? ""
        : // Left to right, also among Hebrew or Arabic.
          `\u2066${formatPoint(place)}\u2069`
      : place.landmark
        ? t.places.kinds[place.landmark]
        : "";
  return [what, city].filter(Boolean).join(" · ");
}
