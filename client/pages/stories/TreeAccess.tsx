import {
  ACCESS_PHRASE_KEYS,
  isAccessPhrase,
  type AccessPhrase,
  type TreeAccess as Phrase,
} from "@shared/schemas/access";
import { STORY_FIX_ACCURACY_M } from "@shared/schemas/story";
import { useState } from "react";
import { Spinner } from "../../components";
import {
  useDeleteAccess,
  useSayAccess,
  useTreeAccess,
} from "../../features/access/hooks";
import {
  accessText,
  confirmLine,
  peopleLine,
} from "../../features/access/words";
import { useUserLocation } from "../../features/map";
import { storyError } from "../../features/stories/words";
import actions from "../../features/verifications/actions.module.css";
import { ApiRequestError } from "../../lib/api";
import { LANG } from "../../lib/config";
import { cx } from "../../lib/cx";
import { t } from "../../lib/i18n";
import styles from "./TreeStoriesPage.module.css";

/**
 * Access phrases at a tree (shared/schemas/access.ts), a section of the
 * tree's notes page: what people standing here said about the pavement,
 * how many said each, never who. One phrase per person per tree, said from
 * a fresh, precise location by the tree: choosing someone else's confirms
 * it, saying one's own again keeps it from fading.
 */
export function TreeAccess({ treeId }: { treeId: string }) {
  const list = useTreeAccess(treeId);
  const say = useSayAccess(treeId);
  const remove = useDeleteAccess(treeId);
  const here = useUserLocation({ auto: false });
  const [choice, setChoice] = useState<AccessPhrase | null>(null);
  // The phrase waiting for a precise fix before it is sent.
  const [sending, setSending] = useState<AccessPhrase | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  if (
    sending &&
    here.position &&
    here.accuracy !== null &&
    here.accuracy <= STORY_FIX_ACCURACY_M &&
    here.timestamp !== null &&
    !say.isPending
  ) {
    setSending(null);
    const [lng, lat] = here.position;
    say.mutate(
      {
        phrase: sending,
        location: { lat, lng },
        accuracy_m: here.accuracy,
        located_at: new Date(here.timestamp).toISOString(),
      },
      { onSuccess: () => setChoice(null) },
    );
  }
  if (sending && here.error) setSending(null);

  const start = (phrase: AccessPhrase) => {
    say.reset();
    setStatus(null);
    setSending(phrase);
    here.start();
  };
  const busy = sending !== null || say.isPending;
  const code =
    say.error instanceof ApiRequestError ? say.error.code : undefined;
  const error = here.error
    ? t.stories.errors.location
    : say.error
      ? code === "already_told"
        ? t.stories.access.told
        : storyError(t, code)
      : null;

  return (
    <section className={styles.form} aria-labelledby="access-title">
      <h2 id="access-title" className={styles.label}>
        {t.stories.access.title}
      </h2>
      <p className={styles.intro}>{t.stories.access.intro}</p>

      {list.isPending ? (
        <Spinner />
      ) : list.isError ? (
        <p role="alert" className={actions.error}>
          {t.stories.access.loadFailed}
        </p>
      ) : (
        <>
          {list.data.phrases.length === 0 ? (
            <p className={styles.note}>{t.stories.access.empty}</p>
          ) : (
            <ul className={styles.list}>
              {list.data.phrases.map((phrase) => {
                const key = phrase.phrase;
                // One from a newer app: not shown.
                if (!isAccessPhrase(key)) return null;
                return (
                  <PhraseCard
                    key={key}
                    phrase={phrase}
                    canConfirm={list.data.can_add}
                    busy={busy || remove.isPending}
                    onSay={() => start(key)}
                    onDelete={() =>
                      remove.mutate(undefined, {
                        onSuccess: () => setStatus(t.stories.access.deleted),
                        onError: () => setStatus(t.stories.errors.failed),
                      })
                    }
                  />
                );
              })}
            </ul>
          )}
          <p role="status" className={styles.note}>
            {status}
          </p>

          {list.data.can_add ? (
            <fieldset className={styles.fieldset}>
              <legend className={styles.legend}>{t.stories.access.add}</legend>
              {ACCESS_PHRASE_KEYS.map((key) => (
                <label
                  key={key}
                  className={cx(styles.choice, choice === key && styles.chosen)}
                >
                  <input
                    type="radio"
                    name="access-phrase"
                    value={key}
                    checked={choice === key}
                    onChange={() => setChoice(key)}
                  />
                  {accessText(t, key)}
                </label>
              ))}
            </fieldset>
          ) : null}

          {list.data.can_add || busy ? (
            <p className={styles.hint}>{t.stories.access.hereHint}</p>
          ) : null}
          {error ? (
            <p role="alert" className={actions.error}>
              {error}
            </p>
          ) : null}
          {list.data.can_add ? (
            <button
              type="button"
              className={actions.primary}
              disabled={!choice || busy}
              onClick={() => choice && start(choice)}
            >
              {say.isPending
                ? t.stories.sending
                : sending
                  ? t.stories.locating
                  : t.stories.access.locate}
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}

function PhraseCard({
  phrase,
  canConfirm,
  busy,
  onSay,
  onDelete,
}: {
  phrase: Phrase;
  canConfirm: boolean;
  busy: boolean;
  onSay: () => void;
  onDelete: () => void;
}) {
  const text = accessText(t, phrase.phrase);
  if (!text) return null;
  return (
    <li className={styles.card}>
      <p className={styles.body}>{text}</p>
      <p className={styles.meta}>
        {phrase.mine ? `${t.stories.access.yours} · ` : null}
        {peopleLine(t, phrase.people, LANG)}
      </p>
      <p className={styles.meta}>{confirmLine(t, phrase.confirmed, LANG)}</p>
      <div className={styles.cardActions}>
        {phrase.mine ? (
          <>
            <button
              type="button"
              className={actions.quiet}
              disabled={busy}
              onClick={onSay}
            >
              {t.stories.access.still}
            </button>
            <button
              type="button"
              className={actions.quiet}
              disabled={busy}
              onClick={onDelete}
            >
              {t.stories.access.delete}
            </button>
          </>
        ) : canConfirm ? (
          <button
            type="button"
            className={actions.quiet}
            disabled={busy}
            onClick={onSay}
          >
            {t.stories.access.confirm}
          </button>
        ) : null}
      </div>
    </li>
  );
}
