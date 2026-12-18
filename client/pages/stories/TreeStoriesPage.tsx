import {
  STORY_MAX_LENGTH,
  STORY_REPORT_REASONS,
  type Story,
  type StoryReportReason,
} from "@shared/schemas/story";
import { useState, type FormEvent } from "react";
import { useLocation, useParams } from "react-router";
import { Dialog, RadioGroup, Spinner } from "../../components";
import { MapScreen } from "../../features/map";
import {
  useAddStory,
  useDeleteStory,
  useReportStory,
  useStories,
} from "../../features/stories/hooks";
import {
  draftNotes,
  storyDate,
  storyError,
} from "../../features/stories/words";
import actions from "../../features/verifications/actions.module.css";
import { ApiRequestError } from "../../lib/api";
import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import styles from "./TreeStoriesPage.module.css";

/**
 * Tree stories (mid-course review): short notes about one tree, each with
 * its writer's pseudonymous username and the day, newest first; a box to
 * add one's own (one per tree); and a way to report someone else's note or
 * delete one's own. Opened from a tapped tree's card on the map, which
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
            {stories.data.can_add ? (
              <AddStory treeId={id} onDone={() => setStatus(null)} />
            ) : (
              <p className={styles.note}>{t.stories.told}</p>
            )}
            <p role="status" className={styles.note}>
              {status}
            </p>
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
          </>
        )}
      </div>
    </MapScreen>
  );
}

function AddStory({ treeId, onDone }: { treeId: string; onDone: () => void }) {
  const [draft, setDraft] = useState("");
  const add = useAddStory(treeId);
  const notes = draftNotes(t, draft, LANG);
  const error =
    notes.problem ??
    (add.error
      ? storyError(
          t,
          add.error instanceof ApiRequestError ? add.error.code : undefined,
        )
      : null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!notes.ready || add.isPending) return;
    add.mutate(draft.trim(), {
      onSuccess: () => {
        setDraft("");
        onDone();
      },
    });
  };

  return (
    <form className={styles.form} onSubmit={submit}>
      <label className={styles.label} htmlFor="story-body">
        {t.stories.label}
      </label>
      <p id="story-hint" className={styles.hint}>
        {t.stories.hint}
      </p>
      <textarea
        id="story-body"
        className={styles.textarea}
        dir="auto"
        rows={4}
        maxLength={STORY_MAX_LENGTH + 20}
        placeholder={t.stories.placeholder}
        value={draft}
        aria-describedby="story-hint story-left"
        aria-invalid={Boolean(error) || notes.tooLong}
        onChange={(event) => setDraft(event.target.value)}
      />
      <p
        id="story-left"
        className={notes.tooLong ? styles.over : styles.hint}
        aria-live="polite"
      >
        {notes.left}
      </p>
      {error ? (
        <p role="alert" className={actions.error}>
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        className={actions.primary}
        disabled={!notes.ready || add.isPending}
      >
        {add.isPending ? t.stories.sending : t.stories.send}
      </button>
    </form>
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
  return (
    <li className={styles.card}>
      <p className={styles.body} dir="auto">
        {story.body}
      </p>
      <p className={styles.meta}>
        {t.stories.by} <bdi dir="ltr">{story.username}</bdi> ·{" "}
        <time dateTime={story.created_at}>
          {storyDate(story.created_at, LANG)}
        </time>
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
          <ReportStory story={story} treeId={treeId} onStatus={onStatus} />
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
  const [reason, setReason] = useState<StoryReportReason>("rude");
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
            {t.stories.reportCancel}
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
