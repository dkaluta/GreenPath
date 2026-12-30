import type { PointsEntry, PointsHistory } from "@shared/schemas/points";
import { Link } from "react-router";
import { Spinner } from "../../components";
import { DeletePhoto } from "../../features/collection/DeletePhoto";
import { usePointsHistory } from "../../features/collection/hooks";
import { kindFor } from "../../features/collection/kinds";
import { rankFor } from "../../features/collection/progress";
import { RankIcon } from "../../features/collection/RankIcon";
import { speciesName } from "../../features/collection/species";
import { TreeArt } from "../../features/collection/TreeArt";
import { MapScreen } from "../../features/map";
import { HowPoints } from "../../features/points/HowPoints";
import actions from "../../features/verifications/actions.module.css";
import { fill, formatNumber, plural } from "../../features/walks/format";
import { useAuth } from "../../lib/auth";
import { cx } from "../../lib/cx";
import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import styles from "./PointsPage.module.css";

const day = new Intl.DateTimeFormat(LANG, { dateStyle: "medium" });

/** Before the first check, with no account yet. */
const NOTHING: PointsHistory = { total: 0, entries: [] };

/**
 * "My points": the total and the stage it reached, then every check, report
 * and walk with what it earned. Opening one shows how its points add up and
 * the photo sent with it, to look at or delete. Points taken off are there
 * too, crossed out, with the reason: the lines not crossed out add up to
 * the total. In the look of the Figma's garden (1841:4743) and its brown
 * card (1860:2421). From the garden and the menu.
 */
export default function PointsPage() {
  return (
    <MapScreen title={t.points.history.title} back="/garden" phone="page">
      <History />
    </MapScreen>
  );
}

function History() {
  const words = t.points.history;
  const { user, loading } = useAuth();
  const history = usePointsHistory();
  if (loading || (user && history.isPending)) return <Spinner />;
  if (history.isError)
    return (
      <>
        <p role="alert" className={actions.error}>
          {words.failed}
        </p>
        <button
          type="button"
          className={actions.secondary}
          onClick={() => void history.refetch()}
        >
          {t.collection.retry}
        </button>
      </>
    );

  const { total, entries } = history.data ?? NOTHING;
  const rank = rankFor(total);
  const waiting = entries.reduce((sum, entry) => sum + entry.later, 0);
  return (
    <>
      <section className={styles.total}>
        <span className={styles.disc}>
          <RankIcon rank={rank.key} size={40} />
        </span>
        <div className={styles.sum}>
          <p className={styles.count}>{plural(t.progress.points, total)}</p>
          <p>
            {fill(t.progress.rankLine, {
              level: formatNumber(rank.level),
              rank: t.progress.ranks[rank.key],
            })}
          </p>
        </div>
        <div className={styles.next}>
          <progress
            className={styles.bar}
            max={1}
            value={rank.progress}
            aria-label={plural(t.progress.points, total)}
          />
          <p>
            {rank.next
              ? fill(plural(t.points.toNext, rank.next.checks), {
                  rank: t.progress.ranks[rank.next.key],
                })
              : t.progress.top}
          </p>
          {waiting ? (
            <p>{fill(words.waiting, { count: formatNumber(waiting) })}</p>
          ) : null}
        </div>
      </section>
      <HowPoints className={styles.how} rank={rank} />

      <h2 className={styles.heading}>{words.from}</h2>
      {entries.length ? (
        <ul className={styles.list}>
          {entries.map((entry) => (
            <li key={entry.id}>
              <Entry entry={entry} />
            </li>
          ))}
        </ul>
      ) : (
        <>
          <p>{words.empty}</p>
          <Link to="/" className={actions.primary}>
            {t.actions.backToMap}
          </Link>
        </>
      )}
    </>
  );
}

function Entry({ entry }: { entry: PointsEntry }) {
  const words = t.points.history;
  const lost = entry.kind === "lost";
  const name = entry.species ? speciesName(entry.species) : null;
  const title =
    entry.kind === "lost"
      ? words.lost[entry.loss ?? "photo_deleted"]
      : (name ?? words.kinds[entry.kind]);
  const amount = entry.points ? formatNumber(entry.points) : "0";
  const row = (
    <>
      <span className={styles.picture}>
        {entry.photo_url ? (
          <img src={entry.photo_url} alt="" loading="lazy" />
        ) : entry.species ? (
          <TreeArt kind={kindFor({ latin: entry.species })} height={34} />
        ) : null}
      </span>
      <span className={styles.what}>
        <span className={styles.title}>{title}</span>
        <span className={styles.detail}>
          {name && entry.kind !== "lost"
            ? `${words.kinds[entry.kind]} · `
            : null}
          <time dateTime={entry.at}>{day.format(new Date(entry.at))}</time>
        </span>
        {lost ? <span className={styles.detail}>{words.lostNote}</span> : null}
        {!lost && !entry.points ? (
          <span className={styles.detail}>{words.none}</span>
        ) : null}
        {entry.later ? (
          <span className={styles.detail}>
            {fill(words.later, { count: formatNumber(entry.later) })}
          </span>
        ) : null}
      </span>
      {lost ? (
        <del className={styles.amount} dir="ltr">
          {amount}
        </del>
      ) : (
        <span
          className={cx(styles.amount, entry.points > 0 && styles.earned)}
          dir="ltr"
        >
          {entry.points ? `+${amount}` : amount}
        </span>
      )}
    </>
  );

  // Nothing more to say of it: a line that does not open.
  const lines = breakdown(entry);
  if (lost || (!lines.length && !entry.photo_url && entry.points))
    return <div className={cx(styles.entry, styles.row)}>{row}</div>;

  return (
    <details className={styles.entry}>
      <summary className={styles.row}>{row}</summary>
      <div className={styles.more}>
        {entry.points ? (
          <dl className={styles.parts}>
            {lines.map(([label, worth]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd dir="ltr">{worth}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p>{words.noneNote}</p>
        )}
        {entry.photo_url ? (
          <img
            className={styles.photo}
            src={entry.photo_url}
            alt={words.photo}
          />
        ) : null}
        {entry.photo_path ? (
          <DeletePhoto
            path={entry.photo_path}
            points={entry.points}
            className={styles.delete}
          >
            {t.collection.deletePhoto.label}
          </DeletePhoto>
        ) : null}
      </div>
    </details>
  );
}

/** How its points add up, as on the card after a check (Score). */
function breakdown(entry: PointsEntry): [label: string, worth: string][] {
  const plus = (points: number) => `+${formatNumber(points)}`;
  const lines = entry.parts.map(({ key, points }): [string, string] => [
    t.points.parts[key],
    plus(points),
  ]);
  if (entry.rare) lines.push([t.points.rare, "×2"]);
  if (entry.box) lines.push([t.points.box, plus(entry.box)]);
  if (entry.confirmed)
    lines.push([t.points.history.confirmed, plus(entry.confirmed)]);
  return lines;
}
