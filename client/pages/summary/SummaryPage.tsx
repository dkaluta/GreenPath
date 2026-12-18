import type { Walk } from "@shared/schemas/walk";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { Spinner } from "../../components";
import { speciesName } from "../../features/collection/species";
import { MapScreen } from "../../features/map";
import actions from "../../features/verifications/actions.module.css";
import { CheckIcon } from "../../features/verifications/icons";
import { SignInPrompt } from "../../features/verifications/SignInPrompt";
import {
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
} from "../../features/walks/session";
import { shadeReportLines } from "../../features/walks/shadeWords";
import { useAuth } from "../../lib/auth";
import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import styles from "./SummaryPage.module.css";

type Shown = Pick<Walk, "distance_m" | "steps" | "shade_share"> & {
  trees: { species: string | null }[];
};

/**
 * The walk that just ended (wireframe 100:297), as a small card over the
 * map rather than a page: a walk can end anywhere, not only at its
 * destination, so it says the walk is over, not that they arrived. The
 * card is the Figma's brown walk pane (1058:766): the title in its yellow,
 * the walk's numbers, the trees photographed, and its yellow button.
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
  const { user, loading } = useAuth();
  const [local] = useState(readWalk);
  const finish = useFinishWalk();
  const walks = useWalks(Boolean(user) && !local);
  const sent = useRef(false);

  function save() {
    if (!local) return;
    finish.mutate(toWalkInput(local), { onSuccess: () => clearWalk() });
  }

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
  // The walk's own shade is the number above; under it, the plan's, and
  // how much of the walk was measured. Only for the walk on this device:
  // a walk from the server keeps no plan.
  const shadeLines = local
    ? shadeReportLines(LANG, t, {
        walked: shown.shade_share,
        ...shadeReport(local),
      })
    : [];
  const species = [
    ...new Set(trees.map((tree) => speciesName(tree.species)).filter(Boolean)),
  ];

  return (
    <MapScreen
      title={t.summary.title}
      phone="float"
      desktop="float"
      back={false}
    >
      <section className={styles.card} aria-labelledby="walk-done">
        <h2 id="walk-done" className={styles.title}>
          <span className={styles.check} aria-hidden="true">
            <CheckIcon size={20} />
          </span>
          {t.summary.title}
        </h2>

        <dl className={styles.stats}>
          <div>
            <dt>{t.summary.distance}</dt>
            <dd>{formatNumber(shown.distance_m / 1000, 1)}</dd>
          </div>
          <div>
            <dt>{t.summary.steps}</dt>
            <dd>{formatNumber(shown.steps)}</dd>
          </div>
          <div>
            <dt>{t.summary.shade}</dt>
            <dd>
              {shown.shade_share === null
                ? "–"
                : formatPercent(shown.shade_share)}
            </dd>
          </div>
        </dl>
        {shadeLines.length ? (
          <div className={styles.shadeReport}>
            {shadeLines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        ) : null}

        <p className={styles.trees}>
          {trees.length
            ? plural(t.summary.trees, trees.length)
            : t.summary.noTrees}
          {species.length ? (
            <span className={styles.species}>{species.join(" · ")}</span>
          ) : null}
        </p>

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
        {!user ? (
          <div className={styles.signIn}>
            <SignInPrompt message={t.summary.signIn} />
          </div>
        ) : null}

        <Link to="/" className={styles.primary}>
          {t.actions.backToMap}
        </Link>
        <Link to="/collection" className={styles.quiet}>
          {t.summary.toCollection}
        </Link>
      </section>
    </MapScreen>
  );
}
