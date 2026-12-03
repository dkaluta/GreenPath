import type { Rank, RankKey } from "@client/features/collection/progress";
import { Gauge, Image, Text, ZStack } from "@expo/ui/swift-ui";
import {
  background,
  fixedSize,
  font,
  foregroundStyle,
  frame,
  gaugeStyle,
  padding,
  scaleEffect,
  shapes,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import type { SFSymbol } from "expo-symbols";
import type { ReactNode } from "react";
import { usePalette } from "@/theme/colors";

/*
 * The person's button, as the web's Avatar
 * (client/features/collection/Avatar.tsx): their rank's icon in a ring
 * that fills towards the next rank, with the rank's number on a badge.
 * Signed out, a plain person. SwiftUI: a circular capacity gauge.
 *
 * As Apple Maps' avatar beside its search field, the circle is exactly the
 * field's height (`size`), ring and badge included. The gauge draws at its
 * own size whatever frame it is given (58 pt), so it is scaled down to the
 * circle rather than framed.
 */

const ICONS: Record<RankKey, SFSymbol> = {
  sprout: "leaf",
  sapling: "camera.macro",
  young: "tree",
  veteran: "tree.fill",
};

/*
 * The circles SwiftUI draws, in points, measured in the Simulator: the
 * circular gauge's ring, and the person symbol's circle at size 34 (inside
 * a 40 pt box).
 */
const GAUGE = 58;
const PERSON = 33.6;

export function ProfileAvatar({
  rank,
  size,
}: {
  rank: Rank | null;
  /** The circle's diameter, in points: the search field's height. */
  size: number;
}) {
  const brand = usePalette();
  if (!rank) {
    return (
      <Fit size={size} natural={PERSON}>
        <Image systemName="person.crop.circle" size={34} color={brand.tint} />
      </Fit>
    );
  }
  return (
    <ZStack
      alignment="bottomTrailing"
      modifiers={[frame({ width: size, height: size })]}
    >
      <Fit size={size} natural={GAUGE}>
        <Gauge
          value={rank.progress}
          currentValueLabel={
            <Image systemName={ICONS[rank.key]} color={brand.tint} />
          }
          modifiers={[gaugeStyle("circularCapacity"), tint(brand.tint)]}
        />
      </Fit>
      {/* Inside the circle's square, over the ring's lower corner. */}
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

/**
 * Scales `children`, which draw at `natural` points whatever frame they are
 * given, down to a `size` square. The sizes are fixed rather than measured:
 * a measurement on screen already includes the scale, and would chase it.
 */
function Fit({
  size,
  natural,
  children,
}: {
  size: number;
  natural: number;
  children: ReactNode;
}) {
  return (
    <ZStack
      modifiers={[
        frame({ width: size, height: size }),
        scaleEffect(size / natural),
      ]}
    >
      <ZStack modifiers={[fixedSize()]}>{children}</ZStack>
    </ZStack>
  );
}
