import {
  STORY_FIX_ACCURACY_M,
  STORY_REPORT_REASONS,
  STORY_TEMPLATE_KEYS,
  type Story,
  type StoryReportReason,
  type StoryTemplate,
} from "@shared/schemas/story";
import { useState } from "react";
import { useLocation, useParams } from "react-router";
import { Dialog, RadioGroup, Spinner } from "../../components";
import { MapScreen, useUserLocation } from "../../features/map";
import {
  useAddStory,
  useDeleteStory,
  useHelpful,
  useReportStory,
  useStories,
} from "../../features/stories/hooks";
import {
  helpfulLine,
  storyDate,
  storyError,
  storyText,
  templateChoices,
} from "../../features/stories/words";
import actions from "../../features/verifications/actions.module.css";
import { ApiRequestError } from "../../lib/api";
import { LANG } from "../../lib/config";
import { cx } from "../../lib/cx";
import { t } from "../../lib/i18n";
import { TreeAccess } from "./TreeAccess";
import styles from "./TreeStoriesPage.module.css";

/**
 * Tree stories (mid-course review): short notes about one tree, built from
 * set phrases and shown in the reader's language, with the day and no
 * sign of who wrote them (only the writer sees "your note"), the most
 * helpful first; notes nobody
 * found helpful for a while are dimmed. One's own note is written by the
 * tree: choose a phrase, its words, then "write from here" reads a fresh,
 * precise location. Opened from a tapped tree's card on the map, which
 * passes the tree's name as location state. The Figma has no frame for
 * it: it follows the leaderboard's cards.
 */
export default function TreeStoriesPage() {
  const { id = "" } = useParams();
  const name = (useLocation().state as { name?: string } | null)?.name;
  const stories = useStories(id);
  const [status, setStatus] = useState<string | null>(null);

  return (
    <MapScreen title={t.stories.title} phone="page" back="/">
      <div className={styles.page}>
        {name ? <p className={styles.tree}>{name}</p> : null}
        <p className={styles.intro}>{t.stories.intro}</p>

        {stories.isPending ? (
          <Spinner />
        ) : stories.isError ? (
          <p role="alert" className={actions.error}>
            {t.stories.loadFailed}
          </p>
        ) : (
          <>
            {stories.data.stories.length === 0 ? (
              <p className={styles.note}>{t.stories.empty}</p>
            ) : (
              <ul className={styles.list}>
                {stories.data.stories.map((story) => (
                  <StoryCard
                    key={story.id}
                    story={story}
                    treeId={id}
                    onStatus={setStatus}
                  />
                ))}
              </ul>
            )}
            <p role="status" className={styles.note}>
              {status}
            </p>
            {stories.data.can_add ? (
              <AddStory treeId={id} onDone={() => setStatus(null)} />
            ) : (
              <p className={styles.note}>
                {stories.data.full && !stories.data.stories.some((s) => s.mine)
                  ? t.stories.full
                  : t.stories.told}
              </p>
            )}
          </>
        )}
        <TreeAccess treeId={id} />
      </div>
    </MapScreen>
  );
}

function AddStory({ treeId, onDone }: { treeId: string; onDone: () => void }) {
  const [template, setTemplate] = useState<StoryTemplate | null>(null);
  const [words, setWords] = useState<Record<string, string>>({});
  const [locating, setLocating] = useState(false);
  const here = useUserLocation({ auto: false });
  const add = useAddStory(treeId);
  const choices = template ? templateChoices(t, template) : [];
  const ready =
    template !== null && choices.every((choice) => words[choice.slot]);

  // Asked for "write from here": send once a precise fix arrives. Worked
  // out while rendering, as the fixes come.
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
          setTemplate(null);
          setWords({});
          onDone();
        },
      },
    );
  }
  if (locating && here.error) setLocating(false);

  const error = here.error
    ? t.stories.errors.location
    : add.error
      ? storyError(
          t,
          add.error instanceof ApiRequestError ? add.error.code : undefined,
        )
      : null;

  return (
    <section className={styles.form} aria-labelledby="story-add">
      <h2 id="story-add" className={styles.label}>
        {t.stories.add}
      </h2>

      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>{t.stories.choose}</legend>
        {STORY_TEMPLATE_KEYS.map((key) => (
          <label
            key={key}
            className={cx(styles.choice, template === key && styles.chosen)}
          >
            <input
              type="radio"
              name="story-template"
              value={key}
              checked={template === key}
              onChange={() => {
                setTemplate(key);
                setWords({});
              }}
            />
            {storyText(t, key, {})}
          </label>
        ))}
      </fieldset>

      {choices.map((choice) => (
        <fieldset key={choice.slot} className={styles.fieldset}>
          <legend className={styles.visuallyHidden}>
            {storyText(t, template!, words)}
          </legend>
          <div className={styles.words}>
            {choice.words.map(({ word, text }) => (
              <label
                key={word}
                className={cx(
                  styles.word,
                  words[choice.slot] === word && styles.chosen,
                )}
              >
                <input
                  type="radio"
                  name={`story-${choice.slot}`}
                  value={word}
                  checked={words[choice.slot] === word}
                  onChange={() =>
                    setWords((current) => ({ ...current, [choice.slot]: word }))
                  }
                />
                {text}
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      {template ? (
        <p className={styles.preview}>
          <span className={styles.previewLabel}>{t.stories.preview}</span>
          <span className={styles.previewText} aria-live="polite">
            {storyText(t, template, words)}
          </span>
        </p>
      ) : null}

      <p className={styles.hint}>{t.stories.hereHint}</p>
      {error ? (
        <p role="alert" className={actions.error}>
          {error}
        </p>
      ) : null}
      <button
        type="button"
        className={actions.primary}
        disabled={!ready || locating || add.isPending}
        onClick={() => {
          add.reset();
          setLocating(true);
          here.start();
        }}
      >
        {add.isPending
          ? t.stories.sending
          : locating
            ? t.stories.locating
            : t.stories.locate}
      </button>
    </section>
  );
}

function StoryCard({
  story,
  treeId,
  onStatus,
}: {
  story: Story;
  treeId: string;
  onStatus: (status: string) => void;
}) {
  const remove = useDeleteStory(treeId);
  const helpful = useHelpful(treeId);
  const text = storyText(t, story.template, story.words);
  if (!text) return null;
  return (
    <li className={cx(styles.card, story.faded && styles.faded)}>
      <p className={styles.body}>{text}</p>
      <p className={styles.meta}>
        {story.mine ? `${t.stories.yours} · ` : null}
        <time dateTime={story.created_at}>
          {storyDate(story.created_at, LANG)}
        </time>
      </p>
      <p className={styles.meta}>
        {story.helpful > 0
          ? helpfulLine(t, story.helpful, LANG)
          : story.faded
            ? t.stories.faded
            : null}
      </p>
      <div className={styles.cardActions}>
        {story.mine ? (
          <button
            type="button"
            className={actions.quiet}
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(story.id, {
                onSuccess: () => onStatus(t.stories.deleted),
                onError: () => onStatus(t.stories.errors.failed),
              })
            }
          >
            {t.stories.delete}
          </button>
        ) : (
          <>
            <button
              type="button"
              className={cx(actions.quiet, story.marked && styles.marked)}
              aria-pressed={story.marked}
              disabled={helpful.isPending}
              onClick={() =>
                helpful.mutate(
                  { id: story.id, marked: !story.marked },
                  { onError: () => onStatus(t.stories.errors.failed) },
                )
              }
            >
              {t.stories.helpful}
            </button>
            <ReportStory story={story} treeId={treeId} onStatus={onStatus} />
          </>
        )}
      </div>
    </li>
  );
}

function ReportStory({
  story,
  treeId,
  onStatus,
}: {
  story: Story;
  treeId: string;
  onStatus: (status: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<StoryReportReason>("wrong");
  const report = useReportStory(treeId);
  const send = () =>
    report.mutate(
      { id: story.id, reason },
      {
        onSuccess: () => {
          setOpen(false);
          onStatus(t.stories.reported);
        },
      },
    );

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      size="sm"
      trigger={
        <button type="button" className={actions.quiet}>
          {t.stories.report}
        </button>
      }
      title={t.stories.reportTitle}
      footer={
        <div className={actions.pair}>
          <button
            type="button"
            className={actions.secondary}
            onClick={() => setOpen(false)}
          >
            {t.stories.cancel}
          </button>
          <button
            type="button"
            className={actions.primary}
            disabled={report.isPending}
            onClick={send}
          >
            {t.stories.reportSend}
          </button>
        </div>
      }
    >
      <RadioGroup
        value={reason}
        onValueChange={(value) => setReason(value as StoryReportReason)}
        aria-label={t.stories.reportTitle}
      >
        {STORY_REPORT_REASONS.map((value) => (
          <RadioGroup.Option key={value} value={value}>
            {t.stories.reasons[value]}
          </RadioGroup.Option>
        ))}
      </RadioGroup>
      {report.error ? (
        <p role="alert" className={actions.error}>
          {storyError(
            t,
            report.error instanceof ApiRequestError
              ? report.error.code
              : undefined,
          )}
        </p>
      ) : null}
    </Dialog>
  );
}
