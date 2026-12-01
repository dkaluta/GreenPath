import { useId, useState } from "react";
import type { LatLng } from "@shared/schemas/route";
import { LANG } from "../../lib/config";
import { cx } from "../../lib/cx";
import { t } from "../../lib/i18n";
import { LocateIcon } from "../map/icons";
import { PlaceList } from "./PlaceList";
import { placeName } from "./search";
import { usePlaceSearch } from "./usePlaceSearch";
import { useServerPlaces } from "./useServerPlaces";
import styles from "./places.module.css";

/** A place someone chose: a point and its name. */
export type ChosenPlace = { lat: number; lng: number; name: string };

/**
 * Typing a street or place and choosing one, for the start or the
 * destination of a walk. Streets near `near` come first. `offerHere` adds
 * "your location" at the top, which chooses null.
 */
export function PlaceSearch({
  label,
  placeholder,
  near,
  offerHere = false,
  onChoose,
  onCancel,
}: {
  label: string;
  placeholder: string;
  near: LatLng | null;
  offerHere?: boolean;
  onChoose: (place: ChosenPlace | null) => void;
  onCancel: () => void;
}) {
  const [query, setQuery] = useState("");
  const { ready, results } = usePlaceSearch(
    query,
    near,
    useServerPlaces(query, near),
  );
  const inputId = useId();

  return (
    <div className={styles.picking}>
      <label htmlFor={inputId} className={styles.startLabel}>
        {label}
      </label>
      <form
        className={styles.inputRow}
        onSubmit={(event) => {
          event.preventDefault();
          const first = results[0];
          if (first) {
            onChoose({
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
          placeholder={placeholder}
          enterKeyHint="search"
          autoComplete="off"
          // The person just asked to type here.
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") onCancel();
          }}
        />
        <button type="button" className={styles.cancel} onClick={onCancel}>
          {t.places.cancel}
        </button>
      </form>

      {offerHere ? (
        <button
          type="button"
          className={cx(styles.item, styles.here)}
          onClick={() => onChoose(null)}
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
            onChoose({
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
