import { useState, type FormEvent, type ReactNode } from "react";
import { AlertDialog, Button, Input } from "../../components";
import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import { KeyIcon } from "../map/icons";
import {
  passkeyName,
  usePasskeys,
  useRemovePasskey,
  useRenamePasskey,
  type Passkey,
} from "./hooks";
import styles from "./PasskeyList.module.css";

const addedDate = new Intl.DateTimeFormat(LANG, { dateStyle: "medium" });
const words = t.auth.passkeys;

/**
 * The person's passkeys, each with its provider's icon and name (a plain
 * key when the provider is unknown), to rename or remove, and `add` (the
 * link to make another) below them. On a settings card.
 */
export function PasskeyList({ add }: { add: ReactNode }) {
  const passkeys = usePasskeys();
  const rename = useRenamePasskey();
  const remove = useRemovePasskey();
  const [editing, setEditing] = useState<string | null>(null);
  const failed = rename.isError || remove.isError;

  const items = passkeys.data ?? [];
  const onlyOne = items.length <= 1;

  return (
    <section className={styles.card} aria-labelledby="passkeys-label">
      <h2 id="passkeys-label" className={styles.label}>
        {words.label}
      </h2>

      {passkeys.isError ? (
        <p className={styles.note} role="alert">
          {words.loadFailed}
        </p>
      ) : null}

      {items.length > 0 ? (
        <ul className={styles.list}>
          {items.map((passkey) => (
            <li key={passkey.id} className={styles.item}>
              <ProviderIcon passkey={passkey} />
              {editing === passkey.id ? (
                <RenameForm
                  passkey={passkey}
                  saving={rename.isPending}
                  onCancel={() => setEditing(null)}
                  onSave={(name) =>
                    rename.mutate(
                      { id: passkey.id, name },
                      { onSuccess: () => setEditing(null) },
                    )
                  }
                />
              ) : (
                <>
                  <div className={styles.text}>
                    <span className={styles.name}>{passkeyName(passkey)}</span>
                    {passkey.name && passkey.provider ? (
                      <span className={styles.detail}>
                        {passkey.provider.name}
                      </span>
                    ) : null}
                    <span className={styles.detail}>
                      {words.added.replace(
                        "{date}",
                        addedDate.format(new Date(passkey.createdAt)),
                      )}
                    </span>
                  </div>
                  <div className={styles.actions}>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        rename.reset();
                        setEditing(passkey.id);
                      }}
                    >
                      {words.rename}
                    </Button>
                    <AlertDialog
                      trigger={
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={onlyOne || remove.isPending}
                          title={onlyOne ? words.lastOne : undefined}
                        >
                          {words.remove}
                        </Button>
                      }
                      title={words.remove}
                      description={words.removeConfirm.replace(
                        "{name}",
                        passkeyName(passkey),
                      )}
                      confirmLabel={words.remove}
                      cancelLabel={words.cancel}
                      destructive
                      onConfirm={() => remove.mutate(passkey.id)}
                    />
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      {onlyOne && items.length === 1 ? (
        <p className={styles.note}>{words.lastOne}</p>
      ) : null}
      {failed ? (
        <p className={styles.note} role="alert">
          {words.saveFailed}
        </p>
      ) : null}

      {add}
    </section>
  );
}

/**
 * The provider's icon, or the plain key. The light-background icon in both
 * themes: the panes over the map stay light in the dark theme too
 * (features/map/MapScreen.module.css). Decorative: the provider's name is
 * in the text beside it.
 */
function ProviderIcon({ passkey }: { passkey: Passkey }) {
  const icon = passkey.provider?.iconLight ?? passkey.provider?.iconDark;
  return (
    <span className={styles.icon}>
      {icon ? <img src={icon} alt="" /> : <KeyIcon size={20} />}
    </span>
  );
}

function RenameForm({
  passkey,
  saving,
  onSave,
  onCancel,
}: {
  passkey: Passkey;
  saving: boolean;
  onSave: (name: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(passkeyName(passkey));
  const trimmed = name.trim();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (trimmed) onSave(trimmed);
  }

  return (
    <form className={styles.rename} onSubmit={submit}>
      <Input
        aria-label={words.nameLabel}
        value={name}
        maxLength={120}
        autoFocus
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") onCancel();
        }}
      />
      <div className={styles.actions}>
        <Button type="submit" size="sm" loading={saving} disabled={!trimmed}>
          {words.save}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          {words.cancel}
        </Button>
      </div>
    </form>
  );
}
