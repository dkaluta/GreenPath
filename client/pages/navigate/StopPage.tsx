import { useCallback, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import type { TreeCardChange } from "../../features/map/MapView";
import { CheckMap } from "../../features/routes/CheckMap";
import { CHECK_VIEW } from "../../features/routes/checkView";
import { afterCheck } from "../../features/routes/keptRoute";
import {
  clearFlow,
  readFlow,
  startFlow,
  type StopTree,
} from "../../features/verifications/flow";
import { StopPrompt } from "./StopPrompt";
import styles from "./StopPage.module.css";

/**
 * Figma 1058:685, "עץ לאימות": a tree that needs checking, on its own
 * screen. Navigation asks in place, over its own map (NavigatePage); this
 * route is for a tree tapped on the home map, the "stop here" button, and
 * coming back from sign-in in the middle of a check.
 *
 *     navigate("/navigate/stop", { state: { tree } });
 *
 * Without one it carries on with the check in progress; with none in
 * progress there is nothing to ask, so back to the map or the walk.
 */
export default function StopPage() {
  const location = useLocation();
  const navigate = useNavigate();

  // Read once: a new tree starts a fresh check; otherwise carry on with the
  // one in progress.
  const [tree, setTree] = useState<StopTree | null>(() => {
    const passed = (location.state as { tree?: StopTree } | null)?.tree;
    if (passed) return startFlow(passed).tree;
    return readFlow()?.tree ?? null;
  });

  // Another tree tapped on the map: the card is about that one now.
  const select = useCallback(
    (tapped: StopTree) => setTree(startFlow(tapped).tree),
    [],
  );

  // Back where the person came from: the home map, or navigation.
  const opened = location.key === "default";
  const later = useCallback(() => {
    clearFlow();
    if (opened) navigate("/", { replace: true });
    else navigate(-1);
  }, [opened, navigate]);

  // One card at a time: a street tree's card hides this one. Closing that
  // leaves nothing open, so back to the map they came from.
  const [covered, setCovered] = useState(false);
  const onTreeCard = useCallback(
    (change: TreeCardChange) => {
      setCovered(change === "opened");
      if (change === "closed") later();
    },
    [later],
  );

  if (!tree) return <Navigate to={afterCheck()} replace />;

  return (
    <main className={styles.screen}>
      {/* The map they came from stays behind the panel, around the tree. */}
      <CheckMap
        tree={tree}
        bottom={CHECK_VIEW.bottom}
        onSelect={select}
        onTreeCard={onTreeCard}
        onEmptyTap={later}
      />
      {covered ? null : <StopPrompt tree={tree} onLater={later} />}
    </main>
  );
}
