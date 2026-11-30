import type { Route } from "@shared/schemas/route";
import type { DescribedRoute } from "@client/features/routes/words";
import {
  BottomSheet,
  Button,
  ContentUnavailableView,
  Group,
  Host,
  HStack,
  Image,
  List,
  ProgressView,
  Section,
  Spacer,
  Text,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  buttonStyle,
  controlSize,
  font,
  foregroundStyle,
  frame,
  interactiveDismissDisabled,
  lineLimit,
  padding,
  buttonBorderShape,
  presentationBackgroundInteraction,
  presentationDetents,
  presentationDragIndicator,
  tint,
  type PresentationDetent,
} from "@expo/ui/swift-ui/modifiers";
import { useState, type ReactNode } from "react";
import { StyleSheet } from "react-native";
import { t } from "@/lib/i18n";
import { words } from "@/lib/words";
import { brand } from "@/theme/colors";

/*
 * The route choice, in a system sheet over the map (wireframes 644:28141
 * and on): a short sheet with the routes, which can be pulled up, and the
 * map stays usable above it. SwiftUI through @expo/ui.
 */

/** The sheet's lowest height, in points. The map keeps this much clear. */
export const SHEET_LOW = 300;

const DETENTS: PresentationDetent[] = [
  { height: SHEET_LOW },
  "medium",
  "large",
];

export type SheetState =
  | { kind: "loading"; text: string }
  | { kind: "error"; text: string; onRetry?: () => void }
  | {
      kind: "routes";
      options: DescribedRoute[];
      selected: Route | undefined;
      onChoose: (route: Route) => void;
    };

export function RouteSheet({
  title,
  presented,
  state,
  onClose,
  onDismiss,
  onDetentChange,
  action,
}: {
  title: string;
  presented: boolean;
  state: SheetState;
  /** The close button. Set `presented` false; `onDismiss` follows. */
  onClose: () => void;
  onDismiss?: () => void;
  onDetentChange?: (detent: PresentationDetent) => void;
  /** A button in the sheet's header, before the close button. */
  action?: ReactNode;
}) {
  const [detent, setDetent] = useState<PresentationDetent>(DETENTS[0]);
  return (
    <Host style={styles.anchor} pointerEvents="none">
      <BottomSheet
        isPresented={presented}
        onIsPresentedChange={() => {}}
        onDismiss={onDismiss}
      >
        <Group
          modifiers={[
            presentationDetents(DETENTS, {
              selection: detent,
              onSelectionChange: (next) => {
                setDetent(next);
                onDetentChange?.(next);
              },
            }),
            presentationBackgroundInteraction({
              type: "enabledUpThrough",
              detent: "medium",
            }),
            presentationDragIndicator("visible"),
            interactiveDismissDisabled(),
          ]}
        >
          <VStack spacing={0}>
            <HStack
              modifiers={[padding({ horizontal: 20, top: 16, bottom: 4 })]}
            >
              <Text
                modifiers={[
                  font({ textStyle: "title3", weight: "bold" }),
                  lineLimit(2),
                ]}
              >
                {title}
              </Text>
              <Spacer />
              {action}
              <Button
                onPress={onClose}
                modifiers={[
                  buttonStyle("glass"),
                  buttonBorderShape("circle"),
                  accessibilityLabel(t.map.sheetClose),
                ]}
              >
                <Image systemName="xmark" size={15} />
              </Button>
            </HStack>
            {state.kind === "loading" ? (
              <VStack
                spacing={12}
                modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity })]}
              >
                <ProgressView />
                <Text
                  modifiers={[
                    foregroundStyle({
                      type: "hierarchical",
                      style: "secondary",
                    }),
                  ]}
                >
                  {state.text}
                </Text>
              </VStack>
            ) : state.kind === "error" ? (
              <ContentUnavailableView
                title={state.text}
                systemImage="sun.max"
                actions={
                  state.onRetry ? (
                    <Button label={t.route.retry} onPress={state.onRetry} />
                  ) : undefined
                }
              />
            ) : (
              <List>
                <Section footer={<Text>{t.route.credits}</Text>}>
                  {state.options.map((option) => (
                    <RouteRow
                      key={option.route.id}
                      option={option}
                      chosen={option.route === state.selected}
                      onPress={() => state.onChoose(option.route)}
                    />
                  ))}
                </Section>
              </List>
            )}
          </VStack>
        </Group>
      </BottomSheet>
    </Host>
  );
}

function RouteRow({
  option,
  chosen,
  onPress,
}: {
  option: DescribedRoute;
  chosen: boolean;
  onPress: () => void;
}) {
  const { route } = option;
  const name = t.route.names[option.name];
  return (
    <Button
      onPress={onPress}
      modifiers={[
        buttonStyle("plain"),
        accessibilityLabel(
          `${name}, ${words.formatDuration(route.duration_s)}, ${words.formatShade(route.shade)}`,
        ),
      ]}
    >
      <HStack spacing={12}>
        <Image
          systemName={chosen ? "checkmark.circle.fill" : "circle"}
          size={22}
          color={chosen ? brand.light.leaf : "#9a9088"}
        />
        <VStack alignment="leading" spacing={3}>
          <HStack spacing={6}>
            <Text
              modifiers={[
                font({ weight: "semibold" }),
                foregroundStyle({ type: "hierarchical", style: "primary" }),
              ]}
            >
              {name}
            </Text>
            {option.lowShade ? (
              <Text
                modifiers={[
                  font({ textStyle: "caption" }),
                  foregroundStyle({ type: "hierarchical", style: "secondary" }),
                ]}
              >
                {t.route.lowShade}
              </Text>
            ) : null}
          </HStack>
          <Text
            modifiers={[
              font({ textStyle: "subheadline" }),
              foregroundStyle({ type: "hierarchical", style: "secondary" }),
            ]}
          >
            {option.detail}
          </Text>
          <Text
            modifiers={[
              font({ textStyle: "footnote" }),
              foregroundStyle({ type: "hierarchical", style: "tertiary" }),
            ]}
          >
            {words.formatClimb(route.ascent_m, route.descent_m)}
          </Text>
        </VStack>
        <Spacer />
        <VStack alignment="trailing" spacing={3}>
          <Text
            modifiers={[
              font({ weight: "semibold" }),
              foregroundStyle({ type: "hierarchical", style: "primary" }),
            ]}
          >
            {words.formatDuration(route.duration_s)}
          </Text>
          <Text
            modifiers={[
              font({ textStyle: "subheadline" }),
              foregroundStyle({ type: "hierarchical", style: "secondary" }),
            ]}
          >
            {words.formatShade(route.shade)}
          </Text>
        </VStack>
      </HStack>
    </Button>
  );
}

/** The big button at the bottom of the sheet. */
export function SheetButton({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: "figure.walk";
  onPress: () => void;
}) {
  return (
    <Button
      label={label}
      systemImage={icon}
      onPress={onPress}
      modifiers={[
        buttonStyle("glassProminent"),
        controlSize("large"),
        tint(brand.light.leaf),
      ]}
    />
  );
}

const styles = StyleSheet.create({
  anchor: { position: "absolute", width: 1, height: 1, bottom: 0 },
});
