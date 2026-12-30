import { WALK_LIMITS, type WalkUnit } from "@shared/schemas/route";
import {
  Button,
  Host,
  HStack,
  Image,
  Picker,
  ProgressView,
  ScrollView,
  Spacer,
  Text,
  Toggle,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityElement,
  accessibilityLabel,
  buttonBorderShape,
  buttonStyle,
  controlSize,
  disabled,
  environment,
  fixedSize,
  font as symbolFont,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  padding,
  pickerStyle,
  strokeBorder,
  tag,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import { font } from "@/theme/type";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  keepWalkChoices,
  readWalkChoices,
} from "@client/features/routes/walkChoices";
import { t } from "@/lib/i18n";
import { walkParam } from "@/lib/params";
import { useAreaChallenges } from "@/routes/useAreaChallenges";
import { words } from "@/lib/words";
import { SKY_SCHEME, skyPalette } from "@/theme/colors";

/** Time or distance, as Figma 4178 offers them. */
const UNITS: WalkUnit[] = ["minutes", "meters"];

/**
 * Walk setup as the web draws it (client/features/routes/WalkSetup.tsx;
 * Figma 4178, full flow, and שפה גרפית 1482:4618), made native: the sheet
 * is the system's, its glass tinted the sky, with brown words.
 * "אורך ההליכה" at the start, then time or distance as the system's
 * segmented picker and the glass close button; the length large between
 * two brown glass keys with the yellow chevrons (‹ less, › more, mirrored
 * in right to left as the web's are); the accessible route (step-free:
 * hills=gentle) with the system switch in a card with a brown line, and
 * where it starts; and the brown glass button with yellow words. The limits
 * are the web's (WALK_LIMITS in shared/).
 */
export default function WalkSetup() {
  const sky = skyPalette;
  // As they left it, each unit with its own length.
  const [kept] = useState(readWalkChoices);
  const [unit, setUnit] = useState(kept.unit);
  const [values, setValues] = useState(kept.values);
  const [stepFree, setStepFree] = useState(kept.stepFree);
  useEffect(
    () => keepWalkChoices({ unit, values, stepFree }),
    [unit, values, stepFree],
  );
  const value = values[unit];
  const limits = WALK_LIMITS[unit];
  const shown = words.formatWalkValue(unit, value);
  // An area already mapped: a reason to walk it again.
  const area = useAreaChallenges();
  const canLess = value - limits.step >= limits.min;
  const canMore = value + limits.step <= limits.max;

  const step = (direction: 1 | -1) => {
    const next = value + direction * limits.step;
    if (next < limits.min || next > limits.max) return;
    void Haptics.selectionAsync();
    setValues({ ...values, [unit]: next });
  };

  return (
    <Host style={{ flex: 1, backgroundColor: sky.glass }}>
      {/* Scrolls when large text sizes make it taller than the sheet. */}
      <ScrollView>
        <VStack
          spacing={0}
          alignment="leading"
          modifiers={[
            padding({ horizontal: 16, top: 28, bottom: 16 }),
            environment({ key: "colorScheme", value: SKY_SCHEME }),
            foregroundStyle(sky.ink),
            tint(sky.ink),
            // Text without a font of its own: TheBasics, not SF.
            font({ textStyle: "body" }),
          ]}
        >
          {/* "אורך ההליכה", then time or distance and the close button. */}
          <HStack spacing={12} modifiers={[padding({ leading: 4 })]}>
            <Text
              modifiers={[
                font({ textStyle: "title2", size: 24, weight: "medium" }),
                lineLimit(1),
                minimumScaleFactor(0.7),
                accessibilityAddTraits(["isHeader"]),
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
              }}
              modifiers={[
                pickerStyle("segmented"),
                // Large: nearer the web's 16 than the system's small default.
                controlSize("large"),
                fixedSize(),
              ]}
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
              {/* SF Symbols take the system font's text style, so they grow
                with Dynamic Type; a fixed `size` would not. */}
              <Image
                systemName="xmark"
                modifiers={[
                  symbolFont({ textStyle: "subheadline", weight: "semibold" }),
                ]}
              />
            </Button>
          </HStack>

          {/* Less, the length, more: brown glass keys, 30 under the title. */}
          <HStack modifiers={[padding({ top: 30 })]}>
            <StepKey
              icon="chevron.backward"
              label={t.walk.decrease}
              enabled={canLess}
              onPress={() => step(-1)}
            />
            <Spacer />
            <HStack
              spacing={4}
              alignment="firstTextBaseline"
              modifiers={[accessibilityElement("combine")]}
            >
              <Text
                modifiers={[
                  font({ textStyle: "largeTitle", size: 50, weight: "medium" }),
                  monospacedDigit(),
                ]}
              >
                {shown.number}
              </Text>
              <Text modifiers={[font({ textStyle: "footnote", size: 14 })]}>
                {shown.unit}
              </Text>
            </HStack>
            <Spacer />
            <StepKey
              icon="chevron.forward"
              label={t.walk.increase}
              enabled={canMore}
              onPress={() => step(1)}
            />
          </HStack>

          {/* Step-free: a card with a 1.5 brown line, the switch at the end,
            brown when on. */}
          <Toggle
            isOn={stepFree}
            onIsOnChange={(on) => {
              void Haptics.selectionAsync();
              setStepFree(on);
            }}
            modifiers={[
              tint(sky.ink),
              padding({ leading: 17, trailing: 13, vertical: 11 }),
              frame({ maxWidth: Infinity, minHeight: 69 }),
              outlined(16),
              padding({ top: 30 }),
            ]}
          >
            <Text
              modifiers={[
                font({ textStyle: "body", size: 18, weight: "medium" }),
              ]}
            >
              {t.walk.stepFree.title}
            </Text>
            <Text
              modifiers={[
                font({ textStyle: "body", size: 18 }),
                // Wraps at large text sizes instead of trailing off.
                fixedSize({ horizontal: false, vertical: true }),
              ]}
            >
              {t.walk.stepFree.body}
            </Text>
          </Toggle>

          {/* Where it starts: always the person's own location here, so it
            is a plain row, not a card that looks as if it opens something
            (the web's opens a search). */}
          <HStack
            spacing={10}
            modifiers={[
              padding({ horizontal: 18, top: 19 }),
              accessibilityElement("combine"),
            ]}
          >
            <Image
              systemName="location.fill"
              color={sky.ink}
              modifiers={[symbolFont({ textStyle: "body" })]}
            />
            <VStack alignment="leading" spacing={2}>
              <Text
                modifiers={[
                  font({ textStyle: "footnote", size: 14 }),
                  foregroundStyle(sky.muted),
                ]}
              >
                {t.walk.startPoint}
              </Text>
              <Text
                modifiers={[
                  font({ textStyle: "body", size: 18 }),
                  lineLimit(1),
                ]}
              >
                {t.walk.currentLocation}
              </Text>
            </VStack>
            <Spacer />
          </HStack>

          {/* "מצאו מסלול": brown glass, the yellow words. */}
          <Button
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
              buttonStyle("glassProminent"),
              tint(sky.ink),
              controlSize("extraLarge"),
              padding({ top: 23 }),
            ]}
          >
            <Text
              modifiers={[
                font({ textStyle: "headline", size: 17, weight: "medium" }),
                foregroundStyle(sky.onInk),
                frame({ maxWidth: Infinity }),
              ]}
            >
              {t.walk.findRoute}
            </Text>
          </Button>

          {area ? (
            <VStack
              alignment="leading"
              spacing={12}
              modifiers={[padding({ top: 24 })]}
            >
              <VStack alignment="leading" spacing={2}>
                <Text
                  modifiers={[
                    font({ textStyle: "headline", weight: "bold" }),
                    foregroundStyle(sky.ink),
                  ]}
                >
                  {area.title}
                </Text>
                <Text
                  modifiers={[
                    font({ textStyle: "footnote" }),
                    foregroundStyle(sky.muted),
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
                        foregroundStyle(sky.muted),
                      ]}
                    >
                      {item.progress}
                    </Text>
                  </HStack>
                  <Text
                    modifiers={[
                      font({ textStyle: "footnote" }),
                      foregroundStyle(sky.muted),
                    ]}
                  >
                    {item.body}
                  </Text>
                  <ProgressView
                    value={item.done / item.goal}
                    modifiers={[tint(sky.leaf)]}
                  />
                </VStack>
              ))}
            </VStack>
          ) : null}
        </VStack>
      </ScrollView>
    </Host>
  );
}

/** A brown glass key with a yellow chevron, the web's 75 x 66 with its padding. */
function StepKey({
  icon,
  label,
  enabled,
  onPress,
}: {
  icon: "chevron.backward" | "chevron.forward";
  label: string;
  enabled: boolean;
  onPress: () => void;
}) {
  return (
    <Button
      onPress={onPress}
      modifiers={[
        buttonStyle("glassProminent"),
        buttonBorderShape("roundedRectangle", 14),
        tint(skyPalette.ink),
        disabled(!enabled),
        accessibilityLabel(label),
      ]}
    >
      <Image
        systemName={icon}
        color={skyPalette.onInk}
        modifiers={[
          symbolFont({ textStyle: "title", weight: "semibold" }),
          frame({ minWidth: 51, minHeight: 48 }),
        ]}
      />
    </Button>
  );
}

/** The web's cards: a brown line 1.5 wide, inset. */
function outlined(cornerRadius: number) {
  return strokeBorder({
    content: skyPalette.line,
    style: { lineWidth: 1.5 },
    shape: "roundedRectangle",
    cornerRadius,
  });
}
