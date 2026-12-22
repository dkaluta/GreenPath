import { WALK_LIMITS, type WalkUnit } from "@shared/schemas/route";
import {
  Button,
  Host,
  HStack,
  Image,
  Picker,
  ProgressView,
  Spacer,
  Text,
  Toggle,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  background,
  buttonBorderShape,
  buttonStyle,
  controlSize,
  disabled,
  fixedSize,
  foregroundStyle,
  frame,
  padding,
  pickerStyle,
  shapes,
  tag,
  tint,
  environment,
} from "@expo/ui/swift-ui/modifiers";
import { font } from "@/theme/type";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { t } from "@/lib/i18n";
import { walkParam } from "@/lib/params";
import { useAreaChallenges } from "@/routes/useAreaChallenges";
import { words } from "@/lib/words";
import { GLASS_SCHEME, glassPalette } from "@/theme/colors";

/** Time or distance, as Figma 4178 offers them. */
const UNITS: WalkUnit[] = ["minutes", "meters"];

/**
 * Walk setup, Figma 4178 (full flow) as a system sheet: "אורך ההליכה" with a
 * segmented picker for time or distance and a round close button, the
 * length large in the middle with − and +, the accessible-route switch
 * (step-free: hills=gentle), where it starts, and the yellow glass button
 * to find a route. The limits are the web's (WALK_LIMITS in shared/).
 */
export default function WalkSetup() {
  // Dark, as every pane over the map (glassPalette).
  const brand = glassPalette;
  const green = brand.tint;
  const [unit, setUnit] = useState<WalkUnit>("minutes");
  const [value, setValue] = useState<number>(WALK_LIMITS.minutes.initial);
  const [stepFree, setStepFree] = useState(false);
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
        {/* Figma 4178: "אורך ההליכה" with time or distance beside it, as a
            segmented picker; the close button at the end. */}
        <HStack spacing={12}>
          <Text
            modifiers={[
              font({ textStyle: "title2", weight: "bold" }),
              foregroundStyle(green),
            ]}
          >
            {t.walk.length}
          </Text>
          <Spacer />
          <Picker
            selection={unit}
            onSelectionChange={(u: WalkUnit) => {
              void Haptics.selectionAsync();
              setUnit(u);
              setValue(WALK_LIMITS[u].initial);
            }}
            modifiers={[pickerStyle("segmented"), fixedSize()]}
          >
            {UNITS.map((u) => (
              <Text key={u} modifiers={[tag(u)]}>
                {t.walk.units[u]}
              </Text>
            ))}
          </Picker>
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

        {/* Figma 4178's "מסלול נגיש": no stairs or steep climbs. */}
        <Toggle
          isOn={stepFree}
          onIsOnChange={(on) => {
            void Haptics.selectionAsync();
            setStepFree(on);
          }}
          modifiers={[tint(brand.sun)]}
        >
          <Text modifiers={[font({ textStyle: "headline" })]}>
            {t.walk.stepFree.title}
          </Text>
          <Text>{t.walk.stepFree.body}</Text>
        </Toggle>

        {/* Where it starts: always the person's own location here. */}
        <HStack spacing={8}>
          <Image systemName="location.fill" size={15} color={green} />
          <VStack alignment="leading" spacing={2}>
            <Text
              modifiers={[
                font({ textStyle: "footnote" }),
                foregroundStyle({ type: "hierarchical", style: "secondary" }),
              ]}
            >
              {t.walk.startPoint}
            </Text>
            <Text
              modifiers={[
                font({ textStyle: "subheadline", weight: "semibold" }),
              ]}
            >
              {t.walk.currentLocation}
            </Text>
          </VStack>
          <Spacer />
        </HStack>

        <Button
          label={t.walk.findRoute}
          systemImage="figure.walk"
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            router.replace({
              pathname: "/route",
              params: {
                walk: walkParam({ unit, value }),
                ...(stepFree ? { hills: "gentle" } : {}),
              },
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
