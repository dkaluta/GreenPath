import { useEffect, useRef, type CSSProperties } from "react";
import {
  MORPH_CELL,
  MORPH_IN_BETWEEN,
  MORPH_ORDER,
  morphCell,
} from "./morphFrames";
import styles from "./TreeMorph.module.css";

/**
 * The trees melting into one another while routes load (./morphFrames.ts),
 * in the sun's yellow. Under reduced motion, one tree, still. Decorative:
 * the text beside it says what is happening.
 */
export function TreeMorph() {
  const tree = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = tree.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    const start = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const { row, col } = morphCell(now - start);
      el.style.maskPosition = `${-col * MORPH_CELL.width}px ${-row * MORPH_CELL.height}px`;
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <span
      ref={tree}
      className={styles.tree}
      aria-hidden="true"
      style={
        {
          "--cell-w": `${MORPH_CELL.width}px`,
          "--cell-h": `${MORPH_CELL.height}px`,
          "--sheet-w": `${MORPH_CELL.width * (MORPH_IN_BETWEEN + 1)}px`,
          "--sheet-h": `${MORPH_CELL.height * MORPH_ORDER.length}px`,
        } as CSSProperties
      }
    />
  );
}
