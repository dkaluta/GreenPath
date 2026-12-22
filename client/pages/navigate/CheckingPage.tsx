import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { kindFor } from "../../features/collection/kinds";
import { currentFlow } from "../../features/verifications/flow";
import { VerifiedTree } from "../../features/verifications/VerifiedTree";
import { t } from "../../lib/i18n";

/** How long the check takes before the comparison opens. */
const CHECK_MS = 2500;
/** When, in that time, the yellow tree stops changing and settles. */
const SETTLE_MS = 1800;

/**
 * Figma 4005 (full flow), after "Ready for dev" 1058:1179 ("אנימציית טעינת תמונה מאומתת"): after
 * the photo, the photo darkened with a yellow tree over it that changes
 * from kind to kind while it is compared with the trees nearby, then
 * settles on the kind of tree being checked. Then the comparison
 * (MatchPage). There is no classifier yet, so for now this is a fixed
 * pause that lets the upload settle and the step feel deliberate.
 */
export default function CheckingPage() {
  const navigate = useNavigate();
  const [flow] = useState(currentFlow);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    const settle = setTimeout(() => setSettled(true), SETTLE_MS);
    const next = setTimeout(
      () => navigate("/navigate/match", { replace: true }),
      CHECK_MS,
    );
    return () => {
      clearTimeout(settle);
      clearTimeout(next);
    };
  }, [navigate]);

  if (!flow.treePhoto) return <Navigate to="/navigate/capture" replace />;

  return (
    <VerifiedTree
      photo={flow.treePhoto.url}
      kind={settled ? kindFor({ latin: flow.tree.species }) : null}
      status={`${t.verify.checking.title} ${t.verify.checking.body}`}
      // Figma 4005 (full flow): the tree and the avatar, no logo.
      logo={false}
    />
  );
}
