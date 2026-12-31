import type { ClassLevelUp } from "@shared/schemas/classLevelUp";
import { useCallback, useEffect, useState } from "react";
import { RANKS, rankFor } from "../collection/progress";
import { theDemoGarden } from "./garden";
import { useDemoMode } from "./mode";

/*
 * Demo mode's "level up, everyone": a reviewer sends it from the settings,
 * and it opens on every phone that has demo mode on, with an account or
 * without (server/routes/demo.ts). The phones ask every few seconds, only
 * in demo mode, and say nothing about themselves by it.
 *
 * No browser code here: the phone app imports it too.
 */

const POLL_MS = 3000;
/**
 * One older than this is over: whoever joins later does not get it. Long
 * enough for a phone that was locked or in another app for a moment.
 */
const FRESH_MS = 60_000;

const SEEN_KEY = "greenpath:class-level-up";

/** Whether to open what the server answered, given the last one opened. */
export function isDue(last: ClassLevelUp, seen: string | null) {
  return last.id !== null && last.id !== seen && last.age_ms <= FRESH_MS;
}

/**
 * What the level-up shows: demo mode's garden, just grown into its next
 * stage. Only shown: the garden stays as it was.
 */
export function grownGarden(): { trees: number; points: number } {
  const { trees_verified, points } = theDemoGarden().collection;
  const { level, next } = rankFor(points);
  return {
    trees: trees_verified + 1,
    points: next ? RANKS[level]!.from : points,
  };
}

function readSeen(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}

function saveSeen(id: string) {
  try {
    localStorage.setItem(SEEN_KEY, id);
  } catch {
    // Not kept: the state below still opens it once.
  }
}

/**
 * Whether a level-up for the whole class is open here, and how to close it.
 * `ask` is GET /api/demo/level-up; pass the same function every time.
 */
export function useClassLevelUp(
  ask: (signal: AbortSignal) => Promise<ClassLevelUp>,
) {
  const demo = useDemoMode();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!demo) return;
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let seen = readSeen();
    const poll = async () => {
      // A page in the background waits until it is looked at.
      if (typeof document === "undefined" || !document.hidden) {
        try {
          const last = await ask(stop.signal);
          if (!stop.signal.aborted && isDue(last, seen)) {
            seen = last.id!;
            saveSeen(seen);
            setOpen(true);
          }
        } catch {
          // No connection for a moment: asked again below.
        }
      }
      if (!stop.signal.aborted) timer = setTimeout(() => void poll(), POLL_MS);
    };
    void poll();
    return () => {
      stop.abort();
      clearTimeout(timer);
    };
  }, [demo, ask]);

  const close = useCallback(() => setOpen(false), []);
  return { open: demo && open, close };
}
