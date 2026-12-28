import type { Rarity } from "@shared/rarity";
import { pointsFor } from "@shared/points";
import type { Award } from "@shared/schemas/points";
import {
  STORY_FIX_ACCURACY_M,
  STORY_TEMPLATE_KEYS,
  type StoryTemplate,
} from "@shared/schemas/story";
import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { Spinner, useToast } from "../../components";
import { useCollection } from "../../features/collection/hooks";
import { kindFor } from "../../features/collection/kinds";
import { rankFor } from "../../features/collection/progress";
import { TreeArt } from "../../features/collection/TreeArt";
import { Score } from "../../features/points/Score";
import { useUserLocation } from "../../features/map";
import { CheckMap } from "../../features/routes/CheckMap";
import { afterCheck } from "../../features/routes/keptRoute";
import {
  useAddStory,
  useHelpful,
  useStories,
} from "../../features/stories/hooks";
import {
  storyError,
  storyText,
  templateChoices,
} from "../../features/stories/words";
import { fill, formatNumber } from "../../features/walks/format";
import { ApiRequestError } from "../../lib/api";
import { cx } from "../../lib/cx";
import { t } from "../../lib/i18n";
import { useBlockSize } from "../../lib/useBlockSize";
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
 * worth, one step at a time (Score). The Figma's box for writing a memory takes set phrases instead
 * (shared/schemas/story.ts), with no free text and no sign of who left
 * them; a phrase someone else left on the tree shows above it. Then on to
 * the level-up screen, if this tree moved the person up a stage, or back to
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
  state: { tree, rarity, award, before },
}: {
  state: ThanksState;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const collection = useCollection();
  const stories = useStories(tree.id);
  const helpful = useHelpful(tree.id);
  const add = useAddStory(tree.id);
  const here = useUserLocation({ auto: false });
  const card = useRef<HTMLElement>(null);

  const [template, setTemplate] = useState<StoryTemplate | null>(null);
  const [words, setWords] = useState<Record<string, string>>({});
  const [locating, setLocating] = useState(false);

  useEffect(() => card.current?.focus({ preventScroll: true }), []);

  // The card grows with its score and what others left on the tree: the map
  // keeps the tree and its credit above it.
  const covered = useBlockSize(card, 456) + 12;

  const plain = pointsFor(rarity);
  const next = useCallback(() => {
    const now = award?.total ?? (before ? before.points + plain : 0);
    const had = award ? award.total - award.points : (before?.points ?? 0);
    // The first tree of all starts the first stage; later ones may end one.
    const up =
      before !== null &&
      now > had &&
      (before.trees === 0 || rankFor(now).level > rankFor(had).level);
    if (up)
      navigate("/navigate/level", {
        replace: true,
        state: { trees: before.trees + 1, points: now },
      });
    else navigate(afterCheck(), { replace: true });
  }, [award, before, navigate, plain]);

  // Nothing for a tree they had already checked: its points count once.
  const earned =
    collection.data && !collection.isFetching && before
      ? collection.data.points > before.points
      : true;

  const choices = template ? templateChoices(t, template) : [];
  const ready =
    template !== null && choices.every((choice) => words[choice.slot]);
  const left = stories.data?.stories.find(
    (story) => !story.mine && storyText(t, story.template, story.words),
  );

  // "Save" pressed: the note goes once a precise fix arrives, since notes
  // are left only by the tree. Worked out while rendering, as fixes come.
  if (
    locating &&
    template &&
    here.position &&
    here.accuracy !== null &&
    here.accuracy <= STORY_FIX_ACCURACY_M &&
    here.timestamp !== null &&
    !add.isPending
  ) {
    setLocating(false);
    const [lng, lat] = here.position;
    add.mutate(
      {
        template,
        words,
        location: { lat, lng },
        accuracy_m: here.accuracy,
        located_at: new Date(here.timestamp).toISOString(),
      },
      {
        onSuccess: () => {
          toast.add({ title: t.stories.saved });
          next();
        },
      },
    );
  }
  if (locating && here.error) setLocating(false);

  const busy = locating || add.isPending;
  const error = here.error
    ? t.stories.errors.location
    : add.error
      ? storyError(
          t,
          add.error instanceof ApiRequestError ? add.error.code : undefined,
        )
      : null;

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
            <TreeArt
              kind={kindFor({ latin: tree.species })}
              height={award ? 56 : 79}
            />
          </span>
          <h1 id="thanks-title" className={styles.title}>
            {rarity ? t.stories.rare : t.stories.thanks}
          </h1>
          {award ? (
            <Score award={award} />
          ) : earned ? (
            <p className={styles.points}>
              {fill(t.stories.points, { count: formatNumber(plain) })}
            </p>
          ) : null}

          {left ? (
            <div className={styles.left}>
              <p>
                <span className={styles.leftLabel}>{t.stories.left}</span>{" "}
                {storyText(t, left.template, left.words)}
              </p>
              <button
                type="button"
                className={styles.pill}
                aria-pressed={left.marked}
                disabled={helpful.isPending}
                onClick={() =>
                  helpful.mutate({ id: left.id, marked: !left.marked })
                }
              >
                {t.stories.helpful}
              </button>
            </div>
          ) : null}

          {stories.data?.can_add ? (
            <div className={styles.memory}>
              <h2 className={styles.prompt}>{t.stories.prompt}</h2>
              <div className={styles.box}>
                {template ? (
                  <>
                    <div className={styles.sentence}>
                      <p aria-live="polite">{storyText(t, template, words)}</p>
                      <button
                        type="button"
                        className={styles.change}
                        disabled={busy}
                        onClick={() => {
                          setTemplate(null);
                          setWords({});
                          add.reset();
                        }}
                      >
                        {t.stories.change}
                      </button>
                    </div>
                    {choices.map((choice) => (
                      <div
                        key={choice.slot}
                        className={styles.pills}
                        role="group"
                        aria-label={t.stories.choose}
                      >
                        {choice.words.map(({ word, text }) => (
                          <button
                            key={word}
                            type="button"
                            className={styles.pill}
                            aria-pressed={words[choice.slot] === word}
                            disabled={busy}
                            onClick={() =>
                              setWords((now) => ({
                                ...now,
                                [choice.slot]: word,
                              }))
                            }
                          >
                            {text}
                          </button>
                        ))}
                      </div>
                    ))}
                  </>
                ) : (
                  <div
                    className={styles.pills}
                    role="group"
                    aria-label={t.stories.choose}
                  >
                    {STORY_TEMPLATE_KEYS.map((key) => (
                      <button
                        key={key}
                        type="button"
                        className={styles.pill}
                        onClick={() => setTemplate(key)}
                      >
                        {storyText(t, key, {})}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>

        <p role="status" className={styles.status}>
          {locating ? t.stories.locating : null}
        </p>
        {error ? (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        ) : null}

        <div className={styles.actions}>
          {stories.data?.can_add ? (
            <button
              type="button"
              className={styles.save}
              disabled={!ready || busy}
              aria-busy={busy}
              onClick={() => {
                add.reset();
                setLocating(true);
                here.start();
              }}
            >
              {busy ? <Spinner size="sm" /> : t.stories.save}
            </button>
          ) : null}
          <button type="button" className={styles.close} onClick={next}>
            {t.stories.close}
            <span aria-hidden="true"> &gt;</span>
          </button>
        </div>
      </section>
    </main>
  );
}
