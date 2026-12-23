import type { Rank } from "@client/features/collection/progress";
import { Gauge, Image, RNHostView, Text, ZStack } from "@expo/ui/swift-ui";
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
  strokeBorder,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import { font } from "@/theme/type";
import { Image as RNImage, View } from "react-native";
import { ART } from "@/art/images";
import type { ReactNode } from "react";
import { LANG } from "@/lib/i18n";
import { glassPalette } from "@/theme/colors";

/*
 * The person's button, as the web's Avatar
 * (client/features/collection/Avatar.tsx) and the Figma's "me" (1058:955):
 * the light rock with the brown tree on it, in a ring that fills towards
 * the next rank, with how far along on a badge. The same on every screen
 * that opens the menu, as on the web.
 * Signed out, a plain person. SwiftUI: a circular capacity gauge.
 *
 * As Apple Maps' avatar beside its search field, it sits in a bubble of the
 * field's own tinted glass, exactly the field's height (`size`), with the
 * ring and badge a notch smaller inside it. The gauge draws at its own size
 * whatever frame it is given (58 pt), so it is scaled down rather than
 * framed.
 */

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
        // The search field's edge, so the bubble stays apart from the sheet
        // on a screen without HDR.
        strokeBorder({
          content: brand.edge,
          style: { lineWidth: 1 },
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
                <RNHostView matchContents>
                  <Rock />
                </RNHostView>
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

/**
 * The Figma's rock and tree (scripts/app-art.ts, from 1058:958 and
 * 1058:959): the off-white stone, the brown tree over it, tilted a little
 * as the Figma draws it. Sized for the gauge's natural 58 pt.
 */
function Rock() {
  return (
    <View style={{ width: 40, height: 40 }}>
      <RNImage
        source={ART["profile-rock"]}
        tintColor={glassPalette.text}
        style={{ position: "absolute", width: 40, height: 40 }}
        resizeMode="contain"
      />
      <RNImage
        source={ART["profile-tree"]}
        tintColor={glassPalette.ink}
        style={{
          position: "absolute",
          left: 5,
          top: 2,
          width: 30,
          height: 35,
          transform: [{ rotate: "-1.25deg" }],
        }}
        resizeMode="contain"
      />
    </View>
  );
}
