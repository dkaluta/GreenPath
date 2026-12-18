import {
  helpfulLine,
  storyDate,
  storyError,
  storyText,
  templateChoices,
} from "@client/features/stories/words";
import {
  STORY_FIX_ACCURACY_M,
  STORY_REPORT_REASONS,
  STORY_TEMPLATE_KEYS,
  type Story,
  type StoryReportReason,
  type StoryTemplate,
} from "@shared/schemas/story";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import {
  addStory,
  ApiRequestError,
  deleteStory,
  getStories,
  markHelpful,
  reportStory,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { LANG, t } from "@/lib/i18n";
import { useLocation } from "@/map/location";
import { Text } from "@/theme/type";
import { colors } from "@/theme/colors";

/**
 * Tree stories (mid-course review), on the iPhone and Android alike: the
 * short notes about one tree, built from set phrases and shown in the
 * reader's language, each with its writer's generated username and the
 * day, the most helpful first; notes nobody found helpful for a while are
 * dimmed. One's own note is written by the tree: choose a phrase and its
 * words, then "write from here" reads a fresh, precise location. Opened
 * from a tapped tree's card on the map (map/MapView.tsx) as a modal. The
 * words are the web's (client/features/stories/).
 */
export default function StoriesScreen() {
  const { tree = "", name } = useLocalSearchParams<{
    tree: string;
    name?: string;
  }>();
  const auth = useAuth();
  const signedIn = auth.session !== null;
  const key = ["stories", tree];
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: key });
  const stories = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getStories(tree, signal),
    enabled: signedIn && tree !== "",
  });
  const [status, setStatus] = useState<string | null>(null);

  if (!signedIn) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>{t.stories.signIn}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/signin")}
          style={styles.primary}
        >
          <Text style={styles.primaryText}>{t.stories.signInAction}</Text>
        </Pressable>
      </View>
    );
  }

  const data = stories.data;
  return (
    <FlatList
      style={styles.screen}
      data={data?.stories ?? []}
      keyExtractor={(story) => story.id}
      contentContainerStyle={styles.content}
      ListHeaderComponent={
        <View style={styles.header}>
          {name ? <Text style={styles.tree}>{name}</Text> : null}
          <Text style={styles.muted}>{t.stories.intro}</Text>
          {stories.isPending ? (
            <ActivityIndicator color={colors.tint} />
          ) : stories.isError ? (
            <Text style={styles.error} accessibilityRole="alert">
              {t.stories.loadFailed}
            </Text>
          ) : data && data.stories.length === 0 ? (
            <Text style={styles.muted}>{t.stories.empty}</Text>
          ) : null}
        </View>
      }
      renderItem={({ item }) => (
        <StoryCard
          story={item}
          onChanged={(message) => {
            setStatus(message || null);
            void refresh();
          }}
        />
      )}
      ListFooterComponent={
        data ? (
          <View style={styles.footer}>
            {status ? (
              <Text style={styles.muted} accessibilityLiveRegion="polite">
                {status}
              </Text>
            ) : null}
            {data.can_add ? (
              <AddStory
                treeId={tree}
                onDone={() => {
                  setStatus(null);
                  void refresh();
                }}
              />
            ) : (
              <Text style={styles.muted}>
                {data.full && !data.stories.some((s) => s.mine)
                  ? t.stories.full
                  : t.stories.told}
              </Text>
            )}
          </View>
        ) : undefined
      }
    />
  );
}

function errorCode(error: unknown) {
  return error instanceof ApiRequestError ? error.code : undefined;
}

/** A pill to choose, the chosen one in the sun. */
function Pill({
  text,
  chosen,
  onPress,
}: {
  text: string;
  chosen: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: chosen }}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      style={[styles.pill, chosen && styles.pillChosen]}
    >
      <Text style={[styles.pillText, chosen && styles.pillTextChosen]}>
        {text}
      </Text>
    </Pressable>
  );
}

function AddStory({ treeId, onDone }: { treeId: string; onDone: () => void }) {
  const [template, setTemplate] = useState<StoryTemplate | null>(null);
  const [words, setWords] = useState<Record<string, string>>({});
  const [locating, setLocating] = useState(false);
  // The precise location, asked for only on "write from here".
  const here = useLocation(locating, Location.Accuracy.High);
  const add = useMutation({
    mutationFn: addStory,
    onSuccess: () => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setTemplate(null);
      setWords({});
      onDone();
    },
  });
  const choices = template ? templateChoices(t, template) : [];
  const ready =
    template !== null && choices.every((choice) => words[choice.slot]);

  // Send once a precise fix arrives. Worked out while rendering.
  if (
    locating &&
    template &&
    here.status === "found" &&
    here.accuracy !== null &&
    here.accuracy <= STORY_FIX_ACCURACY_M &&
    !add.isPending
  ) {
    setLocating(false);
    add.mutate({
      tree_id: treeId,
      template,
      words,
      location: here.point,
      accuracy_m: here.accuracy,
      located_at: new Date(here.timestamp).toISOString(),
    });
  }
  const failedToLocate =
    here.status === "denied" || here.status === "unavailable";
  if (locating && failedToLocate) setLocating(false);

  const error = failedToLocate
    ? t.stories.errors.location
    : add.error
      ? storyError(t, errorCode(add.error))
      : null;
  const busy = !ready || locating || add.isPending;

  return (
    <View style={styles.form}>
      <Text style={styles.label} accessibilityRole="header">
        {t.stories.add}
      </Text>
      <Text style={styles.muted}>{t.stories.choose}</Text>
      <View style={styles.column} accessibilityRole="radiogroup">
        {STORY_TEMPLATE_KEYS.map((key) => (
          <Pill
            key={key}
            text={storyText(t, key, {}) ?? key}
            chosen={template === key}
            onPress={() => {
              setTemplate(key);
              setWords({});
            }}
          />
        ))}
      </View>

      {choices.map((choice) => (
        <View
          key={choice.slot}
          style={styles.wrap}
          accessibilityRole="radiogroup"
        >
          {choice.words.map(({ word, text }) => (
            <Pill
              key={word}
              text={text}
              chosen={words[choice.slot] === word}
              onPress={() =>
                setWords((current) => ({ ...current, [choice.slot]: word }))
              }
            />
          ))}
        </View>
      ))}

      {template ? (
        <View style={styles.preview}>
          <Text style={styles.meta}>{t.stories.preview}</Text>
          <Text style={styles.body} accessibilityLiveRegion="polite">
            {storyText(t, template, words)}
          </Text>
        </View>
      ) : null}

      <Text style={styles.muted}>{t.stories.hereHint}</Text>
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        onPress={() => {
          add.reset();
          here.request();
          setLocating(true);
        }}
        style={[styles.primary, busy && styles.disabled]}
      >
        <Text style={styles.primaryText}>
          {add.isPending
            ? t.stories.sending
            : locating
              ? t.stories.locating
              : t.stories.locate}
        </Text>
      </Pressable>
    </View>
  );
}

function StoryCard({
  story,
  onChanged,
}: {
  story: Story;
  onChanged: (message: string) => void;
}) {
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<StoryReportReason>("wrong");
  const remove = useMutation({
    mutationFn: () => deleteStory(story.id),
    onSuccess: () => onChanged(t.stories.deleted),
    onError: () => onChanged(t.stories.errors.failed),
  });
  const helpful = useMutation({
    mutationFn: () => markHelpful(story.id, !story.marked),
    onSuccess: () => {
      void Haptics.selectionAsync();
      onChanged("");
    },
    onError: () => onChanged(t.stories.errors.failed),
  });
  const report = useMutation({
    mutationFn: () => reportStory(story.id, reason),
    onSuccess: () => {
      setReporting(false);
      onChanged(t.stories.reported);
    },
  });
  const text = storyText(t, story.template, story.words);
  if (!text) return null;
  const count =
    story.helpful > 0
      ? helpfulLine(t, story.helpful, LANG)
      : story.faded
        ? t.stories.faded
        : null;

  return (
    <View style={[styles.card, story.faded && styles.faded]}>
      <Text style={styles.body}>{text}</Text>
      <Text style={styles.meta}>
        {/* The username is English words: kept left to right. */}
        {t.stories.by} {"\u2066"}
        {story.username}
        {"\u2069"} · {storyDate(story.created_at, LANG)}
      </Text>
      {count ? <Text style={styles.meta}>{count}</Text> : null}
      {reporting ? (
        <View style={styles.report}>
          <Text style={styles.label} accessibilityRole="header">
            {t.stories.reportTitle}
          </Text>
          <View style={styles.column} accessibilityRole="radiogroup">
            {STORY_REPORT_REASONS.map((value) => (
              <Pill
                key={value}
                text={t.stories.reasons[value]}
                chosen={value === reason}
                onPress={() => setReason(value)}
              />
            ))}
          </View>
          {report.error ? (
            <Text style={styles.error} accessibilityRole="alert">
              {storyError(t, errorCode(report.error))}
            </Text>
          ) : null}
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setReporting(false)}
              style={styles.quiet}
            >
              <Text style={styles.quietText}>{t.stories.cancel}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={report.isPending}
              onPress={() => report.mutate()}
              style={[styles.primary, styles.grow]}
            >
              <Text style={styles.primaryText}>{t.stories.reportSend}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.actions}>
          {story.mine ? (
            <Pressable
              accessibilityRole="button"
              disabled={remove.isPending}
              hitSlop={8}
              onPress={() => remove.mutate()}
              style={styles.quiet}
            >
              <Text style={styles.quietText}>{t.stories.delete}</Text>
            </Pressable>
          ) : (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: story.marked }}
                disabled={helpful.isPending}
                hitSlop={8}
                onPress={() => helpful.mutate()}
                style={[styles.quiet, story.marked && styles.marked]}
              >
                <Text style={styles.quietText}>{t.stories.helpful}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => setReporting(true)}
                style={styles.quiet}
              >
                <Text style={styles.quietText}>{t.stories.report}</Text>
              </Pressable>
            </>
          )}
        </View>
      )}
    </View>
  );
}

// "left" is the start side: React Native swaps it in right-to-left.
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  center: {
    flex: 1,
    alignItems: "stretch",
    justifyContent: "center",
    gap: 16,
    padding: 24,
    backgroundColor: colors.paper,
  },
  content: { padding: 20, gap: 10 },
  header: { gap: 12, marginBottom: 8 },
  footer: { gap: 12, marginTop: 12 },
  tree: {
    color: colors.label,
    fontSize: 22,
    fontWeight: "600",
    textAlign: "left",
  },
  muted: { color: colors.secondaryLabel, fontSize: 15, textAlign: "left" },
  error: { color: colors.danger, fontSize: 15, textAlign: "left" },
  form: { gap: 10 },
  label: {
    color: colors.label,
    fontSize: 17,
    fontWeight: "600",
    textAlign: "left",
  },
  column: { gap: 8, alignItems: "flex-start" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pill: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.cell,
  },
  pillChosen: { backgroundColor: colors.sun, borderColor: colors.sun },
  pillText: { color: colors.label, fontSize: 15, textAlign: "left" },
  pillTextChosen: { color: colors.onSun, fontWeight: "600" },
  preview: {
    gap: 4,
    padding: 14,
    borderRadius: 10,
    backgroundColor: colors.sky,
  },
  primary: {
    minHeight: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    backgroundColor: colors.sun,
  },
  primaryText: { color: colors.onSun, fontSize: 17, fontWeight: "600" },
  disabled: { opacity: 0.5 },
  card: {
    gap: 6,
    padding: 14,
    borderRadius: 10,
    backgroundColor: colors.sky,
  },
  // Nobody found it helpful for a while: dimmed, last.
  faded: { opacity: 0.6 },
  body: {
    color: colors.onChip,
    fontSize: 16,
    fontWeight: "500",
    lineHeight: 23,
    textAlign: "left",
  },
  meta: { color: colors.onChip, opacity: 0.7, fontSize: 13, textAlign: "left" },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  quiet: {
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 18,
  },
  marked: { backgroundColor: colors.sun },
  quietText: { color: colors.onChip, fontSize: 15, fontWeight: "500" },
  report: { gap: 8, marginTop: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  grow: { flex: 1 },
});
