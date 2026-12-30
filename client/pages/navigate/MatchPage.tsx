import type { VerificationAnswer } from "@shared/schemas/verification";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Dialog } from "../../components";
import { useCollection } from "../../features/collection/hooks";
import { kindFor } from "../../features/collection/kinds";
import { speciesMarks } from "../../features/collection/speciesInfo";
import { TreeArt } from "../../features/collection/TreeArt";
import { MapScreen, useBack } from "../../features/map";
import actions from "../../features/verifications/actions.module.css";
import {
  clearFlow,
  currentFlow,
  phoneFields,
  REFERENCE_VIEWS,
  type ReferenceView,
} from "../../features/verifications/flow";
import {
  candidateName,
  identifiedTree,
} from "../../features/verifications/identify";
import { stockPhotos } from "../../features/verifications/stockPhotos";
import { useCreateVerification } from "../../features/verifications/hooks";
import { NoConnection } from "../../features/verifications/NoConnection";
import { afterCheck } from "../../features/routes/keptRoute";
import { fill, formatNumber, formatPercent } from "../../features/walks/format";
import { recordTree } from "../../features/walks/session";
import { useAccount } from "../../lib/auth";
import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import { DESKTOP_QUERY, useMediaQuery } from "../../lib/useMediaQuery";
import styles from "./MatchPage.module.css";
import type { ThanksState } from "./ThanksPage";

/**
 * Figma 1762:30762 and its views (1762:30814, 1762:30871, 1762:30928): an
 * example of the species the data names fills the top, with a tag for each
 * view there is a picture of (the whole tree, its trunk, leaves and fruit),
 * the person's own photo small beside them, opening large (1762:30603), and
 * the species' card over the edge. Then yes / wrong / not sure. Until there
 * are example pictures of a species, the person's photo fills the top, and
 * what to look for stands where the tags would. Up to three species are asked
 * about, one after the other: those image recognition found, with how sure it
 * is, and the one the data has (features/verifications/identify.ts). After
 * "none of these" the tree is saved as a tree of no known species, and other
 * people are sent to it to name it (server/lib/unidentified.ts). The examples are openly licensed
 * stock photos (stockPhotos.ts), each credited on it. An answer goes on to
 * the thanks card.
 */
export default function MatchPage() {
  const navigate = useNavigate();
  const { user, failed, retry } = useAccount();
  const verify = useCreateVerification();
  const [flow] = useState(currentFlow);
  const [chosen, setChosen] = useState<VerificationAnswer | null>(null);
  // The example shown: the whole tree first.
  const [view, setView] = useState<ReferenceView>("whole");
  // What they had before this tree, for the points and the stage after it.
  const collection = useCollection({ enabled: Boolean(user) });
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const back = useBack(afterCheck());

  // The species it could be, asked about one after the other.
  const candidates =
    flow.tree.candidates ?? identifiedTree(flow.tree, null).candidates ?? [];
  const [at, setAt] = useState(0);
  const asked = candidates.at(at);
  const species = asked?.species ?? "";
  const last = at >= candidates.length - 1;
  const name = asked ? candidateName(asked, LANG) : "";

  /** "No": the next species it could be, or after the last, none of them. */
  function no() {
    if (last) return answer("different");
    setAt(at + 1);
    setView("whole");
  }

  function answer(value: VerificationAnswer) {
    // Only a yes names the tree. Otherwise it is a tree all the same, and
    // what the data called it, if anything, is what the answer is about.
    const named = value === "same" ? species : flow.tree.species;
    setChosen(value);
    const had = collection.data;
    verify.mutate(
      {
        tree_id: flow.tree.id,
        location: { lat: flow.tree.lat, lng: flow.tree.lng },
        species: named || null,
        street: flow.tree.street,
        answer: value,
        tree_photo_path: flow.treePhoto?.path,
        leaves_photo_path: flow.leavesPhoto?.path,
        ...phoneFields(flow.phone),
      },
      {
        onSuccess: (saved) => {
          recordTree(
            {
              treeId: flow.tree.id,
              species: value === "same" ? species : null,
              answer: value,
              rarity: saved.rarity,
              points: saved.award?.points,
            },
            had?.points,
          );
          clearFlow();
          const thanks: ThanksState = {
            tree: {
              id: flow.tree.id,
              species: value === "same" ? species : "",
              lat: flow.tree.lat,
              lng: flow.tree.lng,
            },
            rarity: saved.rarity,
            award: saved.award ?? null,
            before: had
              ? { trees: had.trees_verified, points: had.points }
              : null,
          };
          navigate("/navigate/thanks", { replace: true, state: thanks });
        },
      },
    );
  }

  if (failed) {
    return (
      <MapScreen title={t.verify.match.title} back={afterCheck()}>
        <NoConnection onRetry={retry} />
      </MapScreen>
    );
  }

  if (!flow.treePhoto) {
    return (
      <MapScreen title={t.verify.match.title} back={afterCheck()} phone="page">
        <p>{t.verify.match.noPhoto}</p>
        <Link to="/navigate/capture" className={actions.primary}>
          {t.verify.match.retake}
        </Link>
      </MapScreen>
    );
  }

  const busy = verify.isPending;
  const images = flow.tree.referenceImages ?? {};
  const stock = stockPhotos(species);
  const imageFor = (v: ReferenceView) =>
    (species === flow.tree.species ? images[v] : null) ??
    stock[v]?.src ??
    (v === "whole" && species === flow.tree.species
      ? flow.tree.referenceImageUrl
      : null);
  const views = REFERENCE_VIEWS.filter((v) => imageFor(v));
  const shown = views.includes(view) ? view : views[0];
  const own = flow.treePhoto.url;
  const marks = species ? speciesMarks(species) : [];
  const kind = kindFor({ latin: species, hebrew: name });
  const title = name
    ? fill(t.verify.match.question, { species: name })
    : t.verify.match.questionUnknown;
  const src = shown ? imageFor(shown) : own;
  const credit = shown && src === stock[shown]?.src ? stock[shown] : undefined;
  const sure = asked?.confidence;

  const body = (
    <>
      <div className={styles.photo}>
        {src ? (
          <img
            src={src}
            alt={
              shown
                ? fill(t.verify.match.example, {
                    view: t.verify.match.views[shown],
                  })
                : t.verify.match.yourPhoto
            }
          />
        ) : null}
        {credit ? (
          <a
            className={styles.credit}
            href={credit.source}
            target="_blank"
            rel="noreferrer"
          >
            <bdi dir="ltr">
              {credit.author} · {credit.licence}
            </bdi>
          </a>
        ) : null}
      </div>

      <div className={styles.over}>
        <div className={styles.row}>
          {views.length ? (
            <div
              className={styles.tags}
              role="group"
              aria-label={t.verify.match.examples}
            >
              {views.map((v) => (
                <button
                  key={v}
                  type="button"
                  className={styles.tag}
                  aria-pressed={shown === v}
                  onClick={() => setView(v)}
                >
                  {t.verify.match.views[v]}
                </button>
              ))}
            </div>
          ) : marks.length ? (
            <ul className={styles.tags} aria-label={t.verify.match.marks}>
              {marks.map((mark) => (
                <li key={mark} className={styles.mark}>
                  {mark}
                </li>
              ))}
            </ul>
          ) : null}
          {shown && own ? <OwnPhoto src={own} /> : null}
        </div>

        <section className={styles.card} aria-labelledby="match-name">
          <span className={styles.tree} aria-hidden="true">
            <TreeArt kind={kind} height={79} />
          </span>
          <div className={styles.words}>
            <p className={styles.label}>
              {sure
                ? fill(t.verify.match.identified, {
                    percent: formatPercent(sure),
                  })
                : t.verify.match.guideLabel}
              {candidates.length > 1 ? (
                <>
                  {" · "}
                  <span className={styles.option}>
                    {fill(t.verify.match.option, {
                      number: formatNumber(at + 1),
                      total: formatNumber(candidates.length),
                    })}
                  </span>
                </>
              ) : null}
            </p>
            <h2 id="match-name" className={styles.name}>
              {name || t.verify.match.questionUnknown}
            </h2>
            {species && species !== name ? (
              <p className={styles.name} lang="la">
                <bdi>{species}</bdi>
              </p>
            ) : null}
          </div>
        </section>
      </div>

      <div className={styles.answers}>
        {verify.isError ? (
          <p role="alert" className={actions.error}>
            {t.verify.match.failed}
          </p>
        ) : null}
        <button
          type="button"
          className={styles.yes}
          disabled={busy}
          aria-busy={busy && chosen === "same"}
          onClick={() => answer("same")}
        >
          {name
            ? fill(t.verify.match.yesSpecies, { species: name })
            : t.verify.match.yesTree}
        </button>
        <div className={styles.others}>
          {(["different", "not_sure"] as const).map((value) => (
            <button
              key={value}
              type="button"
              className={styles.other}
              disabled={busy}
              aria-busy={busy && chosen === value}
              onClick={value === "different" ? no : () => answer(value)}
            >
              {value === "different"
                ? last
                  ? candidates.length > 1
                    ? t.verify.match.none
                    : t.verify.match.noOther
                  : t.verify.match.noNext
                : t.verify.match.notSure}
              <span aria-hidden="true"> &gt;</span>
            </button>
          ))}
        </div>
      </div>
    </>
  );

  if (isDesktop) {
    return (
      <MapScreen title={title} back={afterCheck()} phone="page">
        <div className={styles.desktop}>{body}</div>
      </MapScreen>
    );
  }

  // The question is the heading for screen readers only: the card names the
  // species.
  return (
    <main className={styles.page} aria-labelledby="match-title">
      <h1 id="match-title" aria-live="polite" className={styles.visuallyHidden}>
        {title}
      </h1>
      <button type="button" className={styles.back} onClick={back}>
        <span aria-hidden="true">{"<"}</span>
        {t.nav.back}
      </button>
      {body}
    </main>
  );
}

/** The photo just taken, small; tapped, large in a brown sheet (1762:30603). */
function OwnPhoto({ src }: { src: string }) {
  return (
    <Dialog
      className={styles.sheet}
      title={t.verify.match.yourPhoto}
      trigger={
        <button
          type="button"
          className={styles.own}
          aria-label={t.verify.match.yourPhoto}
        >
          <img src={src} alt="" />
          <span className={styles.expand} aria-hidden="true">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path
                d="M7 1h4v4M11 1 7.2 4.8M5 11H1V7M1 11l3.8-3.8"
                stroke="currentColor"
                strokeWidth="1.3"
              />
            </svg>
          </span>
        </button>
      }
    >
      <Dialog.Close
        className={styles.handle}
        aria-label={t.verify.capture.close}
      />
      <img className={styles.ownLarge} src={src} alt="" />
    </Dialog>
  );
}
