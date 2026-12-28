import { useEffect, useState, type RefObject } from "react";

/**
 * How tall an element is, in pixels, as it grows and shrinks: for a map
 * that keeps clear of the card over it. `initial` until it is measured.
 */
export function useBlockSize(
  ref: RefObject<HTMLElement | null>,
  initial: number,
  /** Look for the element again when this changes (it comes and goes). */
  key?: unknown,
) {
  const [size, setSize] = useState(initial);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize(Math.round(entry.borderBoxSize[0].blockSize)),
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref, key]);
  return size;
}
