import {
  useId,
  useRef,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from "react";
import { cx } from "../../lib/cx";
import { t } from "../../lib/i18n";
import styles from "./BottomSheet.module.css";

export type BottomSheetProps = {
  /** Shown at the top of the sheet, and read out as its name. */
  title: ReactNode;
  /** Half open (false) or nearly full height (true). */
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  /** Shows a close button, and dragging down from half open calls it. */
  onClose?: () => void;
  children: ReactNode;
  className?: string;
  /** The heading level of the title: h1 when the sheet is the screen. */
  heading?: "h1" | "h2";
  /** "brown": the Figma's brown pane, its title in yellow. */
  tone?: "light" | "brown";
  /** A short card: no handle, its title for screen readers only. */
  plain?: boolean;
  /** Floats over the sheet's top edge: the map's round buttons. */
  above?: ReactNode;
  ref?: Ref<HTMLElement>;
};

/**
 * A box floating over the bottom of the map, for the phone layout, with the
 * map showing all around it as the Figma's cards have it. Not modal: the map
 * still works.
 *
 *     const [expanded, setExpanded] = useState(false);
 *     {open ? (
 *       <BottomSheet
 *         title={t.screens.route.title}
 *         expanded={expanded}
 *         onExpandedChange={setExpanded}
 *         onClose={() => setOpen(false)}
 *       >
 *         ...
 *       </BottomSheet>
 *     ) : null}
 *
 * Put it inside the element that holds the map: it sits at the bottom of
 * its nearest positioned ancestor. Drag the handle, or press it, to move
 * between half and full height.
 */
export function BottomSheet({
  title,
  expanded,
  onExpandedChange,
  onClose,
  children,
  className,
  heading: Heading = "h2",
  tone = "light",
  plain = false,
  above,
  ref,
}: BottomSheetProps) {
  const titleId = useId();
  const dragStart = useRef<number | null>(null);
  const dragged = useRef(false);

  const onPointerDown = (event: PointerEvent) => {
    dragStart.current = event.clientY;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerUp = (event: PointerEvent) => {
    if (dragStart.current === null) return;
    const moved = event.clientY - dragStart.current;
    dragStart.current = null;
    // A drag ends in a click too; let the click know it was a drag.
    dragged.current = Math.abs(moved) > DRAG_THRESHOLD;
    if (moved < -DRAG_THRESHOLD) onExpandedChange(true);
    else if (moved > DRAG_THRESHOLD) {
      if (expanded) onExpandedChange(false);
      else onClose?.();
    }
  };

  return (
    <section
      ref={ref}
      className={cx(styles.sheet, className)}
      data-expanded={expanded || undefined}
      data-tone={tone === "brown" ? "brown" : undefined}
      aria-labelledby={titleId}
    >
      {above ? <div className={styles.above}>{above}</div> : null}
      {plain ? null : (
        <button
          type="button"
          className={styles.handle}
          aria-expanded={expanded}
          aria-label={expanded ? t.map.sheetCollapse : t.map.sheetExpand}
          onClick={() => {
            if (dragged.current) dragged.current = false;
            else onExpandedChange(!expanded);
          }}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
        >
          <span className={styles.grip} aria-hidden="true" />
        </button>
      )}
      <header className={plain ? styles.visuallyHidden : styles.header}>
        <Heading id={titleId} className={styles.title}>
          {title}
        </Heading>
        {onClose ? (
          <button
            type="button"
            className={styles.close}
            aria-label={t.map.sheetClose}
            title={t.map.sheetClose}
            onClick={onClose}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path
                d="M6 6l12 12M18 6L6 18"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        ) : null}
      </header>
      <div className={cx(styles.body, plain && styles.plainBody)}>
        {children}
      </div>
    </section>
  );
}

/** Pixels the handle has to move before a drag counts. */
const DRAG_THRESHOLD = 30;
