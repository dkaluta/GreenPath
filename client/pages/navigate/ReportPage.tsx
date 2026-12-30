import type { ReportKind } from "@shared/schemas/report";
import { useCallback, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { Spinner, useToast } from "../../components";
import { currentPosition, useCreateReport } from "../../features/reports/hooks";
import { BottomSheet } from "../../features/verifications/BottomSheet";
import type { StopTree } from "../../features/verifications/flow";
import { ScanIcon } from "../../features/contributions/ScanIcon";
import { afterCheck } from "../../features/routes/keptRoute";
import { awardLine } from "../../features/points/words";
import { SignInPrompt } from "../../features/verifications/SignInPrompt";
import { ApiRequestError } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import styles from "./ReportPage.module.css";

const KINDS: ReportKind[] = ["missing_from_map", "no_shade", "damaged"];

/**
 * Figma 1762:28579, "עדכון חדש": a brown card with three kinds of report, a
 * tree missing from the map, no shade where the map says there is, and a
 * damaged tree; "המשך" sends the chosen one. The scan button by the title
 * photographs a tree instead. The report is placed where the phone is.
 * Navigation can pass the nearest tree
 * (`navigate("/navigate/report", { state: { tree } })`) so a "damaged"
 * report points at it.
 */
export default function ReportPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { ensureAccount } = useAuth();
  /** No temporary account could be made: they have to sign in. */
  const [signedOut, setSignedOut] = useState(false);
  const toast = useToast();
  const createReport = useCreateReport();
  const [kind, setKind] = useState<ReportKind>(KINDS[0]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tree = (location.state as { tree?: StopTree } | null)?.tree ?? null;
  const close = useCallback(() => navigate(afterCheck()), [navigate]);

  async function send() {
    setError(null);
    setPending(true);
    try {
      await ensureAccount();
    } catch (err) {
      console.error("Could not start a temporary account:", err);
      setPending(false);
      setSignedOut(true);
      return;
    }
    const point = await currentPosition();
    const treeId = kind === "damaged" ? (tree?.id ?? null) : null;

    if (!point && !treeId) {
      setPending(false);
      setError(t.report.noLocation);
      return;
    }

    createReport.mutate(
      {
        kind,
        tree_id: treeId,
        location: point && { lat: point.lat, lng: point.lng },
        street: tree?.street ?? null,
      },
      {
        onSuccess: (saved) => {
          toast.add({
            title: kind === "damaged" ? t.report.sentDamaged : t.report.sent,
            description: awardLine(saved.award, LANG, t),
          });
          close();
        },
        onError: (err) => {
          setPending(false);
          setError(
            err instanceof ApiRequestError && err.status === 401
              ? t.verify.signInTitle
              : t.report.failed,
          );
        },
      },
    );
  }

  return (
    <BottomSheet
      title={t.report.title}
      onClose={close}
      icon={
        // Photograph a tree here: the camera, then the tree is matched to
        // the map (ContributePage), and back to the walk.
        <button
          type="button"
          className={styles.scan}
          aria-label={t.report.photo.title}
          title={t.report.photo.title}
          disabled={pending}
          onClick={() =>
            navigate("/contribute", { state: { back: afterCheck() } })
          }
        >
          <ScanIcon />
        </button>
      }
    >
      {signedOut ? (
        <div className={styles.signIn}>
          <SignInPrompt />
        </div>
      ) : (
        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <fieldset className={styles.kinds} disabled={pending}>
            <legend className={styles.visuallyHidden}>{t.report.title}</legend>
            {KINDS.map((option) => (
              <label key={option} className={styles.kind}>
                <input
                  type="radio"
                  name="report-kind"
                  value={option}
                  checked={kind === option}
                  onChange={() => setKind(option)}
                />
                <span className={styles.kindTitle}>
                  {t.report.kinds[option].title}
                </span>
                <span className={styles.hint}>
                  {t.report.kinds[option].hint}
                </span>
              </label>
            ))}
          </fieldset>
          <div className={styles.actions}>
            <button type="submit" className={styles.send} disabled={pending}>
              {pending ? <Spinner size="sm" /> : t.report.send}
            </button>
            <button type="button" className={styles.cancel} onClick={close}>
              {t.report.close}
              <span aria-hidden="true"> &gt;</span>
            </button>
          </div>
        </form>
      )}

      <p role="status" className={styles.status}>
        {pending && !createReport.isPending ? t.report.locating : null}
      </p>
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
    </BottomSheet>
  );
}
