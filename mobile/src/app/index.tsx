import { useQuery } from "@tanstack/react-query";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { getCities } from "@/lib/api";
import { LANG, t } from "@/lib/i18n";
import { colors } from "@/theme/colors";

/**
 * A first screen: the cities with shade routes, straight from the API. The
 * map and the real home screen replace it.
 */
export default function Home() {
  const cities = useQuery({
    queryKey: ["cities"],
    queryFn: ({ signal }) => getCities(signal),
  });

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={styles.screen}
      contentContainerStyle={styles.content}
    >
      <Text style={styles.lead}>{t.partners}</Text>
      {cities.isPending ? (
        <ActivityIndicator />
      ) : cities.isError ? (
        <Text style={styles.error}>{t.route.error}</Text>
      ) : (
        <View style={styles.group}>
          {cities.data.cities.map((city, i) => (
            <View key={city.id} style={[styles.row, i > 0 && styles.rowBorder]}>
              <Text style={styles.rowTitle}>{city.name[LANG]}</Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.groupedBackground },
  content: { padding: 16, gap: 16 },
  lead: { color: colors.secondaryLabel, fontSize: 15, textAlign: "left" },
  error: { color: colors.danger, fontSize: 15, textAlign: "left" },
  group: {
    backgroundColor: colors.cell,
    borderRadius: 12,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  row: { paddingHorizontal: 16, paddingVertical: 12 },
  rowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
  },
  rowTitle: { color: colors.label, fontSize: 17, textAlign: "left" },
});
