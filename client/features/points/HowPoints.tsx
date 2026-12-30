import { Dialog } from "@base-ui/react/dialog";
import { CONFIRMED_POINTS, POINTS } from "@shared/points";
import { useRef } from "react";
import { t } from "../../lib/i18n";
import { RANKS, type Rank } from "../collection/progress";
import { RankIcon } from "../collection/RankIcon";
import { fill, formatNumber } from "../walks/format";
import styles from "./HowPoints.module.css";

/**
 * "How do points work?": the stages of growth, the person's own marked, and
 * what earns points towards them. A brown sheet from the bottom of the
 * phone, as the Figma's sheet over the garden (1841:3355): yellow titles,
 * light words, one wide yellow button. The bonuses are named but not
 * priced: what a tree is worth shows only after checking it.
 */
export function HowPoints({
  className,
  rank,
}: {
  className?: string;
  /** The person's stage now. */
  rank: Rank;
}) {
  const how = t.points.how;
  const sheet = useRef<HTMLDivElement>(null);
  const acts: { what: string; now: number; later?: number }[] = [
    { what: how.check, now: POINTS.check },
    { what: how.walk, now: POINTS.walk },
    {
      what: how.newTree,
      now: POINTS.new_tree,
      later: CONFIRMED_POINTS.new_tree,
    },
    { what: how.noTree, now: POINTS.no_tree, later: CONFIRMED_POINTS.no_tree },
    {
      what: how.noShade,
      now: POINTS.no_shade,
      later: CONFIRMED_POINTS.no_shade,
    },
  ];
  return (
    <Dialog.Root>
      <Dialog.Trigger className={className}>{how.title}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className={styles.backdrop} />
        {/* Opens at its top, not scrolled to the first button. */}
        <Dialog.Popup ref={sheet} initialFocus={sheet} className={styles.sheet}>
          <div className={styles.scroll}>
            <Dialog.Title className={styles.title}>{how.title}</Dialog.Title>
            <Dialog.Description className={styles.intro}>
              {how.intro}
            </Dialog.Description>

            <h3 className={styles.heading}>{how.stages}</h3>
            <ol className={styles.stages}>
              {RANKS.map(({ key, from }, index) => (
                <li
                  key={key}
                  className={styles.stage}
                  data-reached={index < rank.level || undefined}
                  aria-current={key === rank.key ? "step" : undefined}
                >
                  <span className={styles.disc}>
                    <RankIcon rank={key} size={30} />
                  </span>
                  <span className={styles.name}>{t.progress.ranks[key]}</span>
                  <span className={styles.from}>{formatNumber(from)}</span>
                </li>
              ))}
            </ol>

            <h3 className={styles.heading}>{how.acts}</h3>
            <dl className={styles.acts}>
              {acts.map(({ what, now, later }) => (
                <div key={what}>
                  <dt>{what}</dt>
                  <dd>
                    <span className={styles.worth}>{formatNumber(now)}</span>
                    {later ? (
                      <span className={styles.later}>
                        {" "}
                        {fill(how.confirmed, { later: formatNumber(later) })}
                      </span>
                    ) : null}
                  </dd>
                </div>
              ))}
            </dl>

            <p className={styles.surprise}>{how.surprise}</p>
            <p className={styles.note}>{how.note}</p>
          </div>
          <Dialog.Close className={styles.close}>{how.close}</Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
