import type { VerificationAnswer } from "@shared/schemas/verification";
import type { Walk } from "@shared/schemas/walk";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { Spinner } from "../../components";
import { useCollection } from "../../features/collection/hooks";
import { kindFor } from "../../features/collection/kinds";
import { speciesName } from "../../features/collection/species";
import { TreeArt } from "../../features/collection/TreeArt";
import { MapScreen } from "../../features/map";
import actions from "../../features/verifications/actions.module.css";
import { CheckIcon } from "../../features/verifications/icons";
import { SignInPrompt } from "../../features/verifications/SignInPrompt";
import {
  fill,
  formatNumber,
  formatPercent,
  plural,
} from "../../features/walks/format";
import { useFinishWalk, useWalks } from "../../features/walks/hooks";
import {
  clearWalk,
  readWalk,
  shadeReport,
  summarizeWalk,
  toWalkInput,
  walkPoints,
} from "../../features/walks/session";
import { shadeReportLines } from "../../features/walks/shadeWords";
import { clearKeptRoute } from "../../features/routes/keptRoute";
import { useAuth } from "../../lib/auth";
import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import { ShadeRating } from "./ShadeRating";
import styles from "./SummaryPage.module.css";

/** The phone's clock and the database's may differ by this much. */
const CLOCK_SLACK_MS = 2 * 60 * 1000;

type Shown = Pick<Walk, "distance_m" | "steps" | "shade_share"> & {
  trees: { species: string | null; answer: VerificationAnswer }[];
};

/**
 * The walk that just ended (Figma 1762:28994): its shade in a yellow circle,
 * the title, the points it and its trees earned, what was checked on it and the
 * first kind it added to the garden, then "my garden" and back to the map.
 * A walk can end anywhere, so the title says "you arrived" only when it did
 * reach its destination. Left out, as nothing knows it yet: how much of the
 * street is mapped. The rating of the shade shows once the walk is saved.
 *
 * Its shade is the walk actually taken, measured along the route on the
 * way (features/walks/walkShade.ts), with the planned route's share under
 * it: a walk that left the shaded route shows it.
 *
 * Opening this screen ends the walk on the phone (features/walks/session)
 * and records it with POST /api/walks. Without a walk in progress it shows
 * the person's latest one.
 */
export default function SummaryPage() {
  const { user, loading, ensureAccount } = useAuth();
  // Only if a temporary account could not be made (anonymous sign-ins off).
  const [noAccount, setNoAccount] = useState(false);
  const [local] = useState(readWalk);
  const finish = useFinishWalk();
  const walks = useWalks(Boolean(user) && !local);
  const sent = useRef(false);
  const collection = useCollection({ enabled: Boolean(user) });
  const arrived = Boolean(
    (useLocation().state as { arrived?: boolean } | null)?.arrived,
  );

  function save() {
    if (!local) return;
    finish.mutate(toWalkInput(local), { onSuccess: () => clearWalk() });
  }

  useEffect(() => clearKeptRoute(), []);

  // A walk to save and nobody signed in: a temporary account keeps it
  // (client/lib/auth.tsx). Saving it later keeps the walk too.
  useEffect(() => {
    if (loading || user || !local) return;
    ensureAccount().catch((error: unknown) => {
      console.error("Could not start a temporary account:", error);
      setNoAccount(true);
    });
  }, [loading, user, local, ensureAccount]);

  useEffect(() => {
    if (loading || !user || !local || sent.current) return;
    sent.current = true;
    save();
    // Runs once, when the login is known.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, user, local]);

  const shown: Shown | null =
    finish.data ??
    (local ? { ...summarizeWalk(local), trees: local.trees } : null) ??
    walks.data?.[0] ??
    null;

  if (loading || (walks.isLoading && !shown)) {
    return (
      <MapScreen
        title={t.screens.summary.title}
        phone="float"
        desktop="float"
        back={false}
      >
        <Spinner />
      </MapScreen>
    );
  }

  if (!shown) {
    return (
      <MapScreen
        title={t.screens.summary.title}
        phone="float"
        desktop="float"
        back={false}
      >
        <p className={styles.empty}>{t.summary.empty}</p>
        <Link to="/" className={actions.secondary}>
          {t.actions.backToMap}
        </Link>
      </MapScreen>
    );
  }

  const trees = shown.trees;
  // The walk as the server has it, to rate.
  const recorded = finish.data ?? (local ? undefined : walks.data?.[0]);
  // The walk's own shade is the number above; under it, the plan's, and
  // how much of the walk was measured. Only for the walk on this device:
  // a walk from the server keeps no plan.
  const shadeLines = local
    ? shadeReportLines(LANG, t, {
        walked: shown.shade_share,
        ...shadeReport(local),
      })
    : [];
  // Not until the walk is saved and the garden has its latest trees, or the
  // number would jump.
  const points =
    local && !collection.isFetching && !finish.isPending
      ? walkPoints(local, collection.data?.points)
      : 0;
  // The kinds first found on this walk, once the garden has loaded with them.
  const firsts = local
    ? (collection.data?.species ?? []).filter(
        (entry) =>
          Date.parse(entry.first_collected_at) >=
            Date.parse(local.startedAt) - CLOCK_SLACK_MS &&
          trees.some(
            (tree) => tree.answer === "same" && tree.species === entry.species,
          ),
      )
    : [];
  const added = firsts[0]?.species;
  // Up to three of the walk's trees, drawn by kind, as the Figma's group.
  const drawn = trees
    .slice(0, 3)
    .map((tree) =>
      kindFor({ latin: tree.species, hebrew: speciesName(tree.species) }),
    );

  return (
    <main className={styles.page} aria-labelledby="walk-done">
      <div className={styles.shade}>
        <p className={styles.walked}>
          {fill(t.summary.walked, {
            km: formatNumber(shown.distance_m / 1000, 1),
          })}
        </p>
        <p className={styles.share}>
          {shown.shade_share === null ? "–" : formatPercent(shown.shade_share)}
        </p>
        <p className={styles.inShade}>{t.summary.shade}</p>
        <span className={styles.check} aria-hidden="true">
          <CheckIcon size={34} strokeWidth={2.6} />
        </span>
      </div>

      <h1 id="walk-done" className={styles.title}>
        {arrived ? t.summary.arrived : t.summary.title}
      </h1>
      {shadeLines.length ? (
        <div className={styles.shadeReport}>
          {shadeLines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      ) : null}

      {recorded && recorded.shade_rating !== undefined ? (
        <ShadeRating
          key={recorded.id}
          walkId={recorded.id}
          saved={recorded.shade_rating}
        />
      ) : null}

      {points > 0 ? (
        <p className={styles.points}>
          {fill(t.summary.points, { count: formatNumber(points) })}
          {finish.data?.award?.points ? (
            <span className={styles.finishing}>
              {fill(t.points.finishing, {
                count: formatNumber(finish.data.award.points),
              })}
            </span>
          ) : null}
        </p>
      ) : null}

      <div className={styles.cards}>
        <section className={styles.tile}>
          <span className={styles.art}>
            {(drawn.length ? drawn : (["broad"] as const)).map((kind, n) => (
              <TreeArt key={n} kind={kind} height={[66, 58, 52][n] ?? 52} />
            ))}
          </span>
          <p className={styles.tileText}>
            {trees.length
              ? plural(t.summary.verified, trees.length)
              : t.summary.noTrees}
            {firsts.length ? (
              <>
                {LANG === "ar" ? "،" : ","}
                <br />
                {plural(t.summary.firsts, firsts.length)}
              </>
            ) : null}
          </p>
        </section>
        {added ? (
          <section className={styles.tile}>
            <span className={styles.art}>
              <TreeArt
                kind={kindFor({ latin: added, hebrew: speciesName(added) })}
                height={70}
              />
            </span>
            <p className={styles.newTree}>{t.summary.newTree}</p>
            <p className={styles.tileText}>{speciesName(added)}</p>
          </section>
        ) : null}
      </div>

      <p role="status" className={styles.status}>
        {finish.isPending ? t.summary.saving : null}
      </p>
      {finish.isError ? (
        <p className={styles.error} role="alert">
          {t.summary.saveFailed}{" "}
          <button type="button" className={styles.retry} onClick={save}>
            {t.summary.retry}
          </button>
        </p>
      ) : null}
      {!user && (noAccount || !local) ? (
        <div className={styles.signIn}>
          <SignInPrompt message={t.summary.signIn} />
        </div>
      ) : null}

      <div className={styles.actions}>
        <Link to="/garden" className={styles.primary}>
          {t.summary.toCollection}
        </Link>
        <Link to="/" className={styles.quiet}>
          {t.actions.backToMap}
          <span aria-hidden="true"> &gt;</span>
        </Link>
      </div>
    </main>
  );
}
