import { useEffect, useRef, useState } from "react";
import { useMediaQuery } from "../../lib/useMediaQuery";

/** One turn: 80 frames of 50 ms, as the Figma's GIFs have. */
const FRAME_MS = 50;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/** Each stage's outlines, loaded only when that stage is shown. */
const STAGES: Record<number, () => Promise<{ default: string[] }>> = {
  1: () => import("./growth/stage-1.json"),
  2: () => import("./growth/stage-2.json"),
  3: () => import("./growth/stage-3.json"),
  4: () => import("./growth/stage-4.json"),
  5: () => import("./growth/stage-5.json"),
};

/**
 * The tree of a stage of growth turning on its trunk, in the text colour
 * (in the Figma's full flow, 1762:27980, "עץ תלת ממד"). The Figma plays a GIF;
 * here it is the outline of each of its frames, drawn one after another, so
 * it is sharp at any size and a small fraction of the weight. Under reduced
 * motion it stands still.
 */
export function GrowingTree({
  level,
  className,
}: {
  /** 1 to 5, the rank's level. */
  level: number;
  className?: string;
}) {
  const [frames, setFrames] = useState<string[] | null>(null);
  const path = useRef<SVGPathElement>(null);
  const still = useMediaQuery(REDUCED_MOTION);

  useEffect(() => {
    let gone = false;
    STAGES[level]?.()
      .then((stage) => {
        if (!gone) setFrames(stage.default);
      })
      // Without it the ring and the words still say it all.
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [level]);

  useEffect(() => {
    if (!frames || still) return;
    let request = 0;
    let shown = 0;
    const start = performance.now();
    const draw = (now: number) => {
      const frame =
        Math.floor(Math.max(0, now - start) / FRAME_MS) % frames.length;
      if (frame !== shown) {
        path.current?.setAttribute("d", frames[frame]!);
        shown = frame;
      }
      request = requestAnimationFrame(draw);
    };
    request = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(request);
  }, [frames, still]);

  return (
    <svg className={className} viewBox="0 0 621 621" aria-hidden="true">
      {frames ? (
        <path ref={path} d={frames[0]} fill="currentColor" fillRule="evenodd" />
      ) : null}
    </svg>
  );
}
