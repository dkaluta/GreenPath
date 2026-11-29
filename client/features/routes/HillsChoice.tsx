import type { Hills } from "@shared/schemas/route";
import { useSearchParams } from "react-router";
import { t } from "../../lib/i18n";
import { useHills } from "./hills";
import styles from "./screen.module.css";

/** The choices shown; "ignore" is for the API only. */
const CHOICES = ["avoid", "seek"] as const satisfies readonly Hills[];

/** Fewer climbs or more climbs, as a two-way switch. */
export function HillsChoice() {
  const [params, setParams] = useSearchParams();
  const hills = useHills();
  return (
    <fieldset className={styles.segmented}>
      <legend className={styles.visuallyHidden}>{t.hills.label}</legend>
      {CHOICES.map((choice) => (
        <label key={choice} className={styles.segment}>
          <input
            type="radio"
            name="hills"
            value={choice}
            checked={hills === choice}
            onChange={() => {
              const next = new URLSearchParams(params);
              if (choice === "avoid") next.delete("hills");
              else next.set("hills", choice);
              setParams(next, { replace: true });
            }}
          />
          {t.hills[choice]}
        </label>
      ))}
    </fieldset>
  );
}
