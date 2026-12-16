import type { VerificationAnswer } from "@shared/schemas/verification";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useToast } from "../../components";
import { speciesName } from "../../features/collection/species";
import { MapScreen } from "../../features/map";
import actions from "../../features/verifications/actions.module.css";
import {
  clearFlow,
  currentFlow,
  REFERENCE_VIEWS,
  type ReferenceView,
} from "../../features/verifications/flow";
import { useCreateVerification } from "../../features/verifications/hooks";
import { SignInPrompt } from "../../features/verifications/SignInPrompt";
import { TreePicture } from "../../features/verifications/TreePicture";
import { fill } from "../../features/walks/format";
import { recordTree } from "../../features/walks/session";
import { useAuth } from "../../lib/auth";
import { t } from "../../lib/i18n";
import styles from "./MatchPage.module.css";

/**
 * Wireframe 644:28325, "זה פיקוס?": since 28.11 the examples are the big
 * picture, with four views to switch between (the whole tree, a leaf, the
 * trunk, the fruit), and the person's photo is small underneath. Then
 * yes / no / not sure; there is no "take it again". "Yes" adds the species
 * to the guide. A full page, as in the wireframe.
 */
export default function MatchPage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const toast = useToast();
  const verify = useCreateVerification();
  const [flow] = useState(currentFlow);
  const [chosen, setChosen] = useState<VerificationAnswer | null>(null);
  const [view, setView] = useState<ReferenceView>("whole");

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
          navigate("/navigate");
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
  const viewName = t.verify.match.views[view];

  return (
    <MapScreen
      title={
        // A tree the data names no species for: is it the one on the map?
        name
          ? fill(t.verify.match.question, { species: name })
          : t.verify.match.questionUnknown
      }
      back="/navigate"
      phone="page"
    >
      <figure className={styles.example}>
        <TreePicture
          src={imageFor(view)}
          alt={fill(t.verify.match.example, { view: viewName })}
          size="lg"
        />
        <figcaption className={styles.label}>
          {fill(t.verify.match.example, { view: viewName })}
        </figcaption>
      </figure>

      <div
        className={styles.views}
        role="group"
        aria-label={t.verify.match.examples}
      >
        {REFERENCE_VIEWS.map((v) => (
          <button
            key={v}
            type="button"
            className={styles.view}
            aria-pressed={view === v}
            onClick={() => setView(v)}
          >
            <TreePicture src={imageFor(v)} alt="" size="sm" />
            <span className={styles.viewName}>{t.verify.match.views[v]}</span>
          </button>
        ))}
      </div>

      <div className={styles.yours}>
        <TreePicture src={flow.treePhoto.url} alt="" size="sm" />
        <p className={styles.name}>{t.verify.match.yourPhoto}</p>
      </div>

      <div className={styles.answers}>
        {verify.isError ? (
          <p role="alert" className={actions.error}>
            {t.verify.match.failed}
          </p>
        ) : null}
        <button
          type="button"
          className={actions.primary}
          disabled={busy}
          aria-busy={busy && chosen === "same"}
          onClick={() => answer("same")}
        >
          {t.verify.match.yes}
        </button>
        <div className={actions.pair}>
          <button
            type="button"
            className={actions.secondary}
            disabled={busy}
            aria-busy={busy && chosen === "different"}
            onClick={() => answer("different")}
          >
            {t.verify.match.no}
          </button>
          <button
            type="button"
            className={actions.secondary}
            disabled={busy}
            aria-busy={busy && chosen === "not_sure"}
            onClick={() => answer("not_sure")}
          >
            {t.verify.match.notSure}
          </button>
        </div>
      </div>
    </MapScreen>
  );
}
