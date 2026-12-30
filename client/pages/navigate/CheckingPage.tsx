import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { kindFor } from "../../features/collection/kinds";
import { currentFlow, writeFlow } from "../../features/verifications/flow";
import { FOUND_MS, FOUND_STILL_MS } from "../../features/verifications/collect";
import {
  identifiedTree,
  identifyPhoto,
} from "../../features/verifications/identify";
import { VerifiedTree } from "../../features/verifications/VerifiedTree";
import { t } from "../../lib/i18n";

/** The least time before the yellow tree settles, however quick the answer. */
const SETTLE_MS = 1800;
/** The longest wait for an answer; the comparison opens without one. */
const MAX_WAIT_MS = 10_000;

/**
 * Figma 4005 (full flow), after "Ready for dev" 1058:1179 ("אנימציית טעינת תמונה מאומתת"): after
 * the photo, the photo darkened with a yellow tree over it that changes
 * from kind to kind while it is compared with the trees nearby, then
 * stops on the kind of tree it found, which shrinks into the person's
 * avatar. Then the comparison (MatchPage).
 * Meanwhile the photo is identified (features/verifications/identify.ts),
 * and the species to ask about follow the answer; without one in time it is
 * the one the data expects.
 */
export default function CheckingPage() {
  const navigate = useNavigate();
  const [flow, setFlow] = useState(currentFlow);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    const asked = currentFlow();
    if (!asked.treePhoto) return;
    let stopped = false;
    const wait = (ms: number) =>
      new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));
    void (async () => {
      const [found] = await Promise.all([
        Promise.race([identifyPhoto(asked), wait(MAX_WAIT_MS)]),
        wait(SETTLE_MS),
      ]);
      if (stopped) return;
      const next = { ...asked, tree: identifiedTree(asked.tree, found) };
      writeFlow(next);
      setFlow(next);
      setSettled(true);
      await wait(
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? FOUND_STILL_MS
          : FOUND_MS,
      );
      if (!stopped) navigate("/navigate/match", { replace: true });
    })();
    return () => {
      stopped = true;
    };
  }, [navigate]);

  if (!flow.treePhoto) return <Navigate to="/navigate/capture" replace />;

  return (
    <VerifiedTree
      photo={flow.treePhoto.url}
      kind={
        settled
          ? kindFor({
              latin: flow.tree.candidates?.[0]?.species ?? flow.tree.species,
            })
          : null
      }
      status={`${t.verify.checking.title} ${t.verify.checking.body}`}
      // Figma 4005 (full flow): the tree and the avatar, no logo.
      logo={false}
      collect
    />
  );
}
