import type { CSSProperties, ReactNode } from "react";
import { Link, useParams } from "react-router";
import { Spinner } from "../../components";
import { CATALOGUE } from "../../features/collection/catalogue";
import { DeletePhoto } from "../../features/collection/DeletePhoto";
import {
  useShownCollection,
  useShownPoints,
} from "../../features/collection/hooks";
import { kindGuide } from "../../features/collection/kindGuide";
import { kindFor, type TreeKind } from "../../features/collection/kinds";
import { NearbyButton } from "../../features/collection/NearbyButton";
import { OriginMap } from "../../features/collection/OriginMap";
import { speciesName } from "../../features/collection/species";
import {
  guideName,
  speciesFacts,
} from "../../features/collection/speciesFacts";
import { speciesInfo } from "../../features/collection/speciesInfo";
import { TreeArt } from "../../features/collection/TreeArt";
import { useBack } from "../../features/map";
import { useNotes } from "../../features/notes/hooks";
import actions from "../../features/verifications/actions.module.css";
import { TreePicture } from "../../features/verifications/TreePicture";
import { fill, formatNumber, plural } from "../../features/walks/format";
import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import styles from "./SpeciesPage.module.css";

const fullDate = new Intl.DateTimeFormat(LANG, {
  day: "numeric",
  month: "numeric",
  year: "numeric",
});

const monthNames = (style: "short" | "long") => {
  const format = new Intl.DateTimeFormat(LANG, {
    month: style,
    timeZone: "UTC",
  });
  return Array.from({ length: 12 }, (_, month) =>
    // The Figma writes "ינו", without the abbreviation's mark.
    format.format(Date.UTC(2026, month, 15)).replace(/[׳'.]$/, ""),
  );
};

/** Letters in the longest word: names shrink to fit it on a narrow phone. */
const longestWord = (...names: string[]) =>
  Math.max(...names.flatMap((name) => name.split(" ")).map((w) => w.length));

/** "השקדיות שלי", or "my trees" for a species not in the catalogue. */
const mine = (scientific: string) =>
  t.collection.mine[
    CATALOGUE.find((s) => s.scientific === guideName(scientific))?.key ?? "any"
  ];

/**
 * A tree's page (Figma 1938:2476): its drawing, name, kind and shade; how to
 * tell it, the months it blooms and where it comes from, for the species the
 * guide has facts on; then, on brown, the ones the person checked and the
 * notes they left on them, which only they see (server/routes/notes.ts).
 * Their photos of them are there too, to look at or delete.
 *
 *   /garden/<scientific name>
 */
export default function SpeciesPage() {
  const { species: param = "" } = useParams();
  const scientific = guideName(decodeURIComponent(param));
  const goBack = useBack("/garden");
  const kind = kindFor({ latin: scientific });
  const name = speciesName(scientific);
  const facts = speciesFacts(scientific);
  const info = speciesInfo(scientific);

  return (
    <main className={styles.page} aria-labelledby="tree-name">
      <article className={styles.tree}>
        <header className={styles.header}>
          <button type="button" className={styles.back} onClick={goBack}>
            <span aria-hidden="true">{"<"}</span>
            {t.collection.back}
          </button>
          <span className={styles.art}>
            <TreeArt kind={kind} height={206} grain />
          </span>
          <div
            className={styles.words}
            style={
              { "--longest": longestWord(name, scientific) } as CSSProperties
            }
          >
            <h1 id="tree-name" className={styles.name} dir="auto">
              {name}
            </h1>
            {name === scientific ? null : (
              <p className={styles.name}>
                <bdi lang="la" dir="ltr">
                  {scientific}
                </bdi>
              </p>
            )}
          </div>
          <ul className={styles.tags}>
            <li>{t.collection.kinds[kind]}</li>
            {facts?.shade ? (
              <li className={styles.shade}>
                {t.collection.shade[facts.shade]}
              </li>
            ) : null}
          </ul>
        </header>

        <Section title={t.collection.howToTell}>
          <p>{info?.how ?? kindGuide(kind).how}</p>
        </Section>

        {info?.bloom ? (
          <Section title={t.collection.whenBloom}>
            <p>{info.bloom}</p>
            {facts?.bloom.length ? (
              <BloomYear kind={kind} months={facts.bloom} />
            ) : null}
          </Section>
        ) : null}

        {info && facts ? (
          <Section title={t.collection.origin}>
            <p>{info.origin}</p>
            <OriginMap region={facts.origin} />
          </Section>
        ) : null}
      </article>

      <Mine scientific={scientific} />
    </main>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

/** A tree for each month, two rows of six: solid in bloom, else dashed. */
function BloomYear({ kind, months }: { kind: TreeKind; months: number[] }) {
  const long = monthNames("long");
  return (
    <div
      className={styles.year}
      role="img"
      aria-label={fill(t.collection.bloomMonths, {
        months: months.map((month) => long[month - 1]).join(", "),
      })}
    >
      {monthNames("short").map((label, index) => (
        <span key={label} className={styles.month}>
          <TreeArt
            kind={kind}
            height={60}
            dashed={!months.includes(index + 1)}
          />
          {label}
        </span>
      ))}
    </div>
  );
}

/** The brown panel: the person's own trees of this species, and notes. */
function Mine({ scientific }: { scientific: string }) {
  const collection = useShownCollection();
  const notes = useNotes();
  // The same species may be there under more than one spelling.
  const entries =
    collection.data?.species.filter(
      (entry) => guideName(entry.species) === scientific,
    ) ?? [];
  const checks = entries
    .flatMap((entry) => entry.verifications)
    .sort((a, b) => b.at.localeCompare(a.at));
  // The server lists only the latest checks, but counts them all.
  const count = entries.reduce((sum, entry) => sum + entry.count, 0);
  // Every photo they sent of it, the latest first. Until those load, or if
  // they do not, the latest alone, which comes with the garden.
  const history = useShownPoints();
  const latest = entries.find((entry) => entry.photo_url);
  const photos: PhotoProps[] = history.data
    ? history.data.entries.flatMap((entry) =>
        entry.photo_url &&
        entry.species &&
        guideName(entry.species) === scientific
          ? [
              {
                url: entry.photo_url,
                path: entry.photo_path,
                at: entry.at,
                points: entry.points,
              },
            ]
          : [],
      )
    : latest?.photo_url
      ? [
          {
            url: latest.photo_url,
            path: latest.photo_path,
            at: latest.verifications[0]?.at,
            points: null,
          },
        ]
      : [];
  const stories =
    notes.data?.notes.filter(
      (note) => note.species && guideName(note.species) === scientific,
    ) ?? [];

  return (
    <section className={styles.mine} aria-labelledby="tree-mine">
      <h2 id="tree-mine" className={styles.mineTitle}>
        {mine(scientific)}
      </h2>
      {collection.isPending ? (
        <Spinner />
      ) : collection.isError ? (
        <p role="alert" className={actions.error}>
          {t.collection.failed}
        </p>
      ) : checks.length === 0 ? (
        <>
          <p>{t.collection.notInGuide}</p>
          <NearbyButton
            target={{ species: scientific }}
            className={styles.nearby}
          />
        </>
      ) : (
        <>
          <p>
            <Count text={plural(t.collection.checked, count)} count={count} />
          </p>
          <ul className={styles.pins}>
            {checks.map((check) => (
              <li key={check.at}>
                <Pin />
                <time dateTime={check.at}>
                  {fullDate.format(new Date(check.at))}
                </time>
                <span className={styles.street} dir="auto">
                  {check.street ?? t.collection.noStreet}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      {photos.length > 1 ? (
        <h3 className={styles.storiesTitle}>{t.collection.yourPhotos}</h3>
      ) : null}
      {photos.length ? (
        <div className={styles.photos}>
          {photos.map((photo) => (
            <Photo key={photo.path ?? photo.url} {...photo} />
          ))}
        </div>
      ) : null}

      {stories.length ? (
        <>
          <h3 className={styles.storiesTitle}>{t.collection.stories}</h3>
          <ul className={styles.stories}>
            {stories.map((note) => (
              <li key={note.tree_id}>
                {/* The notes' own page, to read it whole or change it. */}
                <Link to="/notes" className={styles.story}>
                  <q className={styles.storyText} dir="auto">
                    {note.text}
                  </q>
                  <time dateTime={note.updated_at}>
                    {fullDate.format(new Date(note.updated_at))}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <Link to="/garden" className={styles.toGarden}>
        {t.collection.toGarden}
      </Link>
    </section>
  );
}

/** A line with its number a little bolder, as the Figma's. */
function Count({ text, count }: { text: string; count: number }) {
  const number = formatNumber(count);
  const at = text.indexOf(number);
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <strong>{number}</strong>
      {text.slice(at + number.length)}
    </>
  );
}

type PhotoProps = {
  url: string;
  path: string | null;
  at: string | undefined;
  /** What the check sent with it earned; null when not known. */
  points: number | null;
};

/** A photo of the person's: when, what it earned, and a way to delete it. */
function Photo({ url, path, at, points }: PhotoProps) {
  return (
    <figure className={styles.photo}>
      <TreePicture src={url} alt="" size="lg" />
      <figcaption>
        {at ? fullDate.format(new Date(at)) : t.collection.yourPhotos}
        {points ? <span dir="ltr"> · +{formatNumber(points)}</span> : null}
      </figcaption>
      {path ? (
        <DeletePhoto
          path={path}
          points={points}
          className={styles.deletePhoto}
        />
      ) : null}
    </figure>
  );
}

/** The Figma's pin (1938:2625): brown in a light outline, a yellow dot. */
function Pin() {
  return (
    <svg
      className={styles.pin}
      viewBox="0 0 31.4 40.96"
      width="31.4"
      height="40.96"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M15.7 38.7C15.7 38.7 1.45 21.95 1.45 15.7C1.45 7.72 7.72 1.45 15.7 1.45C23.68 1.45 29.95 7.72 29.95 15.7C29.95 21.95 15.7 38.7 15.7 38.7Z" />
      <circle cx="15.7" cy="15.7" r="5.48" />
    </svg>
  );
}
