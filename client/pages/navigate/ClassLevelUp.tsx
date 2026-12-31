import type { ClassLevelUp as Last } from "@shared/schemas/classLevelUp";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { grownGarden, useClassLevelUp } from "../../features/demo/classLevelUp";
import { api } from "../../lib/api";
import { isComputer, readDeviceSignals } from "../../lib/device";
import styles from "./ClassLevelUp.module.css";

const LevelUp = lazy(() =>
  import("./LevelUpPage").then((page) => ({ default: page.LevelUp })),
);

const ask = (signal: AbortSignal) =>
  api<Last>("/api/demo/level-up", { signal });

/**
 * The level-up a reviewer sends the whole class in demo mode, over whatever
 * screen is open; closed, that screen is as it was, a walk included. Not on
 * a computer, which has the settings to send it from and no garden.
 */
export function ClassLevelUp() {
  const [computer] = useState(() => isComputer(readDeviceSignals()));
  return computer ? null : <OnPhone />;
}

function OnPhone() {
  const { open, close } = useClassLevelUp(ask);
  return open ? (
    <Suspense>
      <Over onClose={close} />
    </Suspense>
  ) : null;
}

function Over({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const shown = dialog.current;
    shown?.showModal();
    // Not its first button, which would open with a ring around it.
    shown?.focus();
    return () => shown?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className={styles.over}
      tabIndex={-1}
      aria-labelledby="level-title"
      // Escape, or Android's back.
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <LevelUp {...grownGarden()} onClose={onClose} />
    </dialog>
  );
}
