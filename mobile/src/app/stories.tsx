import {
  draftNotes,
  storyDate,
  storyError,
} from "@client/features/stories/words";
import {
  STORY_MAX_LENGTH,
  STORY_REPORT_REASONS,
  type Story,
  type StoryReportReason,
} from "@shared/schemas/story";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import {
  addStory,
  ApiRequestError,
  deleteStory,
  getStories,
  reportStory,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { LANG, t } from "@/lib/i18n";
import { Text } from "@/theme/type";
import { colors } from "@/theme/colors";

/**
 * Tree stories (mid-course review), on the iPhone and Android alike: the
 * short notes about one tree, each with its writer's pseudonymous username
 * and the day, newest first; a box to add one's own (one per tree); and a
 * way to report someone else's note or delete one's own. Opened from a
 * tapped tree's card on the map (map/MapView.tsx) as a modal. The words
 * and the checks while typing are the web's (client/features/stories/).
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

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <FlatList
        data={stories.data?.stories ?? []}
        keyExtractor={(story) => story.id}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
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
            ) : stories.data.can_add ? (
              <AddStory
                treeId={tree}
                onDone={() => {
                  setStatus(null);
                  void refresh();
                }}
              />
            ) : (
              <Text style={styles.muted}>{t.stories.told}</Text>
            )}
            {status ? (
              <Text style={styles.muted} accessibilityLiveRegion="polite">
                {status}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          stories.data ? (
            <Text style={styles.muted}>{t.stories.empty}</Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <StoryCard
            story={item}
            onChanged={(message) => {
              setStatus(message);
              void refresh();
            }}
          />
        )}
      />
    </KeyboardAvoidingView>
  );
}

function errorCode(error: unknown) {
  return error instanceof ApiRequestError ? error.code : undefined;
}

function AddStory({ treeId, onDone }: { treeId: string; onDone: () => void }) {
  const [draft, setDraft] = useState("");
  const add = useMutation({
    mutationFn: (body: string) => addStory(treeId, body),
    onSuccess: () => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setDraft("");
      onDone();
    },
  });
  const notes = draftNotes(t, draft, LANG);
  const error =
    notes.problem ?? (add.error ? storyError(t, errorCode(add.error)) : null);

  return (
    <View style={styles.form}>
      <Text style={styles.label}>{t.stories.label}</Text>
      <Text style={styles.muted}>{t.stories.hint}</Text>
      <TextInput
        style={styles.input}
        value={draft}
        onChangeText={setDraft}
        placeholder={t.stories.placeholder}
        placeholderTextColor={colors.tertiaryLabel}
        multiline
        maxLength={STORY_MAX_LENGTH + 20}
        accessibilityLabel={t.stories.label}
        accessibilityHint={t.stories.hint}
      />
      <Text
        style={notes.tooLong ? styles.over : styles.muted}
        accessibilityLiveRegion="polite"
      >
        {notes.left}
      </Text>
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !notes.ready || add.isPending }}
        disabled={!notes.ready || add.isPending}
        onPress={() => add.mutate(draft.trim())}
        style={[
          styles.primary,
          (!notes.ready || add.isPending) && styles.disabled,
        ]}
      >
        <Text style={styles.primaryText}>
          {add.isPending ? t.stories.sending : t.stories.send}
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
  const [reason, setReason] = useState<StoryReportReason>("rude");
  const remove = useMutation({
    mutationFn: () => deleteStory(story.id),
    onSuccess: () => onChanged(t.stories.deleted),
    onError: () => onChanged(t.stories.errors.failed),
  });
  const report = useMutation({
    mutationFn: () => reportStory(story.id, reason),
    onSuccess: () => {
      setReporting(false);
      onChanged(t.stories.reported);
    },
  });

  return (
    <View style={styles.card}>
      <Text style={styles.body}>{story.body}</Text>
      <Text style={styles.meta}>
        {/* The username is English words: kept left to right. */}
        {t.stories.by} {"\u2066"}
        {story.username}
        {"\u2069"} · {storyDate(story.created_at, LANG)}
      </Text>
      {reporting ? (
        <View style={styles.report}>
          <Text style={styles.label} accessibilityRole="header">
            {t.stories.reportTitle}
          </Text>
          <View accessibilityRole="radiogroup">
            {STORY_REPORT_REASONS.map((value) => (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ checked: value === reason }}
                onPress={() => setReason(value)}
                style={styles.reason}
              >
                <View
                  style={[styles.dot, value === reason && styles.dotChosen]}
                />
                <Text style={styles.reasonText}>
                  {t.stories.reasons[value]}
                </Text>
              </Pressable>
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
              <Text style={styles.quietText}>{t.stories.reportCancel}</Text>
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
          <Pressable
            accessibilityRole="button"
            disabled={remove.isPending}
            hitSlop={8}
            onPress={() => (story.mine ? remove.mutate() : setReporting(true))}
            style={styles.quiet}
          >
            <Text style={styles.quietText}>
              {story.mine ? t.stories.delete : t.stories.report}
            </Text>
          </Pressable>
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
  tree: {
    color: colors.label,
    fontSize: 22,
    fontWeight: "600",
    textAlign: "left",
  },
  muted: { color: colors.secondaryLabel, fontSize: 15, textAlign: "left" },
  error: { color: colors.danger, fontSize: 15, textAlign: "left" },
  over: { color: colors.danger, fontSize: 15, textAlign: "left" },
  form: { gap: 8 },
  label: {
    color: colors.label,
    fontSize: 16,
    fontWeight: "600",
    textAlign: "left",
  },
  input: {
    minHeight: 110,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.cell,
    color: colors.label,
    fontSize: 16,
    textAlign: "left",
    textAlignVertical: "top",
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
  body: {
    color: colors.onChip,
    fontSize: 16,
    lineHeight: 23,
    textAlign: "left",
  },
  meta: { color: colors.onChip, opacity: 0.7, fontSize: 13, textAlign: "left" },
  actions: { flexDirection: "row", justifyContent: "flex-end" },
  quiet: { minHeight: 36, justifyContent: "center", paddingHorizontal: 8 },
  quietText: { color: colors.onChip, fontSize: 15, fontWeight: "500" },
  report: { gap: 8, marginTop: 4 },
  reason: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 40,
  },
  reasonText: { color: colors.onChip, fontSize: 15, textAlign: "left" },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.onChip,
  },
  dotChosen: { backgroundColor: colors.onChip },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  grow: { flex: 1 },
});
