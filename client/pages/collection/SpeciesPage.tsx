import { useParams } from "react-router";
import { AlertDialog, Spinner, useToast } from "../../components";
import { useCollection, useDeletePhoto } from "../../features/collection/hooks";
import { speciesName } from "../../features/collection/species";
import { speciesInfo } from "../../features/collection/speciesInfo";
import { MapScreen } from "../../features/map";
import actions from "../../features/verifications/actions.module.css";
import { TrashIcon } from "../../features/verifications/icons";
import { TreePicture } from "../../features/verifications/TreePicture";
import { fill } from "../../features/walks/format";
import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import styles from "./SpeciesPage.module.css";

const shortDate = new Intl.DateTimeFormat(LANG, {
  day: "2-digit",
  month: "2-digit",
});

/**
 * Wireframe 644:28561, "דף במגדיר" (new in 28.11): a kind's page in the
 * guide. The person's photo of it, its name and scientific name, a few
 * sentences about it, three facts, and when and where they checked it.
 * Nothing to photograph here: the page is for reading.
 *
 *   /collection/<scientific name>
 */
export default function SpeciesPage() {
  const { species: param = "" } = useParams();
  const scientific = decodeURIComponent(param);
  const collection = useCollection();
  const name = speciesName(scientific);
  const info = speciesInfo(scientific);
  const deletePhoto = useDeletePhoto();
  const toast = useToast();

  if (collection.isPending) {
    return (
      <MapScreen title={name} back="/collection" phone="page">
        <Spinner />
      </MapScreen>
    );
  }

  const entry = collection.data?.species.find((s) => s.species === scientific);
  const checks = entry?.verifications ?? [];
  const latest = checks[0];
  const first = checks.at(-1);

  return (
    <MapScreen title={name} back="/collection" phone="page">
      <figure className={styles.hero}>
        <TreePicture src={entry?.photo_url} alt="" size="lg" />
        {latest && entry?.photo_url ? (
          <figcaption className={styles.chip}>
            {fill(t.collection.yourPhoto, {
              date: shortDate.format(new Date(latest.at)),
            })}
          </figcaption>
        ) : null}
        {entry?.photo_url && entry.photo_path ? (
          <AlertDialog
            trigger={
              <button
                type="button"
                className={styles.deletePhoto}
                aria-label={t.collection.deletePhoto.label}
                title={t.collection.deletePhoto.label}
                disabled={deletePhoto.isPending}
              >
                <TrashIcon />
              </button>
            }
            title={t.collection.deletePhoto.title}
            description={t.collection.deletePhoto.body}
            confirmLabel={t.collection.deletePhoto.confirm}
            cancelLabel={t.places.cancel}
            destructive
            onConfirm={() => {
              const path = entry.photo_path;
              if (!path) return;
              deletePhoto.mutate(path, {
                onSuccess: () =>
                  toast.add({ title: t.collection.deletePhoto.done }),
                onError: () =>
                  toast.add({ title: t.collection.deletePhoto.failed }),
              });
            }}
          />
        ) : null}
      </figure>

      <p className={styles.scientific}>
        <bdi lang="la" dir="ltr">
          {scientific}
        </bdi>
      </p>

      {collection.isError ? (
        <p role="alert" className={actions.error}>
          {t.collection.failed}
        </p>
      ) : !entry ? (
        <p className={styles.muted}>{t.collection.notInGuide}</p>
      ) : null}

      {info ? (
        <>
          <section className={styles.section}>
            <h2 className={styles.heading}>{t.collection.about}</h2>
            <p className={styles.about}>{info.about}</p>
          </section>

          <section className={styles.section}>
            <h2 className={styles.heading}>{t.collection.facts}</h2>
            <ul className={styles.facts}>
              {info.facts.map((fact) => (
                <li key={fact.label} className={styles.fact}>
                  <span className={styles.factValue}>{fact.value}</span>
                  <span className={styles.factLabel}>{fact.label}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}

      {checks.length ? (
        <section className={styles.section}>
          <h2 className={styles.heading}>{t.collection.yourChecks}</h2>
          <ul className={styles.checks}>
            {checks.map((check) => (
              <li key={check.at} className={styles.check}>
                <span dir="auto">
                  {check.street ?? t.collection.noStreet}
                  {check === first ? ` · ${t.collection.firstFind}` : null}
                </span>
                <time dateTime={check.at} className={styles.muted}>
                  {shortDate.format(new Date(check.at))}
                </time>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </MapScreen>
  );
}
