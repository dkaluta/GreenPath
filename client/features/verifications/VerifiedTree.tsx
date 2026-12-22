import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Avatar } from "../collection/Avatar";
import { useCollection } from "../collection/hooks";
import { KINDS, type TreeKind } from "../collection/kinds";
import { rankFor } from "../collection/progress";
import crown from "../launch/splash-crown.svg";
import { cx } from "../../lib/cx";
import { t } from "../../lib/i18n";
import { useAuth } from "../../lib/auth";
import { useMediaQuery } from "../../lib/useMediaQuery";
import { TREE_ART } from "./treeArt";
import styles from "./VerifiedTree.module.css";

/** Each kind shows this long, as the Figma's frames do (0.4 s and a 0.03 s change). */
const STEP_MS = 430;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/**
 * The photo just sent, darkened, with a big yellow tree over it (Figma
 * "Ready for dev", 1058:1179, "אנימציית טעינת תמונה מאומתת", note
 * "החשכת תמונה שצולמה"). While `kind` is null the tree changes from kind to
 * kind every 0.43 s, as the Figma's animation does, with the logo in the
 * corner; given a kind it settles on it, and shows `children` under it if
 * there are any.
 * Under reduced motion the tree stands still. Always dark, like the camera,
 * whatever the theme, so the yellow is the same in both.
 *
 * As mobile/src/contribute/VerifiedTree.tsx draws it on the phone.
 */
export function VerifiedTree({
  photo,
  kind,
  status,
  logo = true,
  children,
}: {
  /** The photo's URL (an object URL or the uploaded one). */
  photo: string | null;
  /** The tree's kind once known; while checking or saving, null. */
  kind: TreeKind | null;
  /** Read out (not shown) while checking or saving. */
  status?: string;
  /** The logo in the corner while framed; the full flow's checking (4005) has none. */
  logo?: boolean;
  /** Under the tree once settled: the words and the way on. */
  children?: ReactNode;
}) {
  const still = useMediaQuery(REDUCED_MOTION);
  const saving = kind === null;
  // As the Figma frame, tree and logo in place, until there is more to say.
  const framed = saving || children == null;
  // The Figma's frame starts on "other", the last of the nine.
  const [step, setStep] = useState(KINDS.length - 1);

  useEffect(() => {
    if (!saving || still) return;
    const timer = setInterval(
      () => setStep((i) => (i + 1) % KINDS.length),
      STEP_MS,
    );
    return () => clearInterval(timer);
  }, [saving, still]);

  const shown: TreeKind = kind ?? KINDS[still ? KINDS.length - 1 : step]!;
  const before: TreeKind | null =
    saving && !still ? KINDS[(step + KINDS.length - 1) % KINDS.length]! : null;

  return (
    <div className={cx(styles.screen, framed ? styles.saving : styles.settled)}>
      {photo ? <img className={styles.photo} src={photo} alt="" /> : null}
      <div className={styles.scrim} />

      <Me />

      <div className={styles.body}>
        {status ? (
          <p role="status" className={styles.visuallyHidden}>
            {saving ? status : null}
          </p>
        ) : null}
        <div className={styles.stage}>
          {/* The kind before fades out under the one coming in. */}
          {before ? (
            <TreeShape key={`out-${before}`} kind={before} leaving />
          ) : null}
          <TreeShape key={shown} kind={shown} settling={!saving} />
        </div>
        {framed ? null : <div className={styles.content}>{children}</div>}
      </div>

      {framed && logo ? (
        <div className={styles.logo} aria-hidden="true">
          <span
            className={styles.crown}
            style={{ "--art": `url("${crown}")` } as CSSProperties}
          />
          <span className={styles.name}>{t.appName}</span>
        </div>
      ) : null}
    </div>
  );
}

function TreeShape({
  kind,
  leaving = false,
  settling = false,
}: {
  kind: TreeKind;
  leaving?: boolean;
  settling?: boolean;
}) {
  const art = TREE_ART[kind];
  return (
    <span
      aria-hidden="true"
      className={cx(
        styles.tree,
        leaving && styles.leaving,
        settling ? styles.settling : !leaving && styles.entering,
      )}
      style={
        {
          "--art": `url("${art.src}")`,
          aspectRatio: String(art.ratio),
        } as CSSProperties
      }
    />
  );
}

/** The person's rank avatar, where the Figma frame keeps it, top end. */
function Me() {
  const { user } = useAuth();
  const collection = useCollection({ enabled: Boolean(user) });
  if (!user) return null;
  return (
    <span className={styles.me} aria-hidden="true">
      <Avatar rank={rankFor(collection.data?.trees_verified ?? 0)} />
    </span>
  );
}
