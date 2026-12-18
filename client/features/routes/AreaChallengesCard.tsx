import type { AreaChallenges } from "@shared/schemas/areaChallenge";
import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import { areaWords } from "./areaWords";
import styles from "./screen.module.css";

/**
 * On the free-walk setup, where the area around the start is already
 * mapped: what to do there instead of filling gaps, a second look at
 * trees a season old and trees of several kinds, with this month's
 * progress. Nothing where the area still has trees waiting.
 */
export function AreaChallengesCard({ area }: { area: AreaChallenges }) {
  const words = areaWords(area, t, LANG);
  if (!words) return null;
  return (
    <section className={styles.areaCard} aria-labelledby="area-challenges">
      <h3 id="area-challenges" className={styles.areaTitle}>
        {words.title}
      </h3>
      <p className={styles.areaBody}>{words.body}</p>
      <ul className={styles.areaList}>
        {words.items.map((item) => (
          <li key={item.key} className={styles.areaItem}>
            <span className={styles.areaName}>{item.title}</span>
            <span className={styles.areaGoal}>{item.body}</span>
            <progress
              className={styles.areaProgress}
              max={item.goal}
              value={item.done}
              aria-label={`${item.title}: ${item.progress}`}
            />
            <span className={styles.areaCount} aria-hidden>
              {item.progress}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
