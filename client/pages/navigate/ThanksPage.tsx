import type { Rarity } from "@shared/rarity";
import type { Earned } from "@shared/points";
import { NOTE_MAX_LENGTH } from "@shared/schemas/note";
import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { Spinner, useToast } from "../../components";
import { kindFor } from "../../features/collection/kinds";
import { rankFor } from "../../features/collection/progress";
import { TreeArt } from "../../features/collection/TreeArt";
import { MapView } from "../../features/map";
import { useNotes, useSaveNote } from "../../features/notes/hooks";
import { afterCheck } from "../../features/routes/keptRoute";
import { fill, formatNumber } from "../../features/walks/format";
import { cx } from "../../lib/cx";
import { t } from "../../lib/i18n";
import type { LevelUpState } from "./LevelUpPage";
import styles from "./ThanksPage.module.css";

/** What MatchPage passes on once an answer is saved. */
export type ThanksState = {
  tree: { id: string; species: string; lat: number; lng: number };
  /** Why the tree is rare, if it turned out to be. */
  rarity: Rarity | null;
  /** What the check earned, part by part; null if not known. */
  earned: Earned | null;
  /** The person's trees and points before this one; null if not known. */
  before: { trees: number; points: number } | null;
};

/**
 * Figma 1860:2421 and, for a rare tree, 1860:2575: the card after a check,
 * over the map. Only here does the tree show what it is and what it was
 * worth. The box is for a note of the person's own, which nobody else
 * ever sees (server/routes/notes.ts); one they wrote on this tree before is
 * there to change. Then on to the
 * level-up screen, if this tree moved the person up a stage, or back to
 * the walk.
 *
 *   navigate("/navigate/thanks", { state: ThanksState })
 */
export default function ThanksPage() {
  const state = useLocation().state as ThanksState | null;
  if (!state?.tree) return <Navigate to={afterCheck()} replace />;
  return <Thanks state={state} />;
}

function Thanks({
  state: { tree, rarity, earned, before },
}: {
  state: ThanksState;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const notes = useNotes();
  const save = useSaveNote();
  const card = useRef<HTMLElement>(null);

  const kept =
    notes.data?.notes.find((note) => note.tree_id === tree.id)?.text ?? "";
  // Null until they write: what they wrote on this tree before, if anything.
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? kept;

  useEffect(() => card.current?.focus({ preventScroll: true }), []);

  const next = useCallback(() => {
    const points = (before?.points ?? 0) + (earned?.total ?? 0);
    // The first tree of all starts the first stage; later ones may end one.
    const up =
      before !== null &&
      (before.trees === 0 ||
        rankFor(points).level > rankFor(before.points).level);
    if (up)
      navigate("/navigate/level", {
        replace: true,
        state: { trees: before.trees + 1, points } satisfies LevelUpState,
      });
    else navigate(afterCheck(), { replace: true });
  }, [before, earned, navigate]);

  return (
    <main className={styles.screen}>
      <MapView
        center={[tree.lng, tree.lat]}
        zoom={17}
        insets={{ bottom: 456 }}
      />
      <section
        ref={card}
        className={cx(styles.card, rarity && styles.rare)}
        aria-labelledby="thanks-title"
        tabIndex={-1}
      >
        <span className={styles.tree} aria-hidden="true">
          <TreeArt kind={kindFor({ latin: tree.species })} height={79} />
        </span>
        <h1 id="thanks-title" className={styles.title}>
          {rarity ? t.notes.rare : t.notes.thanks}
        </h1>
        {tree.species ? null : (
          <p className={styles.unnamed}>{t.notes.unnamed}</p>
        )}
        {earned && earned.total > 0 ? (
          <>
            <p className={styles.points}>
              {fill(t.notes.points, { count: formatNumber(earned.total) })}
            </p>
            {/* Then what made it up, one after the other: the base first. */}
            {earned.parts.length > 1 ? (
              <ul className={styles.parts}>
                {earned.parts.map(({ part, points }, i) => (
                  <li
                    key={part}
                    style={{ animationDelay: `${0.4 + i * 0.35}s` }}
                  >
                    {fill(t.notes.part, {
                      what: t.notes.parts[part],
                      count: formatNumber(points),
                    })}
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : null}

        {notes.data ? (
          <div className={styles.memory}>
            <label className={styles.prompt} htmlFor="thanks-note">
              {t.notes.prompt}
            </label>
            <textarea
              id="thanks-note"
              className={styles.box}
              dir={text ? "auto" : undefined}
              rows={3}
              maxLength={NOTE_MAX_LENGTH}
              placeholder={t.notes.placeholder}
              aria-describedby="thanks-private"
              value={text}
              disabled={save.isPending}
              onChange={(event) => setDraft(event.target.value)}
            />
            <p id="thanks-private" className={styles.private}>
              {t.notes.private}
            </p>
          </div>
        ) : null}

        {save.isError ? (
          <p role="alert" className={styles.error}>
            {t.notes.failed}
          </p>
        ) : null}

        <div className={styles.actions}>
          {notes.data ? (
            <button
              type="button"
              className={styles.save}
              disabled={!text.trim() || text.trim() === kept || save.isPending}
              aria-busy={save.isPending}
              onClick={() =>
                save.mutate(
                  {
                    treeId: tree.id,
                    text,
                    species: tree.species || null,
                  },
                  {
                    onSuccess: () => {
                      toast.add({ title: t.notes.saved });
                      next();
                    },
                  },
                )
              }
            >
              {save.isPending ? <Spinner size="sm" /> : t.notes.save}
            </button>
          ) : null}
          <button type="button" className={styles.close} onClick={next}>
            {t.notes.close}
            <span aria-hidden="true"> &gt;</span>
          </button>
        </div>
      </section>
    </main>
  );
}
