import { mapCredits } from "@client/features/map/credits";
import { useState } from "react";
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
} from "react-native";
import { LANG, t } from "@/lib/i18n";
import { useWeatherMark } from "@/lib/weather";
import { colors } from "@/theme/colors";
import { Text } from "@/theme/type";

/*
 * The map's credits on the iPhone, as the web's settings list them
 * (client/pages/settings/SettingsPage.tsx), in a sheet from the settings
 * menu: a menu shows only words, and Apple asks for WeatherKit's own mark.
 * The weather is that mark, as WeatherService.attribution gives it (in the
 * phone's language), linking to its data sources, with the notice that the
 * data from Apple has been modified (its terms for value-added services).
 * Until WeatherKit answers, the web's copy of the same mark.
 */

const CREDITS = mapCredits(LANG);
const WEATHER = CREDITS[CREDITS.length - 1]!;

/** The mark's height on screen, in points. */
const MARK_HEIGHT = 20;

export default function CreditsScreen() {
  const mark = useWeatherMark();
  const uri =
    mark?.lightMark ?? WEATHER.logo!.srcSet.split(", ").at(-1)!.split(" ")[0]!;
  const legal = mark?.legalPage ?? WEATHER.url;
  // The mark's width follows its picture, which differs by language.
  const [ratio, setRatio] = useState(4.5);
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
    >
      <Text style={styles.title} accessibilityRole="header">
        {t.map.attribution}
      </Text>
      {CREDITS.slice(0, -1).map((credit) => (
        <Pressable
          key={credit.url}
          accessibilityRole="link"
          onPress={() => void Linking.openURL(credit.url)}
        >
          <Text style={styles.link}>{credit.name}</Text>
        </Pressable>
      ))}
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={mark?.serviceName ?? WEATHER.name}
        onPress={() => void Linking.openURL(legal)}
        style={styles.markRow}
      >
        <Image
          source={{ uri }}
          style={{ height: MARK_HEIGHT, width: MARK_HEIGHT * ratio }}
          resizeMode="contain"
          onLoad={({ nativeEvent: { source } }) => {
            if (source.width && source.height)
              setRatio(source.width / source.height);
          }}
        />
      </Pressable>
      <Text style={styles.notice}>{t.map.weatherModified}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { padding: 24, gap: 14 },
  title: {
    color: colors.secondaryLabel,
    fontSize: 15,
    textAlign: "left",
  },
  link: {
    color: colors.tint,
    fontSize: 18,
    textAlign: "left",
    textDecorationLine: "underline",
  },
  markRow: { alignSelf: "flex-start", paddingVertical: 4 },
  notice: {
    color: colors.secondaryLabel,
    fontSize: 14,
    textAlign: "left",
  },
});
