import { SHADE_RATINGS } from "@shared/schemas/walk";
import { useState } from "react";
import { fill, formatNumber } from "../../features/walks/format";
import { useRateWalk } from "../../features/walks/hooks";
import { t } from "../../lib/i18n";
import styles from "./ShadeRating.module.css";

/**
 * "Was the route really shaded?" (Figma 1762:29026): five circles, from not
 * at all to all the way, saved with the walk as one is pressed. As in the
 * Figma they carry no words; a screen reader hears which end is which.
 */
export function ShadeRating({
  walkId,
  saved,
}: {
  walkId: string;
  saved: number | null;
}) {
  const rate = useRateWalk();
  const [chosen, setChosen] = useState(saved);
  // What is known to be saved, to go back to when saving fails.
  const [kept, setKept] = useState(saved);
  const words = t.summary.rating;

  function choose(rating: number) {
    setChosen(rating);
    rate.mutate(
      { id: walkId, rating },
      {
        onSuccess: () => setKept(rating),
        onError: () => setChosen(kept),
      },
    );
  }

  return (
    <div
      className={styles.card}
      role="radiogroup"
      aria-labelledby="shade-question"
    >
      {/* Not a <legend>: browsers set that across the card's top edge. */}
      <p id="shade-question" className={styles.question}>
        {words.question}
      </p>
      <div className={styles.scale}>
        {SHADE_RATINGS.map((rating) => (
          <label key={rating} className={styles.choice}>
            <svg
              className={styles.ring}
              viewBox="0 0 30 30"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              aria-hidden="true"
            >
              {/* The Figma's twelve dashes, one at the top. */}
              <circle
                cx={15}
                cy={15}
                r={14.25}
                pathLength={120}
                strokeDasharray="5.5 4.5"
                strokeDashoffset={2.75}
              />
            </svg>
            <input
              type="radio"
              name="shade-rating"
              value={rating}
              checked={chosen === rating}
              onChange={() => choose(rating)}
              aria-label={fill(words.option, {
                rating: formatNumber(rating),
                total: formatNumber(SHADE_RATINGS.length),
              })}
            />
          </label>
        ))}
      </div>
      <p className={styles.note} role="status">
        {rate.isError ? words.failed : kept ? words.thanks : words.why}
      </p>
    </div>
  );
}
