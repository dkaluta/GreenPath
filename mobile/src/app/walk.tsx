import { WALK_LIMITS, type WalkUnit } from "@shared/schemas/route";
import {
  Button,
  Host,
  HStack,
  Image,
  ProgressView,
  Spacer,
  Text,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  background,
  buttonBorderShape,
  buttonStyle,
  controlSize,
  disabled,
  foregroundStyle,
  frame,
  padding,
  shapes,
  tint,
  environment,
} from "@expo/ui/swift-ui/modifiers";
import { font } from "@/theme/type";
import type { SFSymbol } from "expo-symbols";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { LANG, t } from "@/lib/i18n";
import { walkParam } from "@/lib/params";
import { useAreaChallenges } from "@/routes/useAreaChallenges";
import { words } from "@/lib/words";
import { GLASS_SCHEME, glassPalette } from "@/theme/colors";

const UNITS: { unit: WalkUnit; icon: SFSymbol }[] = [
  { unit: "minutes", icon: "clock" },
  { unit: "meters", icon: "ruler" },
  { unit: "steps", icon: "shoeprints.fill" },
];

/**
 * Walk setup (wireframe 100:74), a sheet over the map laid out like an
 * Apple Maps place card: the title and a round close button, a row of big
 * buttons for time, distance or steps (the chosen one filled), the length
 * large in the middle with − and +, and one button to find the routes.
 * The limits are the web's (WALK_LIMITS in shared/).
 */
export default function WalkSetup() {
  // Dark, as every pane over the map (glassPalette).
  const brand = glassPalette;
  const green = brand.tint;
  const [unit, setUnit] = useState<WalkUnit>("minutes");
  const [value, setValue] = useState<number>(WALK_LIMITS.minutes.initial);
  const limits = WALK_LIMITS[unit];
  const shown = words.formatWalkValue(unit, value);
  // An area already mapped: a reason to walk it again.
  const area = useAreaChallenges();

  const step = (direction: 1 | -1) => {
    const next = value + direction * limits.step;
    if (next < limits.min || next > limits.max) return;
    void Haptics.selectionAsync();
    setValue(next);
  };

  return (
    <Host style={{ flex: 1, backgroundColor: brand.routerSheet }}>
      <VStack
        spacing={20}
        modifiers={[
          padding({ horizontal: 20, top: 24, bottom: 16 }),
          environment({ key: "colorScheme", value: GLASS_SCHEME }),
          foregroundStyle(brand.text),
          tint(green),
          // Text without a font of its own: TheBasics, not SF.
          font({ textStyle: "body" }),
        ]}
      >
        {/* The title, centred, with the close button at the end. */}
        <HStack>
          <Spacer minLength={44} />
          <VStack spacing={2}>
            {/* Yellow, as the Figma's headings on brown panes. */}
            <Text
              modifiers={[
                font({ textStyle: "title2", weight: "bold" }),
                foregroundStyle(green),
              ]}
            >
              {t.screens.walk.title}
            </Text>
            <Text
              modifiers={[
                font({ textStyle: "subheadline" }),
                foregroundStyle({ type: "hierarchical", style: "secondary" }),
              ]}
            >
              {t.walk.question}
            </Text>
          </VStack>
          <Spacer />
          <Button
            onPress={() => router.back()}
            modifiers={[
              buttonStyle("glass"),
              buttonBorderShape("circle"),
              controlSize("large"),
              accessibilityLabel(t.map.sheetClose),
            ]}
          >
            <Image systemName="xmark" size={15} />
          </Button>
        </HStack>

        {/* Time, distance or steps, as Apple Maps' row of action buttons. */}
        <HStack spacing={10}>
          {UNITS.map(({ unit: u, icon }) => (
            <Button
              key={u}
              onPress={() => {
                void Haptics.selectionAsync();
                setUnit(u);
                setValue(WALK_LIMITS[u].initial);
              }}
              modifiers={[
                // The chosen one in the sun, as the chosen route row is.
                buttonStyle(u === unit ? "borderedProminent" : "bordered"),
                ...(u === unit
                  ? [tint(brand.sun), foregroundStyle(brand.onSun)]
                  : [foregroundStyle(green)]),
                buttonBorderShape("roundedRectangle", 16),
                controlSize("large"),
                frame({ maxWidth: Infinity }),
              ]}
            >
              <VStack
                spacing={4}
                modifiers={[frame({ maxWidth: Infinity, minHeight: 52 })]}
              >
                {/* Symbols differ in height; a fixed slot keeps the buttons even. */}
                <Image
                  systemName={icon}
                  size={20}
                  modifiers={[frame({ width: 28, height: 24 })]}
                />
                <Text
                  modifiers={[
                    font({ textStyle: "subheadline", weight: "semibold" }),
                  ]}
                >
                  {t.walk.units[u]}
                </Text>
              </VStack>
            </Button>
          ))}
        </HStack>

        {/* The length, large, with − and +. */}
        <HStack
          modifiers={[
            padding({ all: 16 }),
            background(
              { type: "hierarchical", style: "quinary" },
              shapes.roundedRectangle({
                cornerRadius: 20,
                roundedCornerStyle: "continuous",
              }),
            ),
          ]}
        >
          <Button
            onPress={() => step(-1)}
            modifiers={[
              buttonStyle("bordered"),
              buttonBorderShape("circle"),
              controlSize("large"),
              disabled(value - limits.step < limits.min),
              accessibilityLabel(t.walk.decrease),
            ]}
          >
            <Image systemName="minus" size={18} />
          </Button>
          <Spacer />
          <HStack spacing={6} alignment="firstTextBaseline">
            <Text
              modifiers={[
                font({ size: 44, weight: "bold", design: "rounded" }),
              ]}
            >
              {shown.number}
            </Text>
            <Text
              modifiers={[
                font({ textStyle: "title3", weight: "semibold" }),
                foregroundStyle({ type: "hierarchical", style: "secondary" }),
              ]}
            >
              {shown.unit}
            </Text>
          </HStack>
          <Spacer />
          <Button
            onPress={() => step(1)}
            modifiers={[
              buttonStyle("bordered"),
              buttonBorderShape("circle"),
              controlSize("large"),
              disabled(value + limits.step > limits.max),
              accessibilityLabel(t.walk.increase),
            ]}
          >
            <Image systemName="plus" size={18} />
          </Button>
        </HStack>

        {/* Where it starts: always the person's own location here. */}
        <HStack spacing={8}>
          <Image systemName="location.fill" size={15} color={green} />
          {/* "מתחילים מ" joins the next word in Hebrew; the others need a space. */}
          <HStack spacing={LANG === "he" ? 0 : 4}>
            <Text
              modifiers={[
                font({ textStyle: "subheadline" }),
                foregroundStyle({ type: "hierarchical", style: "secondary" }),
              ]}
            >
              {t.walk.startFrom}
            </Text>
            <Text
              modifiers={[
                font({ textStyle: "subheadline", weight: "semibold" }),
              ]}
            >
              {t.walk.yourLocation}
            </Text>
          </HStack>
          <Spacer />
        </HStack>

        <Button
          label={t.walk.findRoute}
          systemImage="figure.walk"
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            router.replace({
              pathname: "/route",
              params: { walk: walkParam({ unit, value }) },
            });
          }}
          modifiers={[
            // The sun's glass, as the routes sheet's "יוצאים".
            buttonStyle("glassProminent"),
            tint(brand.sun),
            foregroundStyle(brand.onSun),
            controlSize("extraLarge"),
            frame({ maxWidth: Infinity }),
          ]}
        />

        {area ? (
          <VStack alignment="leading" spacing={12}>
            <VStack alignment="leading" spacing={2}>
              <Text
                modifiers={[
                  font({ textStyle: "headline", weight: "bold" }),
                  foregroundStyle(green),
                ]}
              >
                {area.title}
              </Text>
              <Text
                modifiers={[
                  font({ textStyle: "footnote" }),
                  foregroundStyle({ type: "hierarchical", style: "secondary" }),
                ]}
              >
                {area.body}
              </Text>
            </VStack>
            {area.items.map((item) => (
              <VStack key={item.key} alignment="leading" spacing={4}>
                <HStack>
                  <Text
                    modifiers={[
                      font({ textStyle: "subheadline", weight: "semibold" }),
                    ]}
                  >
                    {item.title}
                  </Text>
                  <Spacer />
                  <Text
                    modifiers={[
                      font({ textStyle: "footnote", weight: "semibold" }),
                      foregroundStyle({
                        type: "hierarchical",
                        style: "secondary",
                      }),
                    ]}
                  >
                    {item.progress}
                  </Text>
                </HStack>
                <Text
                  modifiers={[
                    font({ textStyle: "footnote" }),
                    foregroundStyle({
                      type: "hierarchical",
                      style: "secondary",
                    }),
                  ]}
                >
                  {item.body}
                </Text>
                <ProgressView
                  value={item.done / item.goal}
                  modifiers={[tint(brand.sun)]}
                />
              </VStack>
            ))}
          </VStack>
        ) : null}
        <Spacer />
      </VStack>
    </Host>
  );
}
