import type { Rank, RankKey } from "@client/features/collection/progress";
import { Gauge, Image, Text, ZStack } from "@expo/ui/swift-ui";
import {
  background,
  fixedSize,
  foregroundStyle,
  frame,
  gaugeStyle,
  glassEffect,
  padding,
  scaleEffect,
  shapes,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import { font } from "@/theme/type";
import type { SFSymbol } from "expo-symbols";
import type { ReactNode } from "react";
import { LANG } from "@/lib/i18n";
import { glassPalette } from "@/theme/colors";

/*
 * The person's button, as the web's Avatar
 * (client/features/collection/Avatar.tsx): their rank's icon in a ring
 * that fills towards the next rank, with how far along on a badge.
 * Signed out, a plain person. SwiftUI: a circular capacity gauge.
 *
 * As Apple Maps' avatar beside its search field, it sits in a bubble of the
 * field's own tinted glass, exactly the field's height (`size`), with the
 * ring and badge a notch smaller inside it. The gauge draws at its own size
 * whatever frame it is given (58 pt), so it is scaled down rather than
 * framed.
 */

const ICONS: Record<RankKey, SFSymbol> = {
  sprout: "leaf",
  sapling: "camera.macro",
  young: "tree",
  veteran: "tree.fill",
};

const percent = new Intl.NumberFormat(LANG, {
  style: "percent",
  maximumFractionDigits: 0,
});

/** The circular gauge's ring as SwiftUI draws it, in points (measured). */
const GAUGE = 58;
/** The ring's share of the bubble, leaving the badge inside its edge. */
const INSET = 0.74;

export function ProfileAvatar({
  rank,
  size,
}: {
  rank: Rank | null;
  /** The circle's diameter, in points: the search field's height. */
  size: number;
}) {
  const brand = glassPalette;
  const inner = Math.round(size * INSET);
  return (
    <ZStack
      modifiers={[
        frame({ width: size, height: size }),
        glassEffect({
          glass: { variant: "regular", interactive: true, tint: brand.glass },
          shape: "circle",
        }),
      ]}
    >
      {rank ? (
        <ZStack
          alignment="bottomTrailing"
          modifiers={[frame({ width: inner, height: inner })]}
        >
          <Fit size={inner} natural={GAUGE}>
            <Gauge
              value={rank.progress}
              currentValueLabel={
                <Image systemName={ICONS[rank.key]} color={brand.tint} />
              }
              modifiers={[gaugeStyle("circularCapacity"), tint(brand.tint)]}
            />
          </Fit>
          {/* Over the ring's lower corner, inside the bubble: how far to
              the next rank, as the Figma's "60%" (1058:839). */}
          <Text
            modifiers={[
              font({ size: 9, weight: "bold" }),
              foregroundStyle(brand.onTint),
              padding({ horizontal: 3.5, vertical: 1 }),
              background(brand.tint, shapes.capsule()),
            ]}
          >
            {percent.format(rank.progress)}
          </Text>
        </ZStack>
      ) : (
        <Image
          systemName="person.fill"
          size={Math.round(size * 0.4)}
          color={brand.tint}
        />
      )}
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
