import { CONFIRMED_POINTS, POINTS } from "@shared/points";
import { Button, Dialog } from "../../components";
import { t } from "../../lib/i18n";
import { RANKS } from "../collection/progress";
import { fill, formatNumber } from "../walks/format";
import styles from "./HowPoints.module.css";

/**
 * "How do points work?": what earns points and the stages they add up to.
 * The bonuses are named but not priced: what a tree is worth shows only
 * after checking it.
 */
export function HowPoints({ className }: { className?: string }) {
  const how = t.points.how;
  const claim = (kind: keyof typeof CONFIRMED_POINTS) =>
    fill(how.confirmed, {
      now: formatNumber(POINTS[kind]),
      later: formatNumber(CONFIRMED_POINTS[kind]),
    });
  const acts = [
    [how.check, formatNumber(POINTS.check)],
    [how.walk, formatNumber(POINTS.walk)],
    [how.newTree, claim("new_tree")],
    [how.noTree, claim("no_tree")],
    [how.noShade, claim("no_shade")],
  ];
  return (
    <Dialog
      size="sm"
      trigger={
        <button type="button" className={className}>
          {how.title}
        </button>
      }
      title={how.title}
      description={how.intro}
      footer={<Dialog.Close render={<Button>{how.close}</Button>} />}
    >
      <h3 className={styles.heading}>{how.acts}</h3>
      <dl className={styles.list}>
        {acts.map(([what, worth]) => (
          <div key={what}>
            <dt>{what}</dt>
            <dd>{worth}</dd>
          </div>
        ))}
      </dl>
      <p className={styles.text}>{how.surprise}</p>
      <h3 className={styles.heading}>{how.stages}</h3>
      <dl className={styles.list}>
        {RANKS.map(({ key, from }) => (
          <div key={key}>
            <dt>{t.progress.ranks[key]}</dt>
            <dd>{formatNumber(from)}</dd>
          </div>
        ))}
      </dl>
      <p className={styles.text}>{how.note}</p>
    </Dialog>
  );
}
