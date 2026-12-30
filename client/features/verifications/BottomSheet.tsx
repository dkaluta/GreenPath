import { useEffect, useId, useRef, type ReactNode } from "react";
import { BehindMap } from "../routes/CheckMap";
import styles from "./BottomSheet.module.css";

/**
 * A brown card that rises from the bottom over the map (Figma 1762:28579).
 * Escape and a tap on the dimmed map call `onClose`. `icon` stands at the
 * start of the title.
 */
export function BottomSheet({
  title,
  onClose,
  icon,
  children,
}: {
  title: string;
  onClose: () => void;
  icon?: ReactNode;
  children: ReactNode;
}) {
  const titleId = useId();
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => {
    sheet.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className={styles.backdrop}>
      {/* The map stays behind the sheet, with the walk on it. */}
      <BehindMap className={styles.map} />
      <button
        type="button"
        className={styles.scrim}
        aria-hidden="true"
        tabIndex={-1}
        onClick={onClose}
      />
      <div
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={styles.panel}
      >
        <header className={styles.header}>
          {icon}
          <h1 id={titleId} className={styles.title}>
            {title}
          </h1>
        </header>
        {children}
      </div>
    </div>
  );
}
