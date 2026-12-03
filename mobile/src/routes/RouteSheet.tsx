import type { Route } from "@shared/schemas/route";
import { directions } from "@client/features/routes/directions";
import type { DescribedRoute } from "@client/features/routes/words";
import {
  BottomSheet,
  Button,
  ContentUnavailableView,
  Divider,
  Group,
  Host,
  HStack,
  Image,
  List,
  ProgressView,
  ScrollView,
  Section,
  Spacer,
  TabView,
  Text,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  background,
  buttonBorderShape,
  buttonStyle,
  controlSize,
  fixedSize,
  font,
  foregroundStyle,
  frame,
  interactiveDismissDisabled,
  lineLimit,
  onTapGesture,
  padding,
  onGeometryChange,
  presentationBackgroundInteraction,
  presentationDetents,
  presentationDragIndicator,
  shapes,
  tabViewStyle,
  indexViewStyle,
  tint,
  type PresentationDetent,
} from "@expo/ui/swift-ui/modifiers";
import { useMemo, useState, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions } from "react-native";
import { fill, t } from "@/lib/i18n";
import { words } from "@/lib/words";
import { turnSymbol } from "@/navigation/symbols";
import { usePalette } from "@/theme/colors";

/*
 * Choosing a route, in a system sheet over the map, laid out like Apple
 * Maps' directions: a header with share and close, where the walk starts
 * and ends, then one card per route to swipe through (the map follows),
 * each with its own Go button. Tapping a card turns the sheet into the
 * route's details: the climb and shade, and every turn on the way.
 * SwiftUI through @expo/ui.
 */

/** The sheet's height with the route cards, where it opens, in points. */
export const SHEET_LOW = 430;
/** Pulled down, only the title row shows, as in Apple Maps. */
const SHEET_MIN = 90;

const LOW: PresentationDetent = { height: SHEET_LOW };
const MIN: PresentationDetent = { height: SHEET_MIN };
const DETENTS: PresentationDetent[] = [MIN, LOW, "large"];

export type SheetState =
  | { kind: "loading"; text: string }
  | { kind: "error"; text: string; onRetry?: () => void }
  | {
      kind: "routes";
      options: DescribedRoute[];
      selected: Route | undefined;
      onChoose: (route: Route) => void;
      /**
       * The hour whose building shadows the shade includes
       * (RoutesResponse.shade_hour); null for trees only.
       */
      shadeHour: number | null;
    };

export type Ends = {
  /** "המיקום שלך", or the start someone shared. */
  from: string;
  /** The destination's name, or null on a loop. */
  to: string | null;
};

export function RouteSheet({
  title,
  ends,
  presented,
  state,
  free,
  onClose,
  onDismiss,
  onGo,
  onShare,
  onDetentChange,
  onTopChange,
}: {
  title: string;
  ends: Ends;
  presented: boolean;
  state: SheetState;
  /** A free walk: "יוצאים לסיבוב" instead of "יוצאים". */
  free: boolean;
  /** The close button. Set `presented` false; `onDismiss` follows. */
  onClose: () => void;
  onDismiss?: () => void;
  onGo: () => void;
  onShare?: () => void;
  onDetentChange?: (detent: PresentationDetent) => void;
  /** The sheet's top edge on screen, on every frame of a drag. */
  onTopChange?: (y: number) => void;
}) {
  const brand = usePalette();
  const [detent, setDetent] = useState<PresentationDetent>(LOW);
  const [details, setDetails] = useState(false);
  const folded =
    typeof detent === "object" &&
    "height" in detent &&
    detent.height === SHEET_MIN;
  const changeDetent = (next: PresentationDetent) => {
    setDetent(next);
    onDetentChange?.(next);
  };
  const { fontScale } = useWindowDimensions();
  const large = fontScale >= LARGE_TEXT;
  const selected = state.kind === "routes" ? state.selected : undefined;
  const option =
    state.kind === "routes"
      ? state.options.find((o) => o.route === state.selected)
      : undefined;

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
              onSelectionChange: changeDetent,
            }),
            presentationBackgroundInteraction({
              type: "enabledUpThrough",
              detent: LOW,
            }),
            onGeometryChange((frame) => onTopChange?.(frame.y)),
            presentationDragIndicator("visible"),
            interactiveDismissDisabled(),
            tint(brand.tint),
          ]}
        >
          {details && selected && option ? (
            <Details
              option={option}
              shadeHour={state.kind === "routes" ? state.shadeHour : null}
              ends={ends}
              onBack={() => {
                setDetails(false);
                changeDetent(LOW);
              }}
              onClose={onClose}
            />
          ) : (
            <ScrollsWhenLarge on={large}>
              <VStack
                spacing={14}
                modifiers={[
                  padding({ horizontal: 16, top: 18 }),
                  // Pinned to the top: pulled down, the sheet shows the title
                  // row, and the buttons above follow the sheet's own edge.
                  frame({
                    maxWidth: Infinity,
                    minHeight: 0,
                    maxHeight: Infinity,
                    alignment: "top",
                  }),
                ]}
              >
                <Header
                  title={title}
                  chip={option ? t.route.names[option.name] : undefined}
                  start={
                    onShare ? (
                      <RoundButton
                        icon="square.and.arrow.up"
                        label={t.route.share}
                        onPress={onShare}
                      />
                    ) : undefined
                  }
                  onClose={onClose}
                />
                {/* Folded, only the title row, as Apple Maps' directions. */}
                {folded ? null : (
                  <>
                    <EndsCard ends={ends} />
                    {state.kind === "loading" ? (
                      <VStack
                        spacing={10}
                        modifiers={[
                          frame({ maxWidth: Infinity, minHeight: 150 }),
                        ]}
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
                            <Button
                              label={t.route.retry}
                              onPress={state.onRetry}
                            />
                          ) : undefined
                        }
                      />
                    ) : (
                      <TabView
                        selection={state.selected?.id}
                        onSelectionChange={(id) => {
                          const next = state.options.find(
                            (o) => o.route.id === id,
                          );
                          if (next) state.onChoose(next.route);
                        }}
                        modifiers={[
                          tabViewStyle({
                            type: "page",
                            indexDisplayMode: "always",
                          }),
                          indexViewStyle({ backgroundDisplayMode: "always" }),
                          // Grows with the text, so the card is not cut off.
                          frame({
                            height: Math.round(214 * Math.max(1, fontScale)),
                          }),
                        ]}
                      >
                        {state.options.map((o) => (
                          <TabView.Tab key={o.route.id} value={o.route.id}>
                            <RouteCard
                              option={o}
                              shadeHour={state.shadeHour}
                              free={free}
                              onGo={onGo}
                              onOpen={() => {
                                setDetails(true);
                                changeDetent("large");
                              }}
                            />
                          </TabView.Tab>
                        ))}
                      </TabView>
                    )}
                  </>
                )}
                <Spacer />
              </VStack>
            </ScrollsWhenLarge>
          )}
        </Group>
      </BottomSheet>
    </Host>
  );
}

function Header({
  title,
  chip,
  start,
  onClose,
}: {
  title: string;
  /** The chosen route's name, as Apple Maps shows "Avoid Tolls". */
  chip?: string;
  start?: ReactNode;
  onClose: () => void;
}) {
  const brand = usePalette();
  return (
    <HStack>
      {start ?? <Spacer minLength={44} />}
      <Spacer />
      <VStack spacing={4}>
        <Text
          modifiers={[
            font({ textStyle: "headline", weight: "bold" }),
            // Wraps rather than cuts off at the larger text sizes.
            lineLimit(3),
            fixedSize({ horizontal: false, vertical: true }),
          ]}
        >
          {title}
        </Text>
        {chip ? (
          <Text
            modifiers={[
              font({ textStyle: "subheadline", weight: "semibold" }),
              foregroundStyle(brand.onChip),
              lineLimit(2),
              fixedSize({ horizontal: false, vertical: true }),
              padding({ horizontal: 10, vertical: 2 }),
              background(brand.chip, shapes.capsule()),
            ]}
          >
            {chip}
          </Text>
        ) : null}
      </VStack>
      <Spacer />
      <RoundButton icon="xmark" label={t.map.sheetClose} onPress={onClose} />
    </HStack>
  );
}

function RoundButton({
  icon,
  label,
  onPress,
}: {
  icon: "xmark" | "square.and.arrow.up" | "chevron.backward";
  label: string;
  onPress: () => void;
}) {
  return (
    <Button
      onPress={onPress}
      modifiers={[
        buttonStyle("glass"),
        buttonBorderShape("circle"),
        controlSize("large"),
        accessibilityLabel(label),
      ]}
    >
      <Image systemName={icon} size={15} color="primary" />
    </Button>
  );
}

const card = background(
  { type: "hierarchical", style: "quinary" },
  shapes.roundedRectangle({
    cornerRadius: 22,
    roundedCornerStyle: "continuous",
  }),
);

/** Where the walk starts and where it ends, as Apple Maps' from/to card. */
function EndsCard({ ends }: { ends: Ends }) {
  const brand = usePalette();
  return (
    <VStack
      alignment="leading"
      spacing={10}
      modifiers={[padding({ all: 14 }), card]}
    >
      <HStack spacing={10}>
        <Image systemName="location.circle.fill" size={26} color={brand.leaf} />
        <Text>{ends.from}</Text>
        <Spacer />
      </HStack>
      <Divider />
      <HStack spacing={10}>
        {ends.to ? (
          <Image systemName="mappin.circle.fill" size={26} color={brand.tint} />
        ) : (
          <Image
            systemName="arrow.counterclockwise.circle.fill"
            size={26}
            color={brand.leaf}
          />
        )}
        <Text modifiers={[lineLimit(3)]}>
          {ends.to ?? t.directions.arriveLoop}
        </Text>
        <Spacer />
      </HStack>
    </VStack>
  );
}

/** One route: its time, length, climb and shade, and a Go button. */
/*
 * The accessibility text sizes (AX1 and up) scale the body text by about
 * 1.6 and more. There the sheet scrolls, and the route card stacks.
 */
const LARGE_TEXT = 1.6;

function ScrollsWhenLarge({
  on,
  children,
}: {
  on: boolean;
  children: ReactNode;
}) {
  return on ? <ScrollView>{children}</ScrollView> : <>{children}</>;
}

/** The route's facts beside the Go button, or above it at the largest sizes. */
function FactsRow({
  stacked,
  children,
}: {
  stacked: boolean;
  children: ReactNode;
}) {
  return stacked ? (
    <VStack alignment="leading" spacing={12}>
      {children}
    </VStack>
  ) : (
    <HStack alignment="top">{children}</HStack>
  );
}

function RouteCard({
  option,
  shadeHour,
  free,
  onGo,
  onOpen,
}: {
  option: DescribedRoute;
  shadeHour: number | null;
  free: boolean;
  onGo: () => void;
  onOpen: () => void;
}) {
  const brand = usePalette();
  const { route } = option;
  // At the accessibility text sizes the facts take the card's whole width
  // and the Go button sits below them, as in Apple Maps.
  const stacked = useWindowDimensions().fontScale >= LARGE_TEXT;
  return (
    <VStack
      alignment="leading"
      spacing={6}
      modifiers={[
        padding({ all: 16 }),
        frame({
          maxWidth: Infinity,
          maxHeight: Infinity,
          alignment: "topLeading",
        }),
        card,
        // Room for the page dots, below the card as in Apple Maps.
        padding({ bottom: 46 }),
        onTapGesture(onOpen),
        accessibilityLabel(
          `${t.route.names[option.name]}, ${words.formatDuration(route.duration_s)}, ${words.formatShade(route.shade, shadeHour)}`,
        ),
      ]}
    >
      <FactsRow stacked={stacked}>
        <VStack alignment="leading" spacing={3}>
          <Text modifiers={[font({ textStyle: "largeTitle", weight: "bold" })]}>
            {words.formatDuration(route.duration_s)}
          </Text>
          <Text
            modifiers={[
              font({ textStyle: "subheadline" }),
              foregroundStyle({ type: "hierarchical", style: "secondary" }),
              fixedSize({ horizontal: false, vertical: true }),
            ]}
          >
            {fill(t.route.details.joined, {
              a: words.formatDistance(route.distance_m),
              b: words.formatClimb(route.ascent_m, route.descent_m),
            })}
          </Text>
          <HStack spacing={6}>
            <Image systemName="leaf.fill" size={13} color={brand.leaf} />
            <Text
              modifiers={[
                font({ textStyle: "subheadline", weight: "semibold" }),
                foregroundStyle(brand.leaf),
                fixedSize({ horizontal: false, vertical: true }),
              ]}
            >
              {fill(t.route.details.joined, {
                a: t.route.names[option.name],
                b: words.formatShade(route.shade, shadeHour),
              })}
            </Text>
          </HStack>
        </VStack>
        <Spacer />
        <Button
          onPress={onGo}
          modifiers={[
            buttonStyle("borderedProminent"),
            buttonBorderShape("roundedRectangle", 18),
            controlSize("large"),
            // The route's yellow, behind the brown, as the route is drawn.
            tint(brand.sun),
            accessibilityLabel(free ? t.route.goLoop : t.route.go),
          ]}
        >
          {/* Tall, with the walker over the word, as Apple Maps' Go. */}
          <VStack
            spacing={4}
            modifiers={[frame({ minWidth: 76, minHeight: 64 })]}
          >
            <Image systemName="figure.walk" size={22} color={brand.onSun} />
            <Text
              modifiers={[
                font({ textStyle: "headline" }),
                foregroundStyle(brand.onSun),
              ]}
            >
              {free ? t.route.goLoop : t.route.go}
            </Text>
          </VStack>
        </Button>
      </FactsRow>
      <Spacer />
      {option.lowShade ? (
        <HStack spacing={6}>
          <Image
            systemName="exclamationmark.circle.fill"
            size={15}
            color="#FFB300"
          />
          <Text
            modifiers={[
              font({ textStyle: "footnote" }),
              foregroundStyle({ type: "hierarchical", style: "secondary" }),
            ]}
          >
            {t.route.lowShade}
          </Text>
        </HStack>
      ) : (
        <Text
          modifiers={[
            font({ textStyle: "footnote" }),
            foregroundStyle({ type: "hierarchical", style: "secondary" }),
            lineLimit(3),
          ]}
        >
          {option.detail}
        </Text>
      )}
    </VStack>
  );
}

/** The route's details: climb and shade, then every turn, as Apple Maps lists them. */
function Details({
  option,
  shadeHour,
  ends,
  onBack,
  onClose,
}: {
  option: DescribedRoute;
  shadeHour: number | null;
  ends: Ends;
  onBack: () => void;
  onClose: () => void;
}) {
  const brand = usePalette();
  const { route } = option;
  const steps = useMemo(() => directions(route), [route]);
  const secondary = foregroundStyle({
    type: "hierarchical",
    style: "secondary",
  });
  return (
    <VStack spacing={0}>
      <HStack modifiers={[padding({ horizontal: 16, top: 18, bottom: 8 })]}>
        <RoundButton
          icon="chevron.backward"
          label={t.nav.back}
          onPress={onBack}
        />
        <Spacer />
        <Text modifiers={[font({ textStyle: "title2", weight: "bold" })]}>
          {t.directions.title}
        </Text>
        <Spacer />
        <RoundButton icon="xmark" label={t.map.sheetClose} onPress={onClose} />
      </HStack>
      <List>
        <Section>
          <VStack alignment="leading" spacing={4}>
            <Text modifiers={[font({ textStyle: "title3", weight: "bold" })]}>
              {fill(t.route.details.joined, {
                a: words.formatDuration(route.duration_s),
                b: words.formatDistance(route.distance_m),
              })}
            </Text>
            <Text modifiers={[secondary]}>
              {words.formatClimb(route.ascent_m, route.descent_m)}
            </Text>
            <HStack spacing={6}>
              <Image systemName="leaf.fill" size={13} color={brand.leaf} />
              <Text modifiers={[foregroundStyle(brand.leaf)]}>
                {fill(t.route.details.joined, {
                  a: t.route.names[option.name],
                  b: words.formatShade(route.shade, shadeHour),
                })}
              </Text>
            </HStack>
          </VStack>
        </Section>
        <Section>
          <HStack spacing={14}>
            <Image
              systemName="location.circle.fill"
              size={28}
              color={brand.leaf}
            />
            <Text modifiers={[font({ weight: "semibold" })]}>{ends.from}</Text>
          </HStack>
          {steps.map((step, i) => {
            // Each row says how far to walk before its turn, as Apple Maps does.
            const before = i > 0 ? steps[i - 1] : null;
            return (
              <HStack key={i} spacing={14}>
                <Image
                  systemName={
                    step.kind === "arrive" && !step.loop
                      ? "mappin.circle.fill"
                      : turnSymbol(step)
                  }
                  size={step.kind === "arrive" ? 28 : 24}
                  color={
                    step.kind === "arrive" && !step.loop
                      ? brand.tint
                      : "primary"
                  }
                  modifiers={[frame({ width: 30 })]}
                />
                <VStack alignment="leading" spacing={2}>
                  {before ? (
                    <Text modifiers={[font({ weight: "semibold" })]}>
                      {words.formatDistance(before.distance_m)}
                    </Text>
                  ) : null}
                  <Text
                    modifiers={
                      before ? [secondary] : [font({ weight: "semibold" })]
                    }
                  >
                    {step.kind === "arrive" && ends.to
                      ? `${words.formatStep(step)} · ${ends.to}`
                      : words.formatStep(step)}
                  </Text>
                  {before && before.distance_m > 0 ? (
                    <Text
                      modifiers={[
                        font({ textStyle: "footnote" }),
                        foregroundStyle(brand.leaf),
                      ]}
                    >
                      {words.formatShade(before.shade)}
                    </Text>
                  ) : null}
                </VStack>
              </HStack>
            );
          })}
        </Section>
      </List>
    </VStack>
  );
}

const styles = StyleSheet.create({
  anchor: { position: "absolute", width: 1, height: 1, bottom: 0 },
});
