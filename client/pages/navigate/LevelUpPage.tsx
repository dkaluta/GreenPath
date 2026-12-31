import { Link, Navigate, useLocation } from "react-router";
import { GrowingTree } from "../../features/collection/GrowingTree";
import { RANKS, rankFor } from "../../features/collection/progress";
import { afterCheck } from "../../features/routes/keptRoute";
import { fill, formatNumber, plural } from "../../features/walks/format";
import { useToast } from "../../components";
import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import styles from "./LevelUpPage.module.css";

/** Splits a line around its rank, which the Figma sets in medium. */
function withRank(line: string, rank: string) {
  const [before = "", after = ""] = line.split("{rank}");
  return (
    <>
      {before}
      <strong>{rank}</strong>
      {after}
    </>
  );
}

/** What the thanks card passes on: their trees and points now. */
export type LevelUpState = { trees: number; points: number };

/**
 * "עלית שלב!", in the full flow (Figma 1762:27980, its bottom row): the
 * tree just checked moved the person up a stage of growth. The stage's tree
 * turning inside a ring filled a fifth for each stage, what the tree is now,
 * and two numbers: the checks to the next stage and the trees they have
 * checked (1959:2600). Every stage is laid out the same; at the top, with no
 * next stage, their points stand in for the first number.
 *
 *   navigate("/navigate/level", { state: { trees: 15, points: 210 } })
 */
export default function LevelUpPage() {
  const state = useLocation().state as Partial<LevelUpState> | null;
  if (!state?.trees || !state.points)
    return <Navigate to={afterCheck()} replace />;
  return (
    <main className={styles.frame} aria-labelledby="level-title">
      <LevelUp trees={state.trees} points={state.points} />
    </main>
  );
}

/**
 * What the page shows. Given `onClose` it lies over another screen
 * (./ClassLevelUp.tsx): the ways on close it, and the way back stays there.
 */
export function LevelUp({
  trees,
  points,
  onClose,
}: LevelUpState & { onClose?: () => void }) {
  const toast = useToast();
  const rank = rankFor(points);
  const total = RANKS.length;
  // In the middle of a sentence, so in small letters.
  const name = t.progress.ranks[rank.key].toLocaleLowerCase(LANG);
  const share = async () => {
    const text = fill(t.levelUp.shareText, { rank: name });
    const url = window.location.origin;
    if (navigator.share) {
      // Closing the share sheet rejects; there is nothing to say then.
      await navigator.share({ text, url }).catch(() => undefined);
      return;
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      toast.add({ title: t.route.copied });
    } catch {
      toast.add({ title: t.route.copyFailed, type: "error" });
    }
  };
  const r = 108.5;
  const length = 2 * Math.PI * r;

  return (
    <div className={styles.page}>
      <div className={styles.ring}>
        <svg viewBox="0 0 230 230" className={styles.track} aria-hidden="true">
          <circle cx="115" cy="115" r={r} />
          <circle
            className={styles.arc}
            cx="115"
            cy="115"
            r={r}
            strokeDasharray={length}
            strokeDashoffset={length * (1 - rank.level / total)}
          />
        </svg>
        <GrowingTree level={rank.level} className={styles.tree} />
      </div>

      <p className={styles.stage}>
        {fill(t.levelUp.stage, {
          level: formatNumber(rank.level),
          total: formatNumber(total),
        })}
      </p>
      <h1 id="level-title" className={styles.title}>
        {t.levelUp.title}
      </h1>
      <p className={styles.now}>
        {withRank(rank.level === 1 ? t.levelUp.first : t.levelUp.now, name)}
      </p>

      <dl className={styles.numbers}>
        <div>
          <dt>
            {rank.next
              ? plural(t.levelUp.toNext, rank.next.checks)
              : t.levelUp.total}
          </dt>
          <dd>{formatNumber(rank.next?.checks ?? points)}</dd>
        </div>
        <div>
          <dt>{plural(t.levelUp.added, trees)}</dt>
          <dd>{formatNumber(trees)}</dd>
        </div>
      </dl>

      <div className={styles.actions}>
        <p className={styles.why}>{t.levelUp.why}</p>
        <Link to="/garden" className={styles.primary} onClick={onClose}>
          {t.summary.toCollection}
        </Link>
        <div className={styles.others}>
          <button
            type="button"
            className={styles.quiet}
            onClick={() => void share()}
          >
            {t.levelUp.share}
            <span aria-hidden="true"> &gt;</span>
          </button>
          {onClose ? (
            <button type="button" className={styles.quiet} onClick={onClose}>
              {t.actions.backToMap}
              <span aria-hidden="true"> &gt;</span>
            </button>
          ) : (
            <Link to={afterCheck()} replace className={styles.quiet}>
              {t.actions.backToMap}
              <span aria-hidden="true"> &gt;</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
