import { SHADE_RATINGS } from "@shared/schemas/walk";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { rateWalk } from "@/lib/api";
import { fill, t } from "@/lib/i18n";
import { formatNumber } from "@/lib/numbers";
import { paneColors } from "@/theme/colors";
import { Text } from "@/theme/type";

/**
 * "Was the route really shaded?" (Figma 1762:29026), the web's ShadeRating:
 * five circles, from not at all to all the way, saved with the walk as one
 * is pressed.
 */
export function ShadeRating({
  walkId,
  saved,
}: {
  walkId: string;
  saved: number | null;
}) {
  const [chosen, setChosen] = useState(saved);
  // What is known to be saved, to go back to when saving fails.
  const [kept, setKept] = useState(saved);
  const rate = useMutation({
    mutationFn: (rating: number) => rateWalk(walkId, rating),
    // One after the other, so the last one pressed is the one kept.
    scope: { id: "walk-rating" },
  });
  const words = t.summary.rating;

  function choose(rating: number) {
    setChosen(rating);
    rate.mutate(rating, {
      onSuccess: () => setKept(rating),
      onError: () => setChosen(kept),
    });
  }

  return (
    <View style={styles.card}>
      <Text style={styles.question}>{words.question}</Text>
      <View style={styles.scale} accessibilityRole="radiogroup">
        {SHADE_RATINGS.map((rating) => (
          <Pressable
            key={rating}
            style={styles.choice}
            onPress={() => choose(rating)}
            accessibilityRole="radio"
            accessibilityState={{ checked: chosen === rating }}
            accessibilityLabel={fill(words.option, {
              rating: formatNumber(rating),
              total: formatNumber(SHADE_RATINGS.length),
            })}
          >
            <View style={styles.ring}>
              {chosen === rating ? <View style={styles.dot} /> : null}
            </View>
          </Pressable>
        ))}
      </View>
      <Text style={styles.note} accessibilityLiveRegion="polite">
        {rate.isError ? words.failed : kept ? words.thanks : words.why}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: "stretch",
    alignItems: "center",
    minHeight: 130,
    marginTop: 15,
    paddingTop: 21,
    paddingBottom: 17,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderCurve: "continuous",
    backgroundColor: paneColors.summarySun,
  },
  question: {
    color: paneColors.brown,
    fontSize: 18,
    lineHeight: 20,
    fontWeight: "500",
    textAlign: "center",
  },
  scale: { flexDirection: "row", marginTop: 10, marginBottom: 6 },
  // 40pt to press, 30pt to see.
  choice: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  ring: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: paneColors.brown,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: paneColors.brown,
  },
  note: {
    color: paneColors.brown,
    fontSize: 14,
    lineHeight: 16,
    textAlign: "center",
  },
});
