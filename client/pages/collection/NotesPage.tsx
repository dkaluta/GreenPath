import { NOTE_MAX_LENGTH, type TreeNote } from "@shared/schemas/note";
import { useState } from "react";
import { AlertDialog, Spinner, useToast } from "../../components";
import { kindFor } from "../../features/collection/kinds";
import { speciesName } from "../../features/collection/species";
import { TreeArt } from "../../features/collection/TreeArt";
import { MapScreen } from "../../features/map";
import {
  useDeleteNote,
  useNotes,
  useSaveNote,
} from "../../features/notes/hooks";
import actions from "../../features/verifications/actions.module.css";
import { useAuth } from "../../lib/auth";
import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import styles from "./NotesPage.module.css";

const day = new Intl.DateTimeFormat(LANG, { dateStyle: "medium" });

/**
 * The person's own notes on trees, the latest first: to read, change and
 * delete. From the garden. Nobody else is shown them.
 */
export default function NotesPage() {
  const { user, loading } = useAuth();
  const notes = useNotes();
  // With no account yet there are none, and nothing to load.
  const list = notes.data?.notes ?? [];
  return (
    <MapScreen title={t.notes.mine} back="/garden" phone="page">
      <p className={styles.private}>{t.notes.private}</p>
      {loading || (user && notes.isPending) ? (
        <Spinner />
      ) : notes.isError ? (
        <p role="alert" className={actions.error}>
          {t.notes.loadFailed}
        </p>
      ) : list.length === 0 ? (
        <p>{t.notes.empty}</p>
      ) : (
        <ul className={styles.list}>
          {list.map((note) => (
            <Note key={note.tree_id} note={note} />
          ))}
        </ul>
      )}
    </MapScreen>
  );
}

function Note({ note }: { note: TreeNote }) {
  const toast = useToast();
  const save = useSaveNote();
  const remove = useDeleteNote();
  // The words while they are changed; null while they are only read.
  const [draft, setDraft] = useState<string | null>(null);
  const name = speciesName(note.species ?? "") || t.notes.aTree;

  return (
    <li className={styles.note}>
      <div className={styles.head}>
        <TreeArt kind={kindFor({ latin: note.species ?? "" })} height={40} />
        <h2 className={styles.name}>{name}</h2>
        <time className={styles.date} dateTime={note.updated_at}>
          {day.format(new Date(note.updated_at))}
        </time>
      </div>
      {draft === null ? (
        <p className={styles.text} dir="auto">
          {note.text}
        </p>
      ) : (
        <textarea
          className={styles.field}
          aria-label={t.notes.prompt}
          dir="auto"
          rows={4}
          maxLength={NOTE_MAX_LENGTH}
          value={draft}
          autoFocus
          onChange={(event) => setDraft(event.target.value)}
        />
      )}
      {save.isError ? (
        <p role="alert" className={actions.error}>
          {t.notes.failed}
        </p>
      ) : null}
      <div className={styles.actions}>
        {draft === null ? (
          <>
            <button type="button" onClick={() => setDraft(note.text)}>
              {t.notes.edit}
            </button>
            <AlertDialog
              trigger={
                <button type="button" disabled={remove.isPending}>
                  {t.notes.delete}
                </button>
              }
              title={t.notes.deleteTitle}
              description={t.notes.deleteBody}
              confirmLabel={t.notes.delete}
              cancelLabel={t.places.cancel}
              destructive
              onConfirm={() =>
                remove.mutate(note.tree_id, {
                  onError: () => toast.add({ title: t.notes.deleteFailed }),
                })
              }
            />
          </>
        ) : (
          <>
            <button
              type="button"
              disabled={!draft.trim() || save.isPending}
              aria-busy={save.isPending}
              onClick={() =>
                save.mutate(
                  { treeId: note.tree_id, text: draft },
                  { onSuccess: () => setDraft(null) },
                )
              }
            >
              {t.notes.save}
            </button>
            <button
              type="button"
              onClick={() => {
                save.reset();
                setDraft(null);
              }}
            >
              {t.places.cancel}
            </button>
          </>
        )}
      </div>
    </li>
  );
}
