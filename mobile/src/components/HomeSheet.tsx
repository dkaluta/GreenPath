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
  font,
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
  tint,
  type PresentationDetent,
} from "@expo/ui/swift-ui/modifiers";
import type { SFSymbol } from "expo-symbols";
import { useState } from "react";
import { StyleSheet } from "react-native";
import { fill, LANG, t } from "@/lib/i18n";
import { radii, usePalette } from "@/theme/colors";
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
export const HOME_SHEET_LOW = 92;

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
  username,
  recents,
  onLeave,
  onDismiss,
  onDetentChange,
  onTopChange,
}: {
  presented: boolean;
  /** The signed-in person's rank, or null when signed out. */
  rank: Rank | null;
  /** The signed-in person's pseudonymous username, for the greeting. */
  username: string | null;
  recents: Place[];
  onLeave: (exit: HomeExit) => void;
  /** After the sheet is down, so the next screen can open. */
  onDismiss: () => void;
  onDetentChange?: (detent: PresentationDetent) => void;
  /** The sheet's top edge on screen, on every frame of a drag. */
  onTopChange?: (y: number) => void;
}) {
  const brand = usePalette();
  const [detent, setDetent] = useState<PresentationDetent>(LOW);
  const low =
    typeof detent === "object" &&
    "height" in detent &&
    detent.height === HOME_SHEET_LOW;
  const secondary = foregroundStyle({
    type: "hierarchical",
    style: "secondary",
  });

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
            tint(brand.tint),
          ]}
        >
          {/* Back at the search bar, the list starts again from the top, as
              Apple Maps' does: a scroll from full height stays out. */}
          <ScrollView key={low ? "low" : "up"}>
            <VStack
              alignment="leading"
              spacing={22}
              modifiers={[padding({ horizontal: 18, top: 20, bottom: 24 })]}
            >
              {/* The search bar, which opens the search sheet, and the person. */}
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
                    glassEffect({
                      glass: {
                        variant: "regular",
                        interactive: true,
                        tint: brand.glass,
                      },
                      shape: "capsule",
                    }),
                    onTapGesture(() => onLeave({ to: "search" })),
                    accessibilityLabel(t.home.searchLabel),
                  ]}
                >
                  <Image
                    systemName="magnifyingglass"
                    size={18}
                    color="secondary"
                  />
                  <Text modifiers={[secondary, font({ size: 17 })]}>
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

              {/* At the search bar alone, nothing else peeks out below it. */}
              {low ? null : (
                <>
                  {/* The greeting (Figma "Ready for dev", 1058:839): by the
                      username, which is English words, or plain when
                      signed out. */}
                  <VStack alignment="leading" spacing={4}>
                    <Text
                      modifiers={[
                        font({ textStyle: "title2", weight: "bold" }),
                      ]}
                    >
                      {username
                        ? fill(t.home.greetingNamed, { name: username })
                        : t.home.greeting}
                    </Text>
                    <Text modifiers={[secondary]}>{t.home.greetingLine}</Text>
                  </VStack>

                  {/* Shortcuts, as Apple Maps' row of places. */}
                  <HStack spacing={18}>
                    <Shortcut
                      icon="figure.walk"
                      label={t.actions.freeWalk}
                      onPress={() => onLeave({ to: "walk" })}
                    />
                    <Shortcut
                      icon="leaf.fill"
                      label={t.actions.myCollection}
                      onPress={() => onLeave({ to: "collection" })}
                    />
                    <Spacer />
                  </HStack>

                  <VStack alignment="leading" spacing={10}>
                    <Text
                      modifiers={[
                        font({ textStyle: "title2", weight: "bold" }),
                      ]}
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
                              onTapGesture(() =>
                                onLeave({ to: "place", place }),
                              ),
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
                      color="secondary"
                    />
                    <Spacer />
                  </HStack>
                </>
              )}
            </VStack>
          </ScrollView>
        </Group>
      </BottomSheet>
    </Host>
  );
}

function Shortcut({
  icon,
  label,
  onPress,
}: {
  icon: SFSymbol;
  label: string;
  onPress: () => void;
}) {
  const brand = usePalette();
  return (
    <VStack
      spacing={8}
      modifiers={[onTapGesture(onPress), accessibilityLabel(label)]}
    >
      <Image
        systemName={icon}
        size={30}
        color={brand.onTint}
        modifiers={[
          frame({ width: 72, height: 72 }),
          background(brand.tint, shapes.circle()),
        ]}
      />
      <Text modifiers={[font({ textStyle: "subheadline", weight: "medium" })]}>
        {label}
      </Text>
    </VStack>
  );
}

const styles = StyleSheet.create({
  anchor: { position: "absolute", width: 1, height: 1, bottom: 0 },
});
