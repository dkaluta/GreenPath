import type { ClassLevelUp } from "@shared/schemas/classLevelUp";
import { useMutation } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { t } from "../../lib/i18n";
import styles from "../export/VerifiedTreesDownload.module.css";
import { useReviewAccess } from "../review/hooks";
import { useDemoMode } from "./mode";

/**
 * The settings' card, in demo mode, that opens a level-up on the phone of
 * everyone in the class (./classLevelUp.ts). For reviewers alone; the
 * server refuses anyone else as well. Shown only to someone signed in.
 */
export function ClassLevelUpCard() {
  const demo = useDemoMode();
  const access = useReviewAccess();
  const send = useMutation({
    mutationFn: () =>
      api<ClassLevelUp>("/api/demo/level-up", { method: "POST" }),
  });
  if (!demo || !access.data?.reviewer) return null;

  return (
    <section className={styles.card} aria-labelledby="class-title">
      <h2 id="class-title" className={styles.title}>
        {t.classLevelUp.title}
      </h2>
      <p className={styles.body}>{t.classLevelUp.body}</p>
      <button
        type="button"
        className={styles.button}
        disabled={send.isPending}
        aria-busy={send.isPending}
        onClick={() => send.mutate()}
      >
        {t.classLevelUp.send}
      </button>
      <p role="status" className={styles.body}>
        {send.isError
          ? t.classLevelUp.failed
          : send.isSuccess
            ? t.classLevelUp.sent
            : null}
      </p>
    </section>
  );
}
