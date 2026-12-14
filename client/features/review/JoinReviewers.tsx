import { useState } from "react";
import { Link } from "react-router";
import { Button, Dialog, Field, Textarea, useToast } from "../../components";
import { t } from "../../lib/i18n";
import { useRequestReviewer, useReviewAccess } from "./hooks";
import styles from "./JoinReviewers.module.css";

/**
 * A quiet line at the foot of the collection page: reviewers get a link to
 * the review screen; anyone else can ask to become one, and sees where
 * their request stands. The Hasadna's team decides, in the review screen.
 */
export function JoinReviewers() {
  const access = useReviewAccess();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const request = useRequestReviewer();
  const toast = useToast();

  if (!access.data) return null;
  const words = t.review.join;

  if (access.data.reviewer) {
    return (
      <p className={styles.line}>
        <Link to="/review" className={styles.link}>
          {words.open}
        </Link>
      </p>
    );
  }
  if (access.data.request?.status === "pending") {
    return <p className={styles.line}>{words.pending}</p>;
  }

  const send = () =>
    request.mutate(
      { message: message.trim() || undefined },
      {
        onSuccess: () => {
          setOpen(false);
          setMessage("");
          toast.add({ title: words.sent });
        },
        onError: () => toast.add({ title: words.failed, type: "error" }),
      },
    );

  return (
    <p className={styles.line}>
      {access.data.request?.status === "declined" ? (
        <span className={styles.note}>{words.declined} </span>
      ) : null}
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={words.title}
        description={words.intro}
        trigger={
          <button type="button" className={styles.link}>
            {words.link}
          </button>
        }
        footer={
          <>
            <Dialog.Close render={<Button variant="secondary" />}>
              {words.cancel}
            </Dialog.Close>
            <Button loading={request.isPending} onClick={send}>
              {words.send}
            </Button>
          </>
        }
      >
        <Field label={words.message}>
          <Textarea
            rows={3}
            maxLength={1000}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
        </Field>
      </Dialog>
    </p>
  );
}
