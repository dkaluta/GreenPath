import {
  cityName,
  placeName,
  type Place,
} from "@client/features/places/search";
import {
  BottomSheet,
  Button,
  Group,
  Host,
  HStack,
  Image,
  ScrollView,
  Spacer,
  Text,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  background,
  buttonStyle,
  foregroundStyle,
  frame,
  glassEffect,
  interactiveDismissDisabled,
  lineLimit,
  onGeometryChange,
  onTapGesture,
  padding,
  presentationBackgroundInteraction,
  presentationDetents,
  presentationDragIndicator,
  shapes,
  strokeBorder,
  tint,
  type PresentationDetent,
  preferredColorScheme,
  environment,
  opacity,
  offset,
  animation,
  Animation,
} from "@expo/ui/swift-ui/modifiers";
import { font } from "@/theme/type";
import { useState } from "react";
import { StyleSheet } from "react-native";
import { LANG, t } from "@/lib/i18n";
import { greetingFor, greetingLineFor } from "@client/lib/i18n/greetings";
import { useWeatherNow } from "@/lib/weather";
import { GLASS_SCHEME, glassPalette, radii } from "@/theme/colors";
import { showMapCredits } from "./MapControls";
import { ProfileAvatar } from "./ProfileAvatar";
import type { Rank } from "@client/features/collection/progress";
import type { LatLng } from "@shared/schemas/route";

/*
 * Home's sheet, as Apple Maps': small, it is the search bar with the
 * person's button at its end; pulled up, a row of round shortcuts, the
 * recent destinations, and at the very bottom the map's credits (where
 * Apple Maps keeps its own). SwiftUI through @expo/ui.
 *
 * iOS moves no screen under a presented sheet, so every way out goes
 * through `onLeave`, which the home screen runs once the sheet is down.
 */

/** The sheet's lowest height, in points: the search bar. */
export const HOME_SHEET_LOW = 168;

/*
 * The search field's height, and the avatar's diameter beside it: one
 * number, so the circle is never bigger than the field. iOS draws the
 * floating sheet at its lowest height at about 0.87 of its size, so these
 * show on screen as Apple Maps' row does there: a 44 pt field and circle,
 * 8 pt apart, 16 pt in from the sheet's sides. Pulled up, the sheet is
 * full size and the row grows with it, as Apple Maps' does.
 */
const SEARCH_ROW = 50;
const SEARCH_GAP = 9;

const LOW: PresentationDetent = { height: HOME_SHEET_LOW };
const DETENTS: PresentationDetent[] = [LOW, "medium", "large"];

const card = background(
  { type: "hierarchical", style: "quinary" },
  shapes.roundedRectangle({
    cornerRadius: radii.card,
    roundedCornerStyle: "continuous",
  }),
);

export type HomeExit =
  | { to: "search" }
  | { to: "collection" }
  | { to: "walk" }
  | { to: "contribute" }
  | { to: "place"; place: Place }
  /** "Walk here" on a tapped tree, fountain or bench. */
  | { to: "point"; point: LatLng; name: string };

export function HomeSheet({
  presented,
  rank,
  point,
  recents,
  onLeave,
  onDismiss,
  onDetentChange,
  onTopChange,
}: {
  presented: boolean;
  /** The signed-in person's rank, or null when signed out. */
  rank: Rank | null;
  /** Where the phone is, exactly or roughly, for the greeting's weather. */
  point: LatLng | null;
  recents: Place[];
  onLeave: (exit: HomeExit) => void;
  /** After the sheet is down, so the next screen can open. */
  onDismiss: () => void;
  onDetentChange?: (detent: PresentationDetent) => void;
  /** The sheet's top edge on screen, on every frame of a drag. */
  onTopChange?: (y: number) => void;
}) {
  const brand = glassPalette;
  const [detent, setDetent] = useState<PresentationDetent>(LOW);
  // How it is outside, for the greeting; null until known.
  const weather = useWeatherNow(point);
  const mood = weather?.mood ?? null;
  const low =
    typeof detent === "object" &&
    "height" in detent &&
    detent.height === HOME_SHEET_LOW;
  // The off-white at 85% rather than the system's secondary, which on the
  // brown glass falls under 4.5:1 without HDR.
  const secondary = foregroundStyle(brand.muted);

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
            // As Apple Maps: the map stays bright and usable up to half
            // height, and dims only behind the full sheet.
            presentationBackgroundInteraction({
              type: "enabledUpThrough",
              detent: "medium",
            }),
            onGeometryChange((frame) => onTopChange?.(frame.y)),
            presentationDragIndicator("visible"),
            interactiveDismissDisabled(),
            // Dark glass, as every pane over the map (glassPalette).
            preferredColorScheme(GLASS_SCHEME),
            foregroundStyle(brand.text),
            frame({
              maxWidth: Infinity,
              maxHeight: Infinity,
              alignment: "top",
            }),
            background(brand.sheet),
            tint(brand.tint),
            // Text without a font of its own: TheBasics, not SF.
            font({ textStyle: "body" }),
          ]}
        >
          {/* Back at the search bar, the list starts again from the top, as
              Apple Maps' does: a scroll from full height stays out. */}
          <ScrollView key={low ? "low" : "up"}>
            <VStack
              alignment="leading"
              spacing={18}
              modifiers={[padding({ horizontal: 18, top: 22, bottom: 24 })]}
            >
              {/* The greeting: the Figma's brown panel along the bottom of
                  home (Ready for dev 1058:926), as brown glass, in its
                  yellow and sizes (1058:931). No name: usernames run
                  long. */}
              <VStack alignment="leading" spacing={9}>
                <Text
                  modifiers={[
                    font({ size: 34, weight: "medium" }),
                    foregroundStyle(brand.tint),
                    lineLimit(1),
                  ]}
                >
                  {greetingFor(t.home, mood)}
                </Text>
                <Text
                  modifiers={[foregroundStyle(brand.tint), font({ size: 18 })]}
                >
                  {greetingLineFor(t.home, weather, undefined, point)}
                </Text>
              </VStack>

              {/* The search bar, which opens the search sheet, and the person.
                  The level avatar's glass beside it (ProfileAvatar), in light
                  and dark mode alike: a yellow magnifying glass and off-white
                  "לאן?" at 85% (the Figma's 60% fades out without HDR), and
                  an edge that keeps the field apart from the sheet on an SDR
                  screen. */}
              <HStack spacing={SEARCH_GAP}>
                <HStack
                  spacing={8}
                  modifiers={[
                    padding({ horizontal: 14 }),
                    frame({
                      maxWidth: Infinity,
                      minHeight: SEARCH_ROW,
                      maxHeight: SEARCH_ROW,
                      alignment: "leading",
                    }),
                    environment({ key: "colorScheme", value: "dark" }),
                    foregroundStyle(brand.text),
                    glassEffect({
                      glass: {
                        variant: "regular",
                        interactive: true,
                        tint: brand.glass,
                      },
                      shape: "capsule",
                    }),
                    strokeBorder({
                      content: brand.edge,
                      style: { lineWidth: 1 },
                      shape: "capsule",
                    }),
                    onTapGesture(() => onLeave({ to: "search" })),
                    accessibilityLabel(t.home.searchLabel),
                  ]}
                >
                  <Image
                    systemName="magnifyingglass"
                    size={18}
                    color={brand.tint}
                  />
                  <Text
                    modifiers={[
                      foregroundStyle(brand.muted),
                      font({ size: 18 }),
                    ]}
                  >
                    {t.home.searchPlaceholder}
                  </Text>
                  <Spacer />
                </HStack>
                <Button
                  onPress={() => onLeave({ to: "collection" })}
                  modifiers={[
                    buttonStyle("plain"),
                    accessibilityLabel(t.nav.collection),
                  ]}
                >
                  <ProfileAvatar rank={rank} size={SEARCH_ROW} />
                </Button>
              </HStack>

              {/* At the search bar alone, nothing else peeks out below it;
                  pulled up, the recents fade and rise in rather than pop. */}
              <VStack
                alignment="leading"
                spacing={18}
                modifiers={[
                  opacity(low ? 0 : 1),
                  offset({ y: low ? 16 : 0 }),
                  animation(Animation.easeOut({ duration: 0.3 }), low),
                ]}
              >
                <VStack alignment="leading" spacing={10}>
                  <Text
                    modifiers={[font({ textStyle: "title2", weight: "bold" })]}
                  >
                    {t.home.recents}
                  </Text>
                  {recents.length === 0 ? (
                    <Text modifiers={[secondary]}>{t.home.recentsEmpty}</Text>
                  ) : (
                    <VStack spacing={0} modifiers={[card]}>
                      {recents.map((place) => (
                        <HStack
                          key={place.id}
                          spacing={12}
                          modifiers={[
                            padding({ horizontal: 14, vertical: 12 }),
                            frame({
                              maxWidth: Infinity,
                              alignment: "leading",
                            }),
                            onTapGesture(() => onLeave({ to: "place", place })),
                          ]}
                        >
                          <Image
                            systemName="mappin.circle.fill"
                            size={34}
                            color={brand.tint}
                          />
                          <VStack alignment="leading" spacing={2}>
                            <Text
                              modifiers={[
                                font({ weight: "semibold" }),
                                lineLimit(1),
                              ]}
                            >
                              {placeName(place, LANG)}
                            </Text>
                            <Text
                              modifiers={[
                                secondary,
                                font({ textStyle: "subheadline" }),
                              ]}
                            >
                              {cityName(place.city, LANG)}
                            </Text>
                          </VStack>
                          <Spacer />
                        </HStack>
                      ))}
                    </VStack>
                  )}
                </VStack>

                {/* The map's credits, at the very bottom, as in Apple Maps. */}
                <HStack modifiers={[onTapGesture(showMapCredits)]}>
                  <Spacer />
                  <Text
                    modifiers={[secondary, font({ textStyle: "footnote" })]}
                  >
                    {"© OpenStreetMap · OpenMapTiles · OpenFreeMap"}
                  </Text>
                  <Image
                    systemName="chevron.forward"
                    size={11}
                    color={brand.muted}
                  />
                  <Spacer />
                </HStack>
              </VStack>
            </VStack>
          </ScrollView>
        </Group>
      </BottomSheet>
    </Host>
  );
}

const styles = StyleSheet.create({
  anchor: { position: "absolute", width: 1, height: 1, bottom: 0 },
});
