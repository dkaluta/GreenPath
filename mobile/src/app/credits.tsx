import { mapCredits, type Credit } from "@client/features/map/credits";
import { useState } from "react";
import {
  Alert,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { LANG, t } from "@/lib/i18n";
import { MAPLIBRE_LICENSE } from "@/lib/licenses";
import { useWeatherMark } from "@/lib/weather";
import { colors } from "@/theme/colors";
import { Text } from "@/theme/type";

/*
 * The map's credits on the iPhone, as the web's settings list them
 * (client/pages/settings/SettingsPage.tsx), in a sheet from the settings
 * menu: a menu shows only words, and Apple asks for WeatherKit's own mark.
 * The weather is that mark, as WeatherService.attribution gives it, in the
 * app's language (see markLanguage), linking to its data sources, with the
 * notice that the data from Apple has been modified (its terms for
 * value-added services).
 * Until WeatherKit answers, the web's copy of the same mark.
 */

const CREDITS = mapCredits(LANG);
const WEATHER = CREDITS[CREDITS.length - 1]!;

/** The web's copy of the mark, in the app's language, at 3x. */
const WEB_MARK = WEATHER.logo!.srcSet.split(", ").at(-1)!.split(" ")[0]!;

/** The language a WeatherKit mark's address names ("/branding/he/"), if any. */
function markLanguage(url: string): string | null {
  return /\/branding\/([a-z]{2,3})(?:[-_][A-Za-z]+)?\//.exec(url)?.[1] ?? null;
}

/** A credit's page, or MapLibre's licence, which the app carries. */
function openCredit(credit: Credit) {
  if (credit.license) Alert.alert(credit.name, MAPLIBRE_LICENSE);
  else void Linking.openURL(credit.url);
}

/** The mark's height on screen, in points. */
const MARK_HEIGHT = 20;

export default function CreditsScreen() {
  const mark = useWeatherMark();
  // WeatherKit words its mark in the phone's own language, which is not
  // the app's when the phone speaks one GreenPath does not (the app then
  // falls back to Hebrew): then the web's copy, in the app's language.
  const ours =
    !mark ||
    (markLanguage(mark.lightMark) !== null &&
      markLanguage(mark.lightMark) !== LANG);
  const uri = ours ? WEB_MARK : mark.lightMark;
  const legal = mark && !ours ? mark.legalPage : WEATHER.url;
  // The mark's width follows its picture, which differs by language.
  const [ratio, setRatio] = useState(4.5);
  // The picture that did not load: its name in words instead.
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <View style={styles.screen}>
      <Text style={styles.title} accessibilityRole="header">
        {t.map.attribution}
      </Text>
      {CREDITS.slice(0, -1).map((credit) => (
        <Pressable
          key={credit.url}
          accessibilityRole="link"
          onPress={() => openCredit(credit)}
        >
          <Text style={styles.link}>{credit.fullName ?? credit.name}</Text>
        </Pressable>
      ))}
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={mark?.serviceName ?? WEATHER.name}
        onPress={() => void Linking.openURL(legal)}
        style={styles.markRow}
      >
        {failed === uri ? (
          <Text style={styles.link}>{WEATHER.name}</Text>
        ) : (
          <Image
            source={{ uri }}
            style={{ height: MARK_HEIGHT, width: MARK_HEIGHT * ratio }}
            resizeMode="contain"
            onError={() => setFailed(uri)}
            onLoad={({ nativeEvent: { source } }) => {
              if (source.width && source.height)
                setRatio(source.width / source.height);
            }}
          />
        )}
      </Pressable>
      <Text style={styles.notice}>{t.map.weatherModified}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // As tall as the credits: the sheet fits its contents (app/_layout.tsx).
  screen: { padding: 24, gap: 14, backgroundColor: colors.paper },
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
