import { Link } from "react-router";
import { t } from "../../lib/i18n";
import { fill } from "../walks/format";
import { KIND_PAGE, kindGuide } from "./kindGuide";
import styles from "./KindToFind.module.css";
import type { TreeKind } from "./kinds";
import { speciesName } from "./species";
import { TreeArt } from "./TreeArt";

/**
 * Figma 1841:3355, "עץ שעוד לא נמצא": a kind the person has not found yet,
 * on a brown sheet under the garden: how to know it, where to look, and a
 * page to read about one such tree, for the kinds that have one.
 */
export function KindToFind({ kind }: { kind: TreeKind }) {
  const guide = kindGuide(kind);
  const page = KIND_PAGE[kind];
  return (
    <section className={styles.sheet} aria-labelledby="kind-to-find">
      <header className={styles.header}>
        <span className={styles.tree} aria-hidden="true">
          <TreeArt kind={kind} height={58} />
        </span>
        <h2 id="kind-to-find" className={styles.name}>
          {t.collection.kinds[kind]}
        </h2>
      </header>
      <dl className={styles.rows}>
        <dt>{t.collection.garden.how}</dt>
        <dd>{guide.how}</dd>
        <dt>{t.collection.garden.where}</dt>
        <dd>{guide.where}</dd>
      </dl>
      {page ? (
        <Link
          to={`/garden/${encodeURIComponent(page)}`}
          className={styles.more}
        >
          {fill(t.collection.garden.more, { species: speciesName(page) })}
        </Link>
      ) : null}
    </section>
  );
}
