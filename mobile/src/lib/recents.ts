import { useState } from "react";
import type { Place } from "@client/features/places/search";
import { addRecent, readRecents } from "@client/features/places/recents";

/**
 * The last few destinations chosen, kept on this phone only: the web's
 * rules (client/pages/home/recents.ts) over the localStorage that
 * expo-sqlite provides (installed in src/app/_layout.tsx).
 */
export function useRecents() {
  const [recents, setRecents] = useState<Place[]>(() => readRecents());
  return {
    recents,
    add: (place: Place) => setRecents(addRecent(place)),
  };
}
