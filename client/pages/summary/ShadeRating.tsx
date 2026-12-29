import { SHADE_RATINGS } from "@shared/schemas/walk";
import { useState } from "react";
import { fill, formatNumber } from "../../features/walks/format";
import { useRateWalk } from "../../features/walks/hooks";
import { t } from "../../lib/i18n";
import styles from "./ShadeRating.module.css";

/**
 * "Was the route really shaded?" (Figma 1762:29026): five circles, from not
 * at all to all the way, saved with the walk as one is pressed. The words at
 * the two ends are ours: the Figma's circles do not say which end is which.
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
    <fieldset className={styles.card}>
      <legend className={styles.question}>{words.question}</legend>
      <div className={styles.scale}>
        <span className={styles.end} aria-hidden="true">
          {words.least}
        </span>
        {SHADE_RATINGS.map((rating) => (
          <label key={rating} className={styles.choice}>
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
        <span className={styles.end} aria-hidden="true">
          {words.most}
        </span>
      </div>
      <p className={styles.note} role="status">
        {rate.isError ? words.failed : kept ? words.thanks : words.why}
      </p>
    </fieldset>
  );
}
