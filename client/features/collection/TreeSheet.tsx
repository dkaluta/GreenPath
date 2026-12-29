import { Link } from "react-router";
import { cx } from "../../lib/cx";
import { t } from "../../lib/i18n";
import { fill } from "../walks/format";
import { KIND_PAGE, kindGuide } from "./kindGuide";
import type { TreeKind } from "./kinds";
import { NearbyButton } from "./NearbyButton";
import { speciesName } from "./species";
import { speciesInfo } from "./speciesInfo";
import { TreeArt } from "./TreeArt";
import styles from "./TreeSheet.module.css";

/**
 * The sheet under the garden for a tree tapped there: brown for a kind not
 * found yet (Figma 1938:1759), light blue for a tree the person found
 * (1938:1834). How to know it, where to look, the way to one nearby, and
 * its page. The bar on top puts the sheet away.
 */
export function TreeSheet({
  kind,
  species = null,
  onClose,
}: {
  kind: TreeKind;
  /** The species of a tree that was found; null for a kind to find. */
  species?: string | null;
  onClose: () => void;
}) {
  const guide = kindGuide(kind);
  const page = species ?? KIND_PAGE[kind];
  const how = species ? speciesInfo(species)?.how : null;
  return (
    <section
      className={cx(styles.sheet, species !== null && styles.found)}
      aria-labelledby="tree-sheet"
    >
      <button
        type="button"
        className={styles.handle}
        aria-label={t.notes.close}
        onClick={onClose}
      />
      <header className={styles.header}>
        <TreeArt kind={kind} height={43} dashed={species === null} />
        <h2 id="tree-sheet" className={styles.name} dir="auto">
          {species ? speciesName(species) : t.collection.kinds[kind]}
        </h2>
      </header>
      <dl className={styles.rows}>
        <div>
          <dt>{t.collection.garden.how}</dt>
          <dd>{how ?? guide.how}</dd>
        </div>
        <div>
          <dt>{t.collection.garden.where}</dt>
          <dd>{guide.where}</dd>
        </div>
      </dl>
      <div className={styles.actions}>
        <NearbyButton
          target={species ? { species } : { kind }}
          className={styles.go}
        />
        {page ? (
          <Link
            to={`/garden/${encodeURIComponent(page)}`}
            className={styles.more}
          >
            {fill(t.collection.garden.more, { species: speciesName(page) })}
          </Link>
        ) : null}
      </div>
    </section>
  );
}
