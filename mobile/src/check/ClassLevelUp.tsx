import {
  grownGarden,
  useClassLevelUp,
} from "@client/features/demo/classLevelUp";
import { router, usePathname } from "expo-router";
import type { ReactNode } from "react";
import { Modal, Platform, StyleSheet } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { FullWindowOverlay } from "react-native-screens";
import { useLaunched } from "@/components/LaunchIntro";
import { getClassLevelUp } from "@/lib/api";
import { LevelUp } from "./LevelUp";

/**
 * The level-up a reviewer sends the whole class in demo mode
 * (@client/features/demo/classLevelUp), over whatever screen is open;
 * closed, that screen is as it was, a walk included.
 */
export function ClassLevelUp() {
  const { open, close } = useClassLevelUp(getClassLevelUp);
  const launched = useLaunched();
  const pathname = usePathname();
  if (!open || !launched) return null;

  const garden = () => {
    close();
    // Home has its sheet up, and takes it down first: iOS opens no screen
    // under one.
    if (pathname === "/") router.setParams({ open: "garden" });
    else if (pathname !== "/collection") router.push("/collection");
  };
  return (
    <Over onClose={close}>
      <LevelUp grown={grownGarden()} onGarden={garden} onBack={close} />
    </Over>
  );
}

/** Above everything, home's sheet too. */
function Over({
  onClose,
  children,
}: {
  onClose: () => void;
  children: ReactNode;
}) {
  if (Platform.OS !== "ios")
    return (
      <Modal
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={onClose}
      >
        {children}
      </Modal>
    );
  // Not a Modal: one cannot be presented while a sheet is.
  return (
    <FullWindowOverlay>
      <Animated.View
        entering={FadeInDown.duration(350)}
        style={StyleSheet.absoluteFill}
        accessibilityViewIsModal
      >
        {children}
      </Animated.View>
    </FullWindowOverlay>
  );
}
