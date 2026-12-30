import type { Route } from "@shared/schemas/route";
import type { Line } from "@client/features/routes/progress";
import { useQueries } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getTrees } from "@/lib/api";
import { readReported } from "./reported";
import { playTreeSound } from "./useVoice";
import {
  cornersAlong,
  DISCOVERY_RULES,
  nextPrompt,
  ORDINARY_RULES,
  promptStands,
  tilesAlong,
  treesAlong,
  type Prompt,
  type RouteTree,
} from "./treePrompts";

/**
 * The tree to photograph just ahead, while walking: the rules are in
 * ./treePrompts.ts. The trees come from GET /api/trees along the route,
 * once per walk. A new prompt plays the tree's sound and taps the phone
 * twice, lightly, unless it is spoken (`quiet`, while the voice is on:
 * useVoice.ts); the turn taps are single and heavier, with no sound.
 *
 * `along` is where the person is on the line, or null while there is no
 * fix or they are off the route: then nothing is prompted. `now` is the
 * time of that fix, in milliseconds.
 */
export function useTreePrompts({
  route,
  line,
  along,
  now,
  discovery,
  quiet = false,
}: {
  route: Route;
  line: Line;
  along: number | null;
  now: number;
  discovery: boolean;
  /** The prompt is spoken: no sound or taps. */
  quiet?: boolean;
}) {
  const tiles = useMemo(() => tilesAlong(route.geometry.coordinates), [route]);
  const results = useQueries({
    queries: tiles.map((bbox) => ({
      queryKey: ["trees", bbox],
      queryFn: ({ signal }: { signal: AbortSignal }) => getTrees(bbox, signal),
      staleTime: 60 * 60 * 1000,
      retry: 1,
    })),
  });
  const loaded = results.filter((r) => r.data).length;
  const [trees, onMap] = useMemo(
    () => {
      const all = results.flatMap((r) => r.data?.trees ?? []);
      return [
        treesAlong(line, all),
        treesAlong(line, all, { anySpecies: true }),
      ];
    },
    // Recomputed as tiles arrive, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [line, loaded],
  );
  const corners = useMemo(() => cornersAlong(line), [line]);
  const rules = discovery ? DISCOVERY_RULES : ORDINARY_RULES;

  // Worked out while rendering, for each new place along the line, as
  // the navigation screen tracks its fixes.
  const [tracked, setTracked] = useState<{
    along: number | null;
    trees: RouteTree[];
    prompt: Prompt | null;
    lastPromptAt: number | null;
    /** Prompted for, turned down, or reported from this phone. */
    skip: ReadonlySet<string>;
  }>(() => ({
    along: null,
    trees,
    prompt: null,
    lastPromptAt: null,
    skip: readReported(),
  }));
  if (along !== tracked.along || trees !== tracked.trees) {
    let { prompt, lastPromptAt, skip } = tracked;
    if (along === null) {
      prompt = null;
    } else if (prompt) {
      prompt = promptStands(prompt, along, corners, rules)
        ? { ...prompt, distance: Math.max(0, prompt.tree.along - along) }
        : null;
    } else {
      const next = nextPrompt({
        trees,
        corners,
        along,
        now,
        lastPromptAt,
        skip,
        rules,
      });
      if (next) {
        prompt = next;
        lastPromptAt = now;
        skip = new Set([...skip, next.tree.tree.id]);
      }
    }
    setTracked({ along, trees, prompt, lastPromptAt, skip });
  }
  const { prompt } = tracked;

  // The sound and two light taps for each new prompt, when it is not spoken.
  const promptId = prompt?.tree.tree.id ?? null;
  useEffect(() => {
    if (promptId && !quiet) alertTree();
    // Only for a new prompt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promptId]);

  /** "Not now": hides the prompt; the tree is not asked about again. */
  const dismiss = useCallback(
    () => setTracked((state) => ({ ...state, prompt: null })),
    [],
  );

  return { prompt, dismiss, onMap };
}

/** A tree to check: its sound, and two light taps. */
export function alertTree() {
  playTreeSound();
  void tapTwice();
}

async function tapTwice() {
  await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  await new Promise((resolve) => setTimeout(resolve, 140));
  await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}
