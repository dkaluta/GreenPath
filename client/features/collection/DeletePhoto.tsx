import { AlertDialog, useToast } from "../../components";
import { t } from "../../lib/i18n";
import { TrashIcon } from "../verifications/icons";
import { fill, formatNumber, plural } from "../walks/format";
import { useDeletePhoto } from "./hooks";

/**
 * Deletes one of the person's photos, and the check it was sent with. Asks
 * first, and says what it costs: how many points come off.
 */
export function DeletePhoto({
  path,
  points,
  className,
  children,
}: {
  path: string;
  /** What the check earned; null when that is not known. */
  points: number | null;
  className?: string;
  /** Words beside the bin; without them, the bin alone. */
  children?: string;
}) {
  const remove = useDeletePhoto();
  const toast = useToast();
  const words = t.collection.deletePhoto;
  const counted = (forms: { one: string; other: string }, count: number) =>
    fill(plural(forms, count), { count: formatNumber(count) });
  return (
    <AlertDialog
      trigger={
        <button
          type="button"
          className={className}
          aria-label={words.label}
          title={words.label}
          disabled={remove.isPending}
        >
          <TrashIcon />
          {children}
        </button>
      }
      title={words.title}
      description={
        points === null
          ? words.body
          : points
            ? counted(words.bodyPoints, points)
            : words.bodyFree
      }
      confirmLabel={words.confirm}
      cancelLabel={t.places.cancel}
      destructive
      onConfirm={() =>
        remove.mutate(path, {
          onSuccess: () =>
            toast.add({
              title: points ? counted(words.donePoints, points) : words.done,
            }),
          onError: () => toast.add({ title: words.failed }),
        })
      }
    />
  );
}
