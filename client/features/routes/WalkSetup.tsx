import { WALK_LIMITS, type WalkUnit } from "@shared/schemas/route";
import { useState } from "react";
import { useNavigate } from "react-router";
import { t } from "../../lib/i18n";
import { useUserLocation } from "../map";
import { StartPicker, type Start } from "../places/StartPicker";
import { AreaChallengesCard } from "./AreaChallengesCard";
import { useAreaChallenges } from "./areaChallenges";
import { startParams } from "./startParams";
import { formatWalkValue } from "./format";
import styles from "./WalkSetup.module.css";

/** Time first: the Figma's default. Steps stay valid in /route links. */
const UNITS: WalkUnit[] = ["minutes", "meters"];

/**
 * Free walk setup, as the full flow draws it (Figma 1363:4178): a sky pane
 * with "אורך ההליכה" and the time or distance switch, the length between
 * two brown buttons, the step-free switch, where the walk starts, and the
 * brown button. Floating over the map on phones (the home screen at
 * /walk), and the panel's pane on desktop.
 */
export function WalkSetup() {
  const navigate = useNavigate();
  const [start, setStart] = useState<Start | null>(null);
  const [unit, setUnit] = useState<WalkUnit>("minutes");
  const [stepFree, setStepFree] = useState(false);
  const [values, setValues] = useState<Record<WalkUnit, number>>({
    minutes: WALK_LIMITS.minutes.initial,
    meters: WALK_LIMITS.meters.initial,
    steps: WALK_LIMITS.steps.initial,
  });

  // Where the walk starts: the place chosen, else the person's location if
  // they allowed it before (no prompt here). A mapped area has challenges.
  const here = useUserLocation();
  const point =
    start ??
    (here.position ? { lng: here.position[0], lat: here.position[1] } : null);
  const area = useAreaChallenges(point);

  const limits = WALK_LIMITS[unit];
  const value = values[unit];
  const shown = formatWalkValue(unit, value);
  const change = (delta: number) =>
    setValues((current) => ({
      ...current,
      [unit]: Math.min(limits.max, Math.max(limits.min, current[unit] + delta)),
    }));

  return (
    <div className={styles.pane}>
      <div className={styles.head}>
        <h2 className={styles.title}>{t.walk.length}</h2>
        <fieldset className={styles.units}>
          <legend className={styles.visuallyHidden}>{t.walk.unitGroup}</legend>
          {UNITS.map((u) => (
            <label key={u} className={styles.unitChoice}>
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
      </div>

      {/* Less at the start side, more at the end. The chevrons are "<"
          and ">", which the browser mirrors in right-to-left text: less
          points back and more points on, in every language. */}
      <div className={styles.counter}>
        <button
          type="button"
          className={styles.step}
          aria-label={t.walk.decrease}
          disabled={value <= limits.min}
          onClick={() => change(-limits.step)}
        >
          <span aria-hidden="true">{"<"}</span>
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
          <span aria-hidden="true">{">"}</span>
        </button>
      </div>

      <label className={styles.access}>
        <span className={styles.accessText}>
          <span className={styles.accessTitle}>{t.walk.stepFree.title}</span>
          <span>{t.walk.stepFree.body}</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          className={styles.toggle}
          checked={stepFree}
          onChange={(event) => setStepFree(event.target.checked)}
        />
      </label>

      <div className={styles.startWrap}>
        <StartPicker
          value={start}
          onChange={setStart}
          here={t.walk.currentLocation}
          label={t.walk.startPoint}
          action={t.places.edit}
          classNames={{
            field: styles.start,
            label: styles.startLabel,
            place: styles.startPlace,
            action: styles.startAction,
          }}
        />
      </div>

      <button
        type="button"
        className={styles.find}
        onClick={() =>
          navigate(
            `/route?walk=${unit}:${value}${stepFree ? "&hills=gentle" : ""}${startParams(start)}`,
          )
        }
      >
        {t.walk.findRoute}
      </button>

      {area.data ? (
        <div className={styles.area}>
          <AreaChallengesCard area={area.data} />
        </div>
      ) : null}
    </div>
  );
}
