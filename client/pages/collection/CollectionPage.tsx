import { Link } from "react-router";
import { Spinner } from "../../components";
import { useCollection } from "../../features/collection/hooks";
import { challengeFor, rankFor } from "../../features/collection/progress";
import { RankIcon } from "../../features/collection/RankIcon";
import { CATALOGUE, speciesName } from "../../features/collection/species";
import { MapScreen } from "../../features/map";
import actions from "../../features/verifications/actions.module.css";
import { TreeIcon } from "../../features/verifications/icons";
import { TreePicture } from "../../features/verifications/TreePicture";
import { fill, formatNumber } from "../../features/walks/format";
import { t } from "../../lib/i18n";
import styles from "./CollectionPage.module.css";

/**
 * Wireframe 644:28397, "המגדיר שלי" (until 28.11 "האוסף שלי"): how many of
 * the city's kinds the person has found, their rank (sprout to old tree,
 * like Waze's levels) and the month's challenge, then a page for each kind
 * found and a silhouette for each still to find. A full page on phones;
 * the floating panel over the map on desktop.
 */
export default function CollectionPage() {
  const collection = useCollection();

  if (collection.isPending) {
    return (
      <MapScreen title={t.collection.title} phone="page">
        <Spinner />
      </MapScreen>
    );
  }

  if (collection.isError) {
    return (
      <MapScreen title={t.collection.title} phone="page">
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
      </MapScreen>
    );
  }

  const data = collection.data;
  const { species } = data;
  const found = new Set(species.map((s) => speciesName(s.species)));
  const notYet = CATALOGUE.filter(
    (entry) => !found.has(t.collection.species[entry.key]),
  );
  const total = species.length + notYet.length;
  const rank = rankFor(data.trees_verified);
  const challenge = challengeFor(data);
  const challengeWords = t.progress.challenges[challenge.key];

  return (
    <MapScreen title={t.collection.title} phone="page">
      <p className={styles.subtitle}>
        {fill(t.collection.found, {
          count: formatNumber(species.length),
          total: formatNumber(total),
        })}
      </p>
      <progress
        className={styles.bar}
        max={total}
        value={species.length}
        aria-label={t.collection.foundLabel}
      />

      <section className={styles.rank}>
        <span className={styles.rankIcon}>
          <RankIcon rank={rank.key} />
        </span>
        <div>
          <p className={styles.rankName}>
            {fill(t.progress.rankLine, {
              level: formatNumber(rank.level),
              rank: t.progress.ranks[rank.key],
            })}
          </p>
          <p className={styles.muted}>
            {rank.next
              ? fill(t.progress.toNext, {
                  count: formatNumber(rank.next.remaining),
                  rank: t.progress.ranks[rank.next.key],
                })
              : t.progress.top}
          </p>
        </div>
      </section>

      <section className={styles.challenge}>
        <p className={styles.challengeTitle}>
          {fill(t.progress.challengePill, {
            title: challengeWords.title,
            done: formatNumber(challenge.done),
            goal: formatNumber(challenge.goal),
          })}
        </p>
        <p className={styles.muted}>
          {fill(challengeWords.body, { goal: formatNumber(challenge.goal) })}
        </p>
        <progress
          className={styles.bar}
          max={challenge.goal}
          value={challenge.done}
          aria-label={challengeWords.title}
        />
      </section>

      <Link to="/leaderboard" className={actions.secondary}>
        {t.leaderboard.link}
      </Link>

      <ul className={styles.grid}>
        {species.map((entry) => {
          const name = speciesName(entry.species);
          return (
            <li key={entry.species}>
              <Link
                to={`/collection/${encodeURIComponent(entry.species)}`}
                className={styles.slot}
                aria-label={fill(t.collection.page, { species: name })}
              >
                <TreePicture src={entry.photo_url} alt="" />
                <span className={styles.name} dir="auto">
                  {name}
                </span>
              </Link>
            </li>
          );
        })}
        {notYet.map((entry) => (
          <li key={entry.scientific} className={styles.slot}>
            <div className={styles.unknown} aria-hidden="true">
              <TreeIcon size={32} />
            </div>
            <span className={styles.notYet}>{t.collection.notYet}</span>
          </li>
        ))}
      </ul>

      {species.length === 0 ? (
        <Link to="/" className={actions.primary}>
          {t.actions.backToMap}
        </Link>
      ) : null}
    </MapScreen>
  );
}
