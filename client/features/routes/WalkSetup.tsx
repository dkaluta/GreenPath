import { WALK_LIMITS, type WalkUnit } from "@shared/schemas/route";
import { useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "../../components";
import { t } from "../../lib/i18n";
import { StartPicker, type Start } from "../places/StartPicker";
import { startParams } from "./startParams";
import { formatWalkValue } from "./format";
import styles from "./screen.module.css";

/** Time first: the wireframe's default. Steps stay valid in /route links. */
const UNITS: WalkUnit[] = ["minutes", "meters"];

/**
 * Free walk setup (wireframe 644:28041): where the walk starts, then how
 * long or how far, then find shaded loops on /route. Without `heading`
 * the question is left to the frame around it, such as a sheet's title. Shown in the home
 * screen's bottom sheet on phones and its panel on desktop.
 */
export function WalkSetup({ heading = true }: { heading?: boolean }) {
  const navigate = useNavigate();
  const [start, setStart] = useState<Start | null>(null);
  const [unit, setUnit] = useState<WalkUnit>("minutes");
  const [values, setValues] = useState<Record<WalkUnit, number>>({
    minutes: WALK_LIMITS.minutes.initial,
    meters: WALK_LIMITS.meters.initial,
    steps: WALK_LIMITS.steps.initial,
  });

  const limits = WALK_LIMITS[unit];
  const value = values[unit];
  const shown = formatWalkValue(unit, value);
  const change = (delta: number) =>
    setValues((current) => ({
      ...current,
      [unit]: Math.min(limits.max, Math.max(limits.min, current[unit] + delta)),
    }));

  return (
    <div className={styles.walkSetup}>
      {heading ? <h2 className={styles.question}>{t.walk.question}</h2> : null}

      <StartPicker value={start} onChange={setStart} />

      <fieldset className={styles.segmented}>
        <legend className={styles.visuallyHidden}>{t.walk.unitGroup}</legend>
        {UNITS.map((u) => (
          <label key={u} className={styles.segment}>
            <input
              type="radio"
              name="unit"
              value={u}
              checked={unit === u}
              onChange={() => setUnit(u)}
            />
            {t.walk.units[u]}
          </label>
        ))}
      </fieldset>

      <div className={styles.counter}>
        <button
          type="button"
          className={styles.step}
          aria-label={t.walk.decrease}
          disabled={value <= limits.min}
          onClick={() => change(-limits.step)}
        >
          −
        </button>
        <output className={styles.value} aria-live="polite">
          <span className={styles.number}>{shown.number}</span>
          <span className={styles.unit}>{shown.unit}</span>
        </output>
        <button
          type="button"
          className={styles.step}
          aria-label={t.walk.increase}
          disabled={value >= limits.max}
          onClick={() => change(limits.step)}
        >
          +
        </button>
      </div>

      <Button
        size="lg"
        className={styles.primary}
        onClick={() =>
          navigate(`/route?walk=${unit}:${value}${startParams(start)}`)
        }
      >
        {t.walk.findRoute}
      </Button>
    </div>
  );
}
