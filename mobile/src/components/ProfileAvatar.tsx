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
import { brand } from "@/theme/colors";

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

const GREEN = brand.light.leaf;

export function ProfileAvatar({ rank }: { rank: Rank | null }) {
  if (!rank) {
    return <Image systemName="person.crop.circle" size={34} color={GREEN} />;
  }
  return (
    <ZStack
      alignment="bottomTrailing"
      modifiers={[frame({ width: 38, height: 38 })]}
    >
      <Gauge
        value={rank.progress}
        currentValueLabel={<Image systemName={ICONS[rank.key]} color={GREEN} />}
        modifiers={[
          gaugeStyle("circularCapacity"),
          tint(GREEN),
          frame({ width: 38, height: 38 }),
        ]}
      />
      <Text
        modifiers={[
          font({ size: 10, weight: "bold" }),
          foregroundStyle("white"),
          padding({ horizontal: 4, vertical: 1 }),
          background(GREEN, shapes.capsule()),
        ]}
      >
        {String(rank.level)}
      </Text>
    </ZStack>
  );
}
