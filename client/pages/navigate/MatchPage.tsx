import type { VerificationAnswer } from "@shared/schemas/verification";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useToast } from "../../components";
import { speciesName } from "../../features/collection/species";
import { kindFor } from "../../features/collection/kinds";
import { speciesInfo } from "../../features/collection/speciesInfo";
import { TreeArt } from "../../features/collection/TreeArt";
import { BackChevron, MapScreen, useBack } from "../../features/map";
import actions from "../../features/verifications/actions.module.css";
import {
  clearFlow,
  currentFlow,
  REFERENCE_VIEWS,
  type ReferenceView,
} from "../../features/verifications/flow";
import { useCreateVerification } from "../../features/verifications/hooks";
import { SignInPrompt } from "../../features/verifications/SignInPrompt";
import { afterCheck } from "../../features/routes/keptRoute";
import { fill } from "../../features/walks/format";
import { recordTree } from "../../features/walks/session";
import { useAuth } from "../../lib/auth";
import { t } from "../../lib/i18n";
import { DESKTOP_QUERY, useMediaQuery } from "../../lib/useMediaQuery";
import styles from "./MatchPage.module.css";

/**
 * Figma 1372:854 (full flow): the person's photo across the top, and over
 * its edge the guide's card for the species the data names, with how to
 * tell it and four example views (the whole tree, a leaf, the trunk, the
 * fruit); tapping one shows it in place of the photo. Then yes / another
 * tree / not sure; there is no "take it again". "Yes" adds the species to
 * the guide. The Figma's match percent is left out: nothing scores it.
 */
export default function MatchPage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const toast = useToast();
  const verify = useCreateVerification();
  const [flow] = useState(currentFlow);
  const [chosen, setChosen] = useState<VerificationAnswer | null>(null);
  // The example chosen below, and whether it is shown in place of the photo.
  const [view, setView] = useState<ReferenceView>("whole");
  const [showing, setShowing] = useState(false);
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const back = useBack("/navigate");

  const name = speciesName(flow.tree.species);

  function answer(value: VerificationAnswer) {
    setChosen(value);
    verify.mutate(
      {
        tree_id: flow.tree.id,
        location: { lat: flow.tree.lat, lng: flow.tree.lng },
        species: flow.tree.species || null,
        street: flow.tree.street,
        answer: value,
        tree_photo_path: flow.treePhoto?.path,
        leaves_photo_path: flow.leavesPhoto?.path,
      },
      {
        onSuccess: () => {
          recordTree({
            treeId: flow.tree.id,
            species: flow.tree.species,
            answer: value,
          });
          clearFlow();
          toast.add({
            title:
              value !== "same"
                ? t.verify.match.saved
                : name
                  ? fill(t.verify.match.savedSame, { species: name })
                  : t.verify.match.savedTree,
          });
          navigate(afterCheck());
        },
      },
    );
  }

  if (!loading && !user) {
    return (
      <MapScreen title={t.verify.match.title} back="/navigate">
        <SignInPrompt />
      </MapScreen>
    );
  }

  if (!flow.treePhoto) {
    return (
      <MapScreen title={t.verify.match.title} back="/navigate" phone="page">
        <p>{t.verify.match.noPhoto}</p>
        <Link to="/navigate/capture" className={actions.primary}>
          {t.verify.match.retake}
        </Link>
      </MapScreen>
    );
  }

  const busy = verify.isPending;
  const images = flow.tree.referenceImages ?? {};
  const imageFor = (v: ReferenceView) =>
    images[v] ?? (v === "whole" ? flow.tree.referenceImageUrl : null);
  const info = flow.tree.species ? speciesInfo(flow.tree.species) : null;
  const kind = kindFor({ latin: flow.tree.species, hebrew: name });
  const title = name
    ? fill(t.verify.match.question, { species: name })
    : t.verify.match.questionUnknown;
  const shownSrc = showing ? imageFor(view) : flow.treePhoto.url;
  const shownTag = showing
    ? fill(t.verify.match.example, { view: t.verify.match.views[view] })
    : t.verify.match.yourPhoto;

  const body = (
    <>
      <figure className={styles.photo}>
        {shownSrc ? (
          <img className={styles.photoImage} src={shownSrc} alt={shownTag} />
        ) : (
          <span className={styles.photoImage} />
        )}
        <figcaption className={styles.tag}>{shownTag}</figcaption>
      </figure>

      <section className={styles.card} aria-labelledby="match-name">
        <span className={styles.stamp} aria-hidden="true">
          <TreeArt kind={kind} height={42} />
        </span>
        <p className={styles.eyebrow}>{t.verify.match.guideLabel}</p>
        <h2 id="match-name" className={styles.name}>
          {name || t.verify.match.questionUnknown}
        </h2>
        {flow.tree.species ? (
          <p className={styles.latin} lang="la">
            {flow.tree.species}
          </p>
        ) : null}

        {info?.marks?.length ? (
          <>
            <h3 className={styles.heading}>{t.verify.match.marks}</h3>
            <ul className={styles.marks}>
              {info.marks.map((mark) => (
                <li key={mark} className={styles.mark}>
                  {mark}
                </li>
              ))}
            </ul>
          </>
        ) : null}

        <h3 className={styles.heading}>{t.verify.match.compare}</h3>
        <div
          className={styles.views}
          role="group"
          aria-label={t.verify.match.examples}
        >
          {REFERENCE_VIEWS.map((v) => {
            const src = imageFor(v);
            return (
              <button
                key={v}
                type="button"
                className={styles.view}
                aria-pressed={view === v}
                onClick={() => {
                  // Tapped again while shown, it gives the photo back.
                  setShowing(!(showing && view === v));
                  setView(v);
                }}
              >
                {src ? (
                  <img className={styles.viewImage} src={src} alt="" />
                ) : (
                  <span className={styles.viewImage} />
                )}
                <span className={styles.viewName}>
                  {t.verify.match.views[v]}
                </span>
              </button>
            );
          })}
        </div>
      </section>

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
          <button
            type="button"
            className={styles.other}
            disabled={busy}
            aria-busy={busy && chosen === "different"}
            onClick={() => answer("different")}
          >
            {t.verify.match.noOther}
          </button>
          <button
            type="button"
            className={styles.other}
            disabled={busy}
            aria-busy={busy && chosen === "not_sure"}
            onClick={() => answer("not_sure")}
          >
            {t.verify.match.notSure}
          </button>
        </div>
      </div>
    </>
  );

  if (isDesktop) {
    return (
      <MapScreen title={title} back="/navigate" phone="page">
        <div className={styles.desktop}>{body}</div>
      </MapScreen>
    );
  }

  // On a phone, Figma 1372:854: the photo across the top, the guide's card
  // over its bottom edge, the answers below; the question is the heading
  // for screen readers only, as the card names the species.
  return (
    <main className={styles.page} aria-labelledby="match-title">
      <h1 id="match-title" className={styles.visuallyHidden}>
        {title}
      </h1>
      <button
        type="button"
        className={styles.back}
        aria-label={t.nav.back}
        onClick={back}
      >
        <BackChevron size={20} />
      </button>
      {body}
    </main>
  );
}
