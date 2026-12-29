import { router } from "expo-router";

/**
 * Ends the walk: its summary takes the walk's place, so the guidance, the
 * voice and the Live Activity stop with it.
 */
export function openSummary(arrived: boolean) {
  router.replace({
    pathname: "/summary",
    params: arrived ? { arrived: "1" } : {},
  });
}
