import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import type { LiveActivity } from "expo-widgets";
import { WalkActivity, type WalkActivityProps } from "./WalkActivity";

/*
 * Keeps one Live Activity in step with the navigation screen: started on
 * the first update, updated when the words change (not on every GPS fix),
 * and ended when the screen goes or the walk ends. Where Live Activities
 * are off or unsupported, it does nothing.
 */
export function useWalkActivity(
  props: WalkActivityProps | null,
  ended: boolean,
) {
  const activity = useRef<LiveActivity<WalkActivityProps> | null>(null);
  const key = props ? JSON.stringify(props) : "";

  useEffect(() => {
    if (Platform.OS !== "ios" || !props) return;
    try {
      if (!activity.current) {
        activity.current = WalkActivity.start(props);
      } else {
        void activity.current.update(props).catch(() => {});
      }
    } catch {
      // Live Activities are off in Settings, or not supported here.
    }
    // Updated when the words change, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!ended) return;
    void activity.current?.end("default", props ?? undefined).catch(() => {});
    activity.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended]);

  useEffect(
    () => () => {
      void activity.current?.end("immediate").catch(() => {});
      activity.current = null;
    },
    [],
  );
}
