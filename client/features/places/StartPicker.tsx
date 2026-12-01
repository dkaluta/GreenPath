import { useId, useState } from "react";
import { LANG } from "../../lib/config";
import { cx } from "../../lib/cx";
import { t } from "../../lib/i18n";
import type { LatLng } from "@shared/schemas/route";
import { LocateIcon } from "../map/icons";
import { useOrigin } from "../routes/hooks";
import { PlaceList } from "./PlaceList";
import { placeName } from "./search";
import { usePlaceSearch } from "./usePlaceSearch";
import { useServerPlaces } from "./useServerPlaces";
import styles from "./places.module.css";

/** A walk's start other than the person's location: a point and its name. */
export type Start = { lat: number; lng: number; name: string };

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
  const [query, setQuery] = useState("");
  const located = useOrigin(value, picking);
  const near: LatLng | null = located?.point ?? null;
  const { ready, results } = usePlaceSearch(
    query,
    near,
    useServerPlaces(query, near),
  );
  const inputId = useId();

  const close = () => {
    setPicking(false);
    setQuery("");
  };
  const choose = (start: Start | null) => {
    onChange(start);
    close();
  };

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
    <div className={styles.picking}>
      <label htmlFor={inputId} className={styles.startLabel}>
        {t.walk.startFrom}
      </label>
      <form
        className={styles.inputRow}
        onSubmit={(event) => {
          event.preventDefault();
          const first = results[0];
          if (first) {
            choose({
              lat: first.lat,
              lng: first.lng,
              name: placeName(first, LANG),
            });
          }
        }}
      >
        <input
          id={inputId}
          type="search"
          className={styles.input}
          dir={query ? "auto" : undefined}
          placeholder={t.places.startPlaceholder}
          enterKeyHint="search"
          autoComplete="off"
          // The person just asked to type here.
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
          }}
        />
        <button type="button" className={styles.cancel} onClick={close}>
          {t.places.cancel}
        </button>
      </form>

      {value ? (
        <button
          type="button"
          className={cx(styles.item, styles.here)}
          onClick={() => choose(null)}
        >
          <LocateIcon />
          {t.walk.yourLocation}
        </button>
      ) : null}

      {query.trim() === "" ? null : !ready ? (
        <p className={styles.muted}>{t.home.searching}</p>
      ) : results.length === 0 ? (
        <p className={styles.muted}>{t.home.noResults}</p>
      ) : (
        <PlaceList
          places={results}
          onPick={(place) =>
            choose({
              lat: place.lat,
              lng: place.lng,
              name: placeName(place, LANG),
            })
          }
        />
      )}
    </div>
  );
}
