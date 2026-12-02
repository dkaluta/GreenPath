import type { Rank, RankKey } from "@client/features/collection/progress";
import { Gauge, Image, Text, ZStack } from "@expo/ui/swift-ui";
import {
  background,
  font,
  foregroundStyle,
  frame,
  gaugeStyle,
  padding,
  shapes,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import type { SFSymbol } from "expo-symbols";
import { usePalette } from "@/theme/colors";

/*
 * The person's button, as the web's Avatar
 * (client/features/collection/Avatar.tsx): their rank's icon in a ring
 * that fills towards the next rank, with the rank's number on a badge.
 * Signed out, a plain person. SwiftUI: a circular capacity gauge.
 */

const ICONS: Record<RankKey, SFSymbol> = {
  sprout: "leaf",
  sapling: "camera.macro",
  young: "tree",
  veteran: "tree.fill",
};

export function ProfileAvatar({ rank }: { rank: Rank | null }) {
  const brand = usePalette();
  if (!rank) {
    return (
      <Image systemName="person.crop.circle" size={34} color={brand.tint} />
    );
  }
  return (
    <ZStack
      alignment="bottomTrailing"
      modifiers={[frame({ width: 38, height: 38 })]}
    >
      <Gauge
        value={rank.progress}
        currentValueLabel={
          <Image systemName={ICONS[rank.key]} color={brand.tint} />
        }
        modifiers={[
          gaugeStyle("circularCapacity"),
          tint(brand.tint),
          frame({ width: 38, height: 38 }),
        ]}
      />
      <Text
        modifiers={[
          font({ size: 10, weight: "bold" }),
          foregroundStyle(brand.onTint),
          padding({ horizontal: 4, vertical: 1 }),
          background(brand.tint, shapes.capsule()),
        ]}
      >
        {String(rank.level)}
      </Text>
    </ZStack>
  );
}
