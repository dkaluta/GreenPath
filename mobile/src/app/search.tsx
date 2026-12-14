import { CITIES } from "@shared/cities";
import { useServerSearch } from "@client/features/places/serverPlaces";
import { usePlaceSearch } from "@client/features/places/usePlaceSearch";
import {
  placeDetail,
  placeName,
  type Place,
} from "@client/features/places/search";
import {
  Button,
  ContentUnavailableView,
  Group,
  Host,
  HStack,
  Image,
  List,
  Section,
  Spacer,
  Text,
  VStack,
} from "@expo/ui/swift-ui";
import {
  buttonStyle,
  foregroundStyle,
  lineLimit,
} from "@expo/ui/swift-ui/modifiers";
import { font } from "@/theme/type";
import * as Haptics from "expo-haptics";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { LANG, t } from "@/lib/i18n";
import { getPlaces } from "@/lib/api";
import { pointParam } from "@/lib/params";
import { useRecents } from "@/lib/recents";
import { useLocation } from "@/map/location";
import { usePalette } from "@/theme/colors";

/**
 * Destination search: the system search bar, then the bundled cities'
 * streets, addresses and landmarks, searched on the phone, and the server's
 * search over the whole country (the web's lists and matching,
 * client/features/places/). What is typed goes to our server for the
 * second; it is not logged.
 */
export default function SearchScreen() {
  const brand = usePalette();
  const [query, setQuery] = useState("");
  const location = useLocation();
  const near =
    location.status === "found" || location.status === "approximate"
      ? location.point
      : null;
  const { ready, results } = usePlaceSearch(
    query,
    near,
    useServerSearch(query, near, getPlaces),
  );
  const { recents, add } = useRecents();
  const typing = query.trim() !== "";

  const choose = (place: Place) => {
    void Haptics.selectionAsync();
    add(place);
    // Close the search sheet, then show the routes over the map.
    router.dismiss();
    router.push({
      pathname: "/route",
      params: {
        to: pointParam(place),
        name: placeName(place, LANG),
      },
    });
  };

  const rows = (places: Place[]) =>
    places.map((place) => (
      <Button
        key={place.id}
        onPress={() => choose(place)}
        modifiers={[buttonStyle("plain")]}
      >
        <HStack spacing={12}>
          <Image systemName="mappin.circle.fill" size={28} color={brand.tint} />
          <VStack alignment="leading" spacing={2}>
            <Text
              modifiers={[
                foregroundStyle({ type: "hierarchical", style: "primary" }),
                lineLimit(1),
              ]}
            >
              {placeName(place, LANG)}
            </Text>
            <Text
              modifiers={[
                font({ textStyle: "subheadline" }),
                foregroundStyle({ type: "hierarchical", style: "secondary" }),
              ]}
            >
              {placeDetail(place, LANG, t.places.kinds)}
            </Text>
          </VStack>
          <Spacer />
        </HStack>
      </Button>
    ));

  return (
    <>
      <Stack.Screen
        options={{
          title: t.home.searchLabel,
          headerSearchBarOptions: {
            placeholder: t.home.searchPlaceholder,
            onChangeText: (event) => setQuery(event.nativeEvent.text),
            onCancelButtonPress: () => setQuery(""),
            hideWhenScrolling: false,
            autoFocus: true,
            obscureBackground: false,
          },
        }}
      />
      <Host style={{ flex: 1 }}>
        {/* Text without a font of its own: TheBasics, not SF. */}
        <Group modifiers={[font({ textStyle: "body" })]}>
          {typing && ready && results.length === 0 ? (
            <ContentUnavailableView
              title={t.home.noResults}
              systemImage="magnifyingglass"
              description={CITIES.filter((c) => c.bundled)
                .map((c) => c.name[LANG])
                .join(" · ")}
            />
          ) : typing ? (
            <List>
              <Section title={t.home.results}>{rows(results)}</Section>
            </List>
          ) : recents.length > 0 ? (
            <List>
              <Section title={t.home.recents}>{rows(recents)}</Section>
            </List>
          ) : (
            <ContentUnavailableView
              title={t.home.searchPlaceholder}
              systemImage="figure.walk"
              description={t.home.destinationHint}
            />
          )}
        </Group>
      </Host>
    </>
  );
}
