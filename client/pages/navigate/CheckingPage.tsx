import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { MapScreen } from "../../features/map";
import { currentFlow } from "../../features/verifications/flow";
import { TreePicture } from "../../features/verifications/TreePicture";
import { t } from "../../lib/i18n";
import styles from "./CheckingPage.module.css";

/** How long the check takes before the comparison opens. */
const CHECK_MS = 2500;

/**
 * Wireframe 644:28670, new in 28.11: after the photo, a moment while it is
 * compared with the trees nearby, with a scan line passing over it. Then
 * the comparison (MatchPage). There is no classifier yet, so for now this
 * is a fixed pause that lets the upload settle and the step feel deliberate.
 */
export default function CheckingPage() {
  const navigate = useNavigate();
  const [flow] = useState(currentFlow);

  useEffect(() => {
    const timer = setTimeout(
      () => navigate("/navigate/match", { replace: true }),
      CHECK_MS,
    );
    return () => clearTimeout(timer);
  }, [navigate]);

  if (!flow.treePhoto) return <Navigate to="/navigate/capture" replace />;

  return (
    <MapScreen title={t.verify.checking.title} back={false} phone="page">
      <div className={styles.scan} aria-hidden="true">
        <TreePicture src={flow.treePhoto.url} alt="" size="lg" />
        <span className={styles.line} />
      </div>
      <p role="status" className={styles.body}>
        {t.verify.checking.body}
      </p>
      <span className={styles.dots} aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
    </MapScreen>
  );
}
