import type { Rarity } from "@shared/rarity";
import { pointsFor } from "@shared/points";
import { NOTE_MAX_LENGTH } from "@shared/schemas/note";
import type { Award } from "@shared/schemas/points";
import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { Spinner, useToast } from "../../components";
import { kindFor } from "../../features/collection/kinds";
import { rankFor } from "../../features/collection/progress";
import { TreeArt } from "../../features/collection/TreeArt";
import { useNotes, useSaveNote } from "../../features/notes/hooks";
import { Score } from "../../features/points/Score";
import { CheckMap } from "../../features/routes/CheckMap";
import { afterCheck } from "../../features/routes/keptRoute";
import { fill, formatNumber } from "../../features/walks/format";
import { cx } from "../../lib/cx";
import { t } from "../../lib/i18n";
import { useBlockSize } from "../../lib/useBlockSize";
import type { LevelUpState } from "./LevelUpPage";
import styles from "./ThanksPage.module.css";

/** What MatchPage passes on once an answer is saved. */
export type ThanksState = {
  tree: { id: string; species: string; lat: number; lng: number };
  /** Why the tree is rare, if it turned out to be. */
  rarity: Rarity | null;
  /** What it earned; null when the server gave no score. */
  award: Award | null;
  /** The person's trees and points before this one; null if not known. */
  before: { trees: number; points: number } | null;
};

/**
 * Figma 1860:2421 and, for a rare tree, 1860:2575: the card after a check,
 * over the map. Only here does the tree show what it is and what it was
 * worth, one step at a time (Score). The box is for a note of the person's
 * own, which nobody else ever sees (server/routes/notes.ts); one they wrote
 * on this tree before is there to change. Then on to the level-up screen, if
 * this tree moved the person up a stage, or back to the walk.
 *
 *   navigate("/navigate/thanks", { state: ThanksState })
 */
export default function ThanksPage() {
  const state = useLocation().state as ThanksState | null;
  if (!state?.tree) return <Navigate to={afterCheck()} replace />;
  return <Thanks state={state} />;
}

function Thanks({
  state: { tree, rarity, award, before },
}: {
  state: ThanksState;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const notes = useNotes();
  const save = useSaveNote();
  const plain = pointsFor(rarity);
  const card = useRef<HTMLElement>(null);

  const kept =
    notes.data?.notes.find((note) => note.tree_id === tree.id)?.text ?? "";
  // Null until they write: what they wrote on this tree before, if anything.
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? kept;

  useEffect(() => card.current?.focus({ preventScroll: true }), []);

  // The card grows with its score and the note: the map keeps the tree and
  // its credit above it.
  const covered = useBlockSize(card, 456) + 12;

  // The keyboard makes the card shorter: what they write stays in view.
  useEffect(() => {
    const field = document.activeElement;
    if (field instanceof HTMLTextAreaElement)
      field.scrollIntoView({ block: "nearest" });
  }, [covered]);

  const next = useCallback(() => {
    const points = award?.total ?? (before ? before.points + plain : 0);
    const had = award ? award.total - award.points : (before?.points ?? 0);
    // The first tree of all starts the first stage; later ones may end one.
    const up =
      before !== null &&
      points > had &&
      (before.trees === 0 || rankFor(points).level > rankFor(had).level);
    if (up)
      navigate("/navigate/level", {
        replace: true,
        state: { trees: before.trees + 1, points } satisfies LevelUpState,
      });
    else navigate(afterCheck(), { replace: true });
  }, [award, before, navigate, plain]);

  return (
    <main className={styles.screen}>
      <CheckMap tree={tree} bottom={covered} />
      <section
        ref={card}
        className={cx(styles.card, rarity && styles.rare)}
        aria-labelledby="thanks-title"
        tabIndex={-1}
      >
        {/* On a short screen this scrolls and the buttons stay in sight. */}
        <div className={styles.scroll}>
          <span className={styles.tree} aria-hidden="true">
            <TreeArt kind={kindFor({ latin: tree.species })} height={79} />
          </span>
          <h1 id="thanks-title" className={styles.title}>
            {rarity ? t.notes.rare : t.notes.thanks}
          </h1>
          {tree.species ? null : (
            <p className={styles.unnamed}>{t.notes.unnamed}</p>
          )}
          {award ? (
            <Score award={award} />
          ) : (
            <p className={styles.points}>
              {fill(t.notes.points, { count: formatNumber(plain) })}
            </p>
          )}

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
        </div>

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
