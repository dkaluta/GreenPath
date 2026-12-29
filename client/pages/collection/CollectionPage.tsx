import { useId, useMemo, useState, type ReactNode } from "react";
import { Link, Navigate } from "react-router";
import { Spinner } from "../../components";
import {
  countByKind,
  foundTrees,
  kindsToFind,
} from "../../features/collection/gardenTrees";
import { Garden, KindTabs, TreeList } from "../../features/collection/Garden";
import { TreeSheet } from "../../features/collection/TreeSheet";
import { useCollection } from "../../features/collection/hooks";
import { KINDS, type TreeKind } from "../../features/collection/kinds";
import { Avatar } from "../../features/collection/Avatar";
import {
  challengeFor,
  rankFor,
  type Rank,
} from "../../features/collection/progress";
import { RankIcon } from "../../features/collection/RankIcon";
import { ProfileMenu } from "../../features/collection/ProfileMenu";
import { useBack } from "../../features/map";
import { HowPoints } from "../../features/points/HowPoints";

import { useNotes } from "../../features/notes/hooks";
import actions from "../../features/verifications/actions.module.css";
import { SignInPrompt } from "../../features/verifications/SignInPrompt";
import { useAuth } from "../../lib/auth";
import {
  fill,
  formatNumber,
  formatPercent,
  plural,
} from "../../features/walks/format";
import { t } from "../../lib/i18n";
import { DESKTOP_QUERY, useMediaQuery } from "../../lib/useMediaQuery";
import styles from "./CollectionPage.module.css";

/**
 * Figma 1841:4743, "הגינה שלי": the trees the person has
 * checked, grown into a garden that scrolls sideways with the kinds still
 * to find drawn as dashed outlines; a tab for each kind of tree with how
 * many of it they have; and one row per tree, newest first, to its kind's
 * page. A tree tapped in the garden turns yellow and opens a sheet with how
 * to know it, where to look and the way to one nearby: brown for a kind to
 * find (1938:1759), light blue for a tree they found (1938:1834). Below,
 * their rank and the month's challenge.
 *
 * On phones the Figma's own page (back chevron and title, no map), in one
 * column. On laptops the same page in two: the garden, its tabs and the
 * list on the start side, and the rank, the challenge and the links in a
 * narrower column beside them.
 */
export default function CollectionPage() {
  const { user, loading, needsPasskey } = useAuth();
  if (loading) {
    return (
      <Frame>
        <div className={styles.message}>
          <Spinner />
        </div>
      </Frame>
    );
  }
  // Signed in, but the account still needs its passkey: that first.
  if (user && needsPasskey)
    return <Navigate to="/signin" state={{ from: "/garden" }} replace />;
  return user ? <SignedInGarden /> : <SignedOutGarden />;
}

/**
 * Signed out, the garden is still there to see: every kind to find drawn
 * dashed, and a way in to start growing it. Signing in comes back here.
 */
function SignedOutGarden() {
  return (
    <Frame>
      <div className={styles.main}>
        <Garden
          trees={[]}
          toFind={[...KINDS]}
          label={plural(t.collection.garden.count, 0)}
        />
        <div className={styles.message}>
          <SignInPrompt message={t.collection.signIn} />
        </div>
      </div>
    </Frame>
  );
}

function SignedInGarden() {
  const { isTemporary } = useAuth();
  const collection = useCollection();
  const notes = useNotes().data?.notes.length ?? 0;
  // The tab chosen, and the tree tapped in the garden: a found one's key, or
  // a kind to find. Tapping a tree leaves the tab as it is (1938:1759).
  const [kind, setKind] = useState<TreeKind | null>(null);
  const [tapped, setTapped] = useState<string | null>(null);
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
  // The sheet in place of the list: for the tree tapped, or for the tab of a
  // kind not found yet.
  const found = trees.find((tree) => tree.key === tapped);
  const open =
    found ??
    kindsToFind(counts)
      .map((key) => ({ key, kind: key, species: null }))
      .find((tree) => tree.key === (tapped ?? kind));
  const rank = rankFor(data.points);
  const challenge = challengeFor(data);
  const challengeWords = t.progress.challenges[challenge.key];

  return (
    <Frame
      subtitle={fill(t.collection.garden.complete, {
        percent: formatPercent(1 - kindsToFind(counts).length / KINDS.length),
      })}
      rank={rank}
    >
      <div className={styles.main}>
        <Garden
          trees={trees}
          toFind={kindsToFind(counts)}
          label={count}
          selected={open?.key ?? null}
          onSelect={(key) => {
            setTapped(key);
            // Letting go of a kind to find its tab opened: back to them all.
            if (key === null && kind && !counts.has(kind)) setKind(null);
          }}
        />
        <KindTabs
          total={trees.length}
          counts={counts}
          selected={kind}
          onSelect={(chosen) => {
            setTapped(null);
            setKind(chosen);
          }}
        />

        {open ? (
          <div className={styles.sheet}>
            <TreeSheet
              key={open.key}
              kind={open.kind}
              species={open.species}
              onClose={() => {
                setTapped(null);
                if (kind && !counts.has(kind)) setKind(null);
              }}
            />
          </div>
        ) : trees.length === 0 ? (
          <div className={styles.message}>
            <p className={styles.muted}>{t.collection.empty}</p>
            <Link to="/" className={actions.primary}>
              {t.actions.backToMap}
            </Link>
          </div>
        ) : (
          <TreeList trees={shown} />
        )}
      </div>

      <aside className={`${styles.progress} ${open ? styles.aside : ""}`}>
        {isTemporary ? <SaveAccountPrompt /> : null}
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
                    count: formatNumber(rank.next.checks),
                    rank: t.progress.ranks[rank.next.key],
                  })
                : t.progress.top}
            </p>
            <progress
              className={styles.bar}
              max={1}
              value={rank.progress}
              aria-label={plural(t.progress.points, data.points)}
            />
            <p className={styles.cardDetail}>
              {plural(t.progress.points, data.points)}
            </p>
            <HowPoints className={styles.how} />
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

        {notes ? (
          <Link to="/notes" className={styles.card}>
            <span className={styles.cardTitle}>{t.notes.mine}</span>
            <span>{formatNumber(notes)}</span>
          </Link>
        ) : null}
      </aside>
    </Frame>
  );
}

/**
 * The page around the garden, as the full flow's 3298: "< חזרה" on a sky
 * pill, the title and how much of the garden is found under it, and the
 * rank's ring with its stage at the other end. On a laptop the same page,
 * with the menu beside the pill and the content in two columns
 * (CollectionPage.module.css): the garden is a page of its own in the
 * Figma, not a panel over the map.
 */
function Frame({
  subtitle,
  rank,
  children,
}: {
  subtitle?: string;
  rank?: Rank;
  children: ReactNode;
}) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const titleId = useId();
  const goBack = useBack("/");

  return (
    <main className={styles.page} aria-labelledby={titleId}>
      <div className={styles.column}>
        <header className={styles.header}>
          <div className={styles.topRow}>
            <button type="button" className={styles.back} onClick={goBack}>
              <span aria-hidden="true">{"<"}</span>
              {t.collection.back}
            </button>
            {isDesktop ? (
              <span className={styles.menu}>
                <ProfileMenu />
              </span>
            ) : null}
          </div>
          <h1 id={titleId} className={styles.title}>
            {t.collection.title}
          </h1>
          {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
          {rank ? (
            <span
              className={styles.level}
              role="img"
              aria-label={fill(t.progress.rankLine, {
                level: formatNumber(rank.level),
                rank: t.progress.ranks[rank.key],
              })}
            >
              <Avatar
                rank={rank}
                look="garden"
                tag={t.progress.ranks[rank.key]}
              />
            </span>
          ) : null}
        </header>
        {children}
      </div>
    </main>
  );
}

/** A temporary account's garden: a way to save it, with its name. */
function SaveAccountPrompt() {
  return (
    <div className={styles.card}>
      <div className={styles.cardText}>
        <p className={styles.muted}>{t.auth.temporaryNote}</p>
        <Link
          to="/signin"
          state={{ step: "email", mode: "claim", from: "/garden" }}
          className={actions.primary}
        >
          {t.auth.saveAccount}
        </Link>
      </div>
    </div>
  );
}
