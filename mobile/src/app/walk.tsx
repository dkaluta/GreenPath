import { WALK_LIMITS, type WalkUnit } from "@shared/schemas/route";
import {
  Button,
  Form,
  Host,
  Picker,
  Section,
  Stepper,
  Text,
} from "@expo/ui/swift-ui";
import {
  buttonStyle,
  controlSize,
  frame,
  pickerStyle,
  tag,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { useColorScheme } from "react-native";
import { t } from "@/lib/i18n";
import { walkParam } from "@/lib/params";
import { words } from "@/lib/words";
import { brand } from "@/theme/colors";

const UNITS: WalkUnit[] = ["minutes", "meters", "steps"];

/**
 * Walk setup (wireframe 100:74), a sheet over the map: how long to walk,
 * in time, distance or steps, then the routes. A native form: a segmented
 * picker and a stepper with the web's limits (WALK_LIMITS in shared/).
 */
export default function WalkSetup() {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const [unit, setUnit] = useState<WalkUnit>("minutes");
  const [value, setValue] = useState<number>(WALK_LIMITS.minutes.initial);
  const limits = WALK_LIMITS[unit];
  const shown = words.formatWalkValue(unit, value);

  return (
    <Host style={{ flex: 1 }}>
      <Form modifiers={[tint(brand[scheme].tint)]}>
        <Section title={t.walk.question}>
          <Picker
            label={t.walk.unitGroup}
            selection={unit}
            onSelectionChange={(next: WalkUnit) => {
              void Haptics.selectionAsync();
              setUnit(next);
              setValue(WALK_LIMITS[next].initial);
            }}
            modifiers={[pickerStyle("segmented")]}
          >
            {UNITS.map((u) => (
              <Text key={u} modifiers={[tag(u)]}>
                {t.walk.units[u]}
              </Text>
            ))}
          </Picker>
          <Stepper
            label={`${shown.number} ${shown.unit}`}
            value={value}
            step={limits.step}
            min={limits.min}
            max={limits.max}
            onValueChange={(next) => {
              void Haptics.selectionAsync();
              setValue(next);
            }}
          />
        </Section>
        <Section title={t.walk.startFrom}>
          <Text>{t.walk.yourLocation}</Text>
        </Section>
        <Section>
          <Button
            label={t.walk.findRoute}
            systemImage="figure.walk"
            modifiers={[
              buttonStyle("borderedProminent"),
              controlSize("large"),
              frame({ maxWidth: Infinity }),
            ]}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              router.replace({
                pathname: "/route",
                params: { walk: walkParam({ unit, value }) },
              });
            }}
          />
        </Section>
      </Form>
    </Host>
  );
}
