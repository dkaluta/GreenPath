import type { WalkActivityProps } from "./WalkActivity";

/*
 * Android has no Live Activities, and expo-widgets' factory throws when
 * WalkActivity.tsx loads there, so the Android build never imports it.
 * A navigation notification (a foreground-service notification) is the
 * Android equivalent, still to do (docs/11-android.markdown).
 */
export function useWalkActivity(
  props: WalkActivityProps | null,
  ended: boolean,
) {
  void props;
  void ended;
}
