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
  buttonBorderShape,
  buttonStyle,
  controlSize,
  disabled,
  fixedSize,
  foregroundStyle,
  frame,
  padding,
  pickerStyle,
  strokeBorder,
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
import { SKY_SCHEME, skyPalette } from "@/theme/colors";

/** Time or distance, as Figma 4178 offers them. */
const UNITS: WalkUnit[] = ["minutes", "meters"];

/**
 * Walk setup, Figma 4178 (full flow; שפה גרפית 1482:4618) as a system
 * sheet in the Figma's sky blue, as the web draws it: "אורך ההליכה" in
 * brown with a segmented picker for time or distance and a round close
 * button, the length large in the middle between brown − and +, the
 * accessible-route switch (step-free: hills=gentle) and where it starts
 * as outlined rows, and the brown glass button with yellow words to find
 * a route. The limits are the web's (WALK_LIMITS in shared/).
 */
export default function WalkSetup() {
  // The Figma's sky pane, not the brown glass of the panes over the map.
  const sky = skyPalette;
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
    <Host style={{ flex: 1, backgroundColor: sky.pane }}>
      <VStack
        spacing={20}
        modifiers={[
          padding({ horizontal: 20, top: 24, bottom: 16 }),
          environment({ key: "colorScheme", value: SKY_SCHEME }),
          foregroundStyle(sky.ink),
          tint(sky.ink),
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
              foregroundStyle(sky.ink),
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
        <HStack>
          <Button
            onPress={() => step(-1)}
            modifiers={[
              // The Figma's brown keys, the sign in the yellow.
              buttonStyle("borderedProminent"),
              buttonBorderShape("roundedRectangle", 12),
              tint(sky.ink),
              foregroundStyle(sky.onInk),
              controlSize("large"),
              disabled(value - limits.step < limits.min),
              accessibilityLabel(t.walk.decrease),
            ]}
          >
            <Image systemName="minus" size={18} color={sky.onInk} />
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
                foregroundStyle(sky.muted),
              ]}
            >
              {shown.unit}
            </Text>
          </HStack>
          <Spacer />
          <Button
            onPress={() => step(1)}
            modifiers={[
              // The Figma's brown keys, the sign in the yellow.
              buttonStyle("borderedProminent"),
              buttonBorderShape("roundedRectangle", 12),
              tint(sky.ink),
              foregroundStyle(sky.onInk),
              controlSize("large"),
              disabled(value + limits.step > limits.max),
              accessibilityLabel(t.walk.increase),
            ]}
          >
            <Image systemName="plus" size={18} color={sky.onInk} />
          </Button>
        </HStack>

        {/* Figma 4178's "מסלול נגיש": no stairs or steep climbs. */}
        <Toggle
          isOn={stepFree}
          onIsOnChange={(on) => {
            void Haptics.selectionAsync();
            setStepFree(on);
          }}
          modifiers={[
            tint(sky.leaf),
            padding({ horizontal: 16, vertical: 12 }),
            outlined(16),
          ]}
        >
          <Text modifiers={[font({ textStyle: "headline" })]}>
            {t.walk.stepFree.title}
          </Text>
          <Text>{t.walk.stepFree.body}</Text>
        </Toggle>

        {/* Where it starts: always the person's own location here. */}
        <HStack
          spacing={8}
          modifiers={[padding({ horizontal: 16, vertical: 12 }), outlined(14)]}
        >
          <Image systemName="location.fill" size={15} color={sky.ink} />
          <VStack alignment="leading" spacing={2}>
            <Text
              modifiers={[
                font({ textStyle: "footnote" }),
                foregroundStyle(sky.muted),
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
            // The Figma's brown button with yellow words, as glass.
            buttonStyle("glassProminent"),
            tint(sky.ink),
            foregroundStyle(sky.onInk),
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
        <Spacer />
      </VStack>
    </Host>
  );
}

/** The Figma's outlined rows: a brown line 1.5 wide, inset. */
function outlined(cornerRadius: number) {
  return strokeBorder({
    content: skyPalette.line,
    style: { lineWidth: 1.5 },
    shape: "roundedRectangle",
    cornerRadius,
  });
}
