import { useId, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Spinner } from "../../components";
import {
  countByKind,
  foundTrees,
  kindsToFind,
} from "../../features/collection/gardenTrees";
import {
  Chevron,
  Garden,
  KindTabs,
  TreeList,
} from "../../features/collection/Garden";
import { useCollection } from "../../features/collection/hooks";
import type { TreeKind } from "../../features/collection/kinds";
import { challengeFor, rankFor } from "../../features/collection/progress";
import { RankIcon } from "../../features/collection/RankIcon";
import { ProfileMenu } from "../../features/collection/ProfileMenu";
import { BackChevron, useBack } from "../../features/map";
import { JoinReviewers } from "../../features/review/JoinReviewers";

import actions from "../../features/verifications/actions.module.css";
import { fill, formatNumber, plural } from "../../features/walks/format";
import { t } from "../../lib/i18n";
import { DESKTOP_QUERY, useMediaQuery } from "../../lib/useMediaQuery";
import styles from "./CollectionPage.module.css";

/**
 * Figma "Ready for dev" 1058:984, "הגינה שלי": the trees the person has
 * checked, grown into a garden that scrolls sideways with the kinds still
 * to find drawn as dashed outlines; a tab for each kind of tree with how
 * many of it they have; and one row per tree, newest first, to its kind's
 * page. Below, their rank and the month's challenge.
 *
 * On phones the Figma's own page (back chevron and title, no map), in one
 * column. On laptops the same page in two: the garden, its tabs and the
 * list on the start side, and the rank, the challenge and the links in a
 * narrower column beside them.
 */
export default function CollectionPage() {
  const collection = useCollection();
  const [kind, setKind] = useState<TreeKind | null>(null);
  const trees = useMemo(
    () => (collection.data ? foundTrees(collection.data) : []),
    [collection.data],
  );
  const counts = useMemo(() => countByKind(trees), [trees]);

  if (collection.isPending) {
    return (
      <Frame>
        <div className={styles.message}>
          <Spinner />
        </div>
      </Frame>
    );
  }

  if (collection.isError) {
    return (
      <Frame>
        <div className={styles.message}>
          <p role="alert" className={actions.error}>
            {t.collection.failed}
          </p>
          <button
            type="button"
            className={actions.secondary}
            onClick={() => void collection.refetch()}
          >
            {t.collection.retry}
          </button>
        </div>
      </Frame>
    );
  }

  const data = collection.data;
  const count = plural(t.collection.garden.count, trees.length);
  const shown = kind ? trees.filter((tree) => tree.kind === kind) : trees;
  const rank = rankFor(data.trees_verified);
  const challenge = challengeFor(data);
  const challengeWords = t.progress.challenges[challenge.key];

  return (
    <Frame subtitle={count}>
      <div className={styles.main}>
        <Garden trees={trees} toFind={kindsToFind(counts)} label={count} />
        <KindTabs
          total={trees.length}
          counts={counts}
          selected={kind}
          onSelect={setKind}
        />

        {trees.length === 0 ? (
          <div className={styles.message}>
            <p className={styles.muted}>{t.collection.empty}</p>
            <Link to="/" className={actions.primary}>
              {t.actions.backToMap}
            </Link>
          </div>
        ) : shown.length === 0 ? (
          <div className={styles.message}>
            <p className={styles.muted}>{t.collection.garden.toFind}</p>
          </div>
        ) : (
          <TreeList trees={shown} />
        )}
      </div>

      <aside className={styles.progress}>
        <p className={styles.streets}>
          {plural(t.collection.streetsCount, data.streets_helped)}
        </p>

        <div className={styles.card}>
          <span className={styles.rankIcon}>
            <RankIcon rank={rank.key} />
          </span>
          <div className={styles.cardText}>
            <p className={styles.cardTitle}>
              {fill(t.progress.rankLine, {
                level: formatNumber(rank.level),
                rank: t.progress.ranks[rank.key],
              })}
            </p>
            <p className={styles.cardDetail}>
              {rank.next
                ? fill(t.progress.toNext, {
                    count: formatNumber(rank.next.remaining),
                    rank: t.progress.ranks[rank.next.key],
                  })
                : t.progress.top}
            </p>
          </div>
        </div>

        <div className={`${styles.card} ${styles.challenge}`}>
          <p className={styles.cardTitle}>
            {fill(t.progress.challengePill, {
              title: challengeWords.title,
              done: formatNumber(challenge.done),
              goal: formatNumber(challenge.goal),
            })}
          </p>
          <p className={styles.cardDetail}>
            {fill(challengeWords.body, { goal: formatNumber(challenge.goal) })}
          </p>
          <progress
            className={styles.bar}
            max={challenge.goal}
            value={challenge.done}
            aria-label={challengeWords.title}
          />
        </div>

        <Link to="/leaderboard" className={styles.card}>
          <span className={styles.cardTitle}>{t.leaderboard.link}</span>
          <Chevron />
        </Link>

        <JoinReviewers />
      </aside>
    </Frame>
  );
}

/**
 * The page around the garden: the Figma's page, a back chevron before the
 * title and the count under it. On a laptop the same page, with the menu at
 * the title's end and the content in two columns (CollectionPage.module.css):
 * the garden is a page of its own in the Figma, not a panel over the map.
 */
function Frame({
  subtitle,
  children,
}: {
  subtitle?: string;
  children: ReactNode;
}) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const titleId = useId();
  const goBack = useBack("/");

  const sub = subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null;

  return (
    <main className={styles.page} aria-labelledby={titleId}>
      <div className={styles.column}>
        <header className={styles.header}>
          <button
            type="button"
            className={styles.back}
            aria-label={t.nav.back}
            title={t.nav.back}
            onClick={goBack}
          >
            <BackChevron size={26} />
          </button>
          <h1 id={titleId} className={styles.title}>
            {t.collection.title}
          </h1>
          {isDesktop ? (
            <span className={styles.menu}>
              <ProfileMenu />
            </span>
          ) : null}
        </header>
        {sub}
        {children}
      </div>
    </main>
  );
}
