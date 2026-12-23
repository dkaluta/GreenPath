import { Suspense } from "react";
import { Outlet } from "react-router";
import { Spinner } from "../components";
import { useKeyboardSafeArea } from "../lib/useKeyboardSafeArea";
import styles from "./Layout.module.css";

/**
 * The GreenPath screens: each fills the whole screen with the map and brings
 * its own frame (the home screen, or <MapScreen> from client/features/map/),
 * so this only gives them the screen and a spinner while one downloads.
 *
 * Applied in client/App.tsx, as a React Router "layout route":
 * https://reactrouter.com/start/declarative/routing#layout-routes
 */
export function MapLayout() {
  useKeyboardSafeArea();
  return (
    <div className={styles.fullBleed}>
      <Suspense
        fallback={
          <div className={styles.loading}>
            <Spinner />
          </div>
        }
      >
        <Outlet />
      </Suspense>
    </div>
  );
}
