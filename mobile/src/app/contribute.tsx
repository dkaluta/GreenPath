import {
  boxAround,
  MATCH_RADIUS_M,
  MAX_PIN_MOVE_M,
  metresBetween,
  PHOTO_LICENCE,
  TREE_CONDITIONS,
  type ContributionKind,
  type TreeCondition,
} from "@shared/schemas/contribution";
import type { Point } from "@shared/schemas/report";
import type { Tree } from "@shared/schemas/tree";
import {
  demoIdentification,
  demoTree,
  demoTreeRecords,
  isDemoTree,
} from "@shared/demo";
import { useDemoMode } from "@client/features/demo/mode";
import { recogniseDemoTree } from "@client/features/demo/recognise";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "@/theme/type";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TreeCamera, type Shot } from "@/contribute/TreeCamera";
import {
  addReportPhoto,
  ApiRequestError,
  createContribution,
  discardUpload,
  getNearbyReports,
  getTrees,
  identifyTree,
  uploadPhoto,
  type UploadedPhoto,
} from "@/lib/api";
import { useHardwareBack } from "@/lib/useHardwareBack";
import { ensureAccount, useAccount } from "@/lib/auth";
import { fill, LANG, t } from "@/lib/i18n";
import { words } from "@/lib/words";
import { MapView, type LngLat, type MapMarker } from "@/map/MapView";
import { addReported } from "@/navigation/reported";
import { TreeBadge } from "@/components/Brand";
import { GlassButton } from "@/components/GlassButton";
import { awardLine } from "@client/features/points/words";
import type { Award } from "@shared/schemas/points";
import { VerifiedTree } from "@/contribute/VerifiedTree";
import { kindFor, type TreeKind } from "@client/features/collection/kinds";
import {
  alreadyLine,
  photosWords,
  reportsAround,
} from "@client/features/contributions/angles";
import { colors } from "@/theme/colors";

/*
 * "Report a tree" (דיווח על עץ), the phone's copy of the web's
 * client/pages/contribute/ContributePage.tsx: photograph a tree there and
 * then, put the pin where it stands, say whether it is a tree already in
 * יער עירוני דיגיטלי, and add what you know. Saved as pending verification
 * (POST /api/contributions); see docs/08-tree-contributions.markdown.
 *
 * Opened from the tree button on the home map, or by check.tsx for a tree
 * it cannot check (greenpath://check?tree=…): that tree is chosen for the
 * person when it is near.
 *
 * Four steps, each can be cancelled: the phone's own camera (never the
 * library; geotagged with a precise fix from within 30 s of the photo), the
 * place (the photo uploads meanwhile, with progress), the
 * details, and a thank-you.
 *
 * A tree someone already photographed says so on the place step; choosing
 * it adds the photo to that report as another angle (POST
 * /api/contributions/:id/photos), as on the web.
 */

type Step = "camera" | "place" | "details" | "done";

type Upload =
  | { state: "uploading"; progress: number }
  | { state: "done"; photo: UploadedPhoto }
  | { state: "failed" };

const NEW = "new";
const PIN = "pin";
/** A choice that is a report someone already sent: "report:<id>". */
const REPORT = "report:";

export default function ContributeScreen() {
  const params = useLocalSearchParams<{ tree?: string }>();
  const preset = typeof params.tree === "string" ? params.tree : null;
  // Demo mode's made-up tree, chosen on the map (shared/demo.ts).
  const demo = useDemoMode();
  const presetDemo = demo && isDemoTree(preset) ? preset : null;
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // A demo tree is never sent, so it needs no account.
  const { failed, retry } = useAccount({ enabled: !presetDemo });
  const queryClient = useQueryClient();

  const [step, setStep] = useState<Step>("camera");
  const [shot, setShot] = useState<Shot | null>(null);
  const [pin, setPin] = useState<Point | null>(null);
  const [choice, setChoice] = useState<string | null>(null);
  const [kind, setKind] = useState<"confirm" | "update">("confirm");
  const [species, setSpecies] = useState("");
  const [condition, setCondition] = useState<TreeCondition | null>(null);
  const [comment, setComment] = useState("");
  const [upload, setUpload] = useState<Upload | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** From pressing send until the server answers, upload wait included. */
  const [sending, setSending] = useState(false);
  /** Demo mode: Claude is looking at the photo, and which tree it found. */
  const [recognising, setRecognising] = useState(false);
  const [demoFound, setDemoFound] = useState<string | null>(null);
  /** Photos of the tree now, when the photo went to a report as an angle. */
  const [doneAngle, setDoneAngle] = useState<number | null>(null);
  /** What the report earned, for the thanks. */
  const [award, setAward] = useState<Award | null>(null);

  const uploading = useRef<{
    controller: AbortController;
    done: Promise<UploadedPhoto>;
  } | null>(null);

  // Stop any upload when leaving the screen.
  useEffect(() => () => uploading.current?.controller.abort(), []);

  function startUpload(uri: string) {
    uploading.current?.controller.abort();
    const controller = new AbortController();
    setUpload({ state: "uploading", progress: 0 });
    // A quick shutter can come before the temporary account.
    const done = ensureAccount().then(() =>
      uploadPhoto(
        uri,
        (progress) => {
          if (!controller.signal.aborted)
            setUpload({ state: "uploading", progress });
        },
        controller.signal,
      ),
    );
    uploading.current = { controller, done };
    done.then(
      (photo) => {
        if (!controller.signal.aborted) setUpload({ state: "done", photo });
      },
      () => {
        if (!controller.signal.aborted) setUpload({ state: "failed" });
      },
    );
  }

  function captured(next: Shot) {
    setShot(next);
    setPin(next.photoLocation);
    setChoice(presetDemo);
    setError(null);
    setStep("place");
    startUpload(next.uri);
    if (demo) void recogniseDemo(next);
  }

  /**
   * Demo mode: Claude looks for a plastic chair or a Christmas tree, and
   * what it finds is chosen, unless a real tree was meanwhile. Without an
   * answer the tree tapped on the map stays chosen.
   */
  async function recogniseDemo(next: Shot) {
    const current = uploading.current;
    if (!current) return;
    setDemoFound(null);
    setRecognising(true);
    const photo = await current.done.catch(() => null);
    const found = photo
      ? await recogniseDemoTree(
          identifyTree,
          {
            path: photo.path,
            location: next.photoLocation,
            accuracyM: next.accuracyM,
          },
          presetDemo,
        )
      : null;
    // Another photo was taken, or this one was sent, or thrown away.
    if (uploading.current !== current) return;
    setRecognising(false);
    if (!found) return;
    setDemoFound(found);
    setChoice((was) => (was === null || isDemoTree(was) ? found : was));
  }

  /** Stops the photo's upload, and deletes the copy if it got there. */
  function dropUpload() {
    const current = uploading.current;
    uploading.current = null;
    setRecognising(false);
    if (!current) return;
    current.controller.abort();
    current.done.then(
      (photo) => discardUpload(photo.path),
      () => undefined,
    );
  }

  function cancel() {
    dropUpload();
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  function retake() {
    dropUpload();
    setUpload(null);
    setShot(null);
    setStep("camera");
  }

  // Once a photo is taken, back is the camera again.
  useHardwareBack(step === "place" || step === "details", retake);

  // The יע"ד trees near the pin, nearest first.
  const box = pin ? boxAround(pin, MATCH_RADIUS_M) : null;
  const trees = useQuery({
    queryKey: ["trees", box],
    queryFn: ({ signal }) => getTrees(box!, signal),
    enabled: box !== null && (step === "place" || step === "details"),
    staleTime: 10 * 60 * 1000,
  });
  const nearby = useMemo(() => {
    if (!pin || !trees.data) return [];
    // Demo mode adds its made-up trees here, and first the one chosen on the
    // map or found in the photo, wherever the phone is.
    const first = (id: string) => id === presetDemo || id === demoFound;
    const all = demo
      ? [...trees.data.trees, ...demoTreeRecords()]
      : trees.data.trees;
    return all
      .map((tree) => ({ tree, distance: metresBetween(tree, pin) }))
      .filter((near) => near.distance <= MATCH_RADIUS_M || first(near.tree.id))
      .sort(
        (a, b) =>
          Number(first(b.tree.id)) - Number(first(a.tree.id)) ||
          a.distance - b.distance,
      )
      .slice(0, 5);
  }, [pin, trees.data, demo, presetDemo, demoFound]);
  // The tree the walk asked about, when it is near the pin.
  const picked =
    choice ??
    (preset && nearby.some((near) => near.tree.id === preset) ? preset : null);
  const chosen: Tree | null =
    nearby.find((near) => near.tree.id === picked)?.tree ?? null;
  // No trees around: it can only be a new one.
  const effectiveChoice =
    picked ?? (trees.isSuccess && nearby.length === 0 ? NEW : null);

  // Reports near the pin, for another angle of a tree already photographed.
  // Never in demo mode, where they would only get in the way.
  const reports = useQuery({
    queryKey: ["contributions", "near", pin],
    queryFn: ({ signal }) => getNearbyReports(pin!, signal),
    enabled: !demo && pin !== null && (step === "place" || step === "details"),
    staleTime: 60 * 1000,
  });
  const around = useMemo(
    () =>
      reportsAround(
        nearby.map((near) => near.tree.id),
        reports.data?.contributions ?? [],
      ),
    [nearby, reports.data],
  );
  /** The report the photo goes to as another angle, if it does. */
  const angleReport = picked?.startsWith(REPORT)
    ? (around.newTrees.find((r) => REPORT + r.id === picked) ?? null)
    : picked
      ? (() => {
          const report = around.byTree.get(picked);
          return report?.can_add ? report : null;
        })()
      : null;

  const markers = useMemo<MapMarker[]>(() => {
    const list: MapMarker[] = nearby.map(({ tree }) => ({
      id: tree.id,
      position: [tree.lng, tree.lat],
      kind: tree.id === picked ? "task" : "tree",
    }));
    for (const report of around.newTrees)
      list.push({
        id: REPORT + report.id,
        position: [report.lng, report.lat],
        kind: REPORT + report.id === picked ? "task" : "tree",
      });
    if (pin)
      list.push({ id: PIN, position: [pin.lng, pin.lat], kind: "destination" });
    return list;
  }, [nearby, around.newTrees, pin, picked]);

  const fit = useMemo(
    (): LngLat[] =>
      shot
        ? [
            [shot.photoLocation.lng, shot.photoLocation.lat],
            ...nearby.map(({ tree }): LngLat => [tree.lng, tree.lat]),
          ]
        : [],
    // Fit once per photo and set of trees, not when the pin moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shot, trees.data],
  );

  function movePin([lng, lat]: LngLat) {
    if (!shot || step !== "place") return;
    const point = { lat, lng };
    if (metresBetween(point, shot.photoLocation) > MAX_PIN_MOVE_M) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError(t.contribute.place.tooFar);
      return;
    }
    void Haptics.selectionAsync();
    setError(null);
    setPin(point);
    setChoice(null);
  }

  async function send() {
    if (!shot || !pin || !effectiveChoice) return;
    const demoChoice = isDemoTree(effectiveChoice);
    if (!demoChoice && !uploading.current) startUpload(shot.uri);
    const pending = uploading.current;
    if (!demoChoice && !pending) return;
    setError(null);
    setSending(true);
    let photo: UploadedPhoto;
    try {
      // A demo tree's report is answered on the phone, and the photo Claude
      // looked at is deleted.
      photo =
        demoChoice || !pending
          ? { path: "demo", url: null }
          : await pending.done;
      if (demoChoice) dropUpload();
    } catch {
      setSending(false);
      setError(t.contribute.errors.upload);
      return;
    }
    const contributionKind: ContributionKind =
      effectiveChoice === NEW ? "new" : kind;
    const treeId = effectiveChoice === NEW ? null : effectiveChoice;
    try {
      const saved = await createContribution({
        kind: contributionKind,
        tree_id: treeId,
        location: pin,
        photo_path: photo.path,
        photo_location: shot.photoLocation,
        photo_accuracy_m: shot.accuracyM,
        captured_at: shot.capturedAt,
        species: contributionKind === "confirm" ? null : species,
        condition,
        comment,
        // The line beside the send button says so.
        photo_licence: PHOTO_LICENCE,
      });
      setAward(saved.award ?? null);
      if (!demoChoice) {
        if (treeId) addReported(treeId);
        if (preset) addReported(preset);
        void queryClient.invalidateQueries({ queryKey: ["collection"] });
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setStep("done");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  /** Adds the photo to a report someone already sent, as another angle. */
  async function sendAngle(report: { id: string }) {
    if (!shot) return;
    if (!uploading.current) startUpload(shot.uri);
    const pending = uploading.current;
    if (!pending) return;
    setError(null);
    setSending(true);
    try {
      const photo = await pending.done.catch(() => {
        throw new Error("upload");
      });
      const added = await addReportPhoto(report.id, {
        photo_path: photo.path,
        photo_location: shot.photoLocation,
        photo_accuracy_m: shot.accuracyM,
        captured_at: shot.capturedAt,
        photo_licence: PHOTO_LICENCE,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setDoneAngle(added.photos);
      setStep("done");
    } catch (err) {
      setError(
        err instanceof Error && err.message === "upload"
          ? t.contribute.errors.upload
          : errorMessage(err),
      );
    } finally {
      setSending(false);
    }
  }

  // What the photo shows. Only demo trees say, for now: real reports are
  // recognised on the server after saving.
  const identified = demoIdentification(effectiveChoice);
  const identifiedCard = identified ? (
    <View style={styles.identified} accessibilityRole="summary">
      <Text style={styles.muted}>{t.contribute.identified}</Text>
      <Text style={styles.identifiedName}>
        {LANG === "he" ? identified.he : identified.la}
      </Text>
      {LANG === "he" ? (
        <Text style={[styles.muted, styles.latin]}>{identified.la}</Text>
      ) : null}
    </View>
  ) : null;

  // Demo mode, while Claude looks and once it has found one.
  const recognised = recognising ? (
    <View style={styles.row}>
      <ActivityIndicator />
      <Text style={styles.muted}>{t.verify.checking.title}</Text>
    </View>
  ) : demoFound && demoFound === effectiveChoice ? (
    identifiedCard
  ) : null;

  if (failed) {
    return (
      <View style={[styles.noConnection, { paddingTop: insets.top + 24 }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <TreeBadge size="large" />
        <Text style={styles.heading}>{t.verify.noConnection}</Text>
        <Button label={t.collection.retry} onPress={retry} />
        <Button label={t.contribute.cancel} variant="ghost" onPress={cancel} />
      </View>
    );
  }

  if (step === "camera") {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <TreeCamera
          onCapture={captured}
          onCancel={cancel}
          demoAt={demoPlace(presetDemo)}
        />
      </>
    );
  }

  // The kind of tree reported, for the yellow tree it settles on.
  const reportedKind: TreeKind = chosen
    ? kindFor({
        latin: chosen.species_en,
        genus: chosen.genus,
        hebrew: chosen.species_he,
      })
    : kindFor({ latin: species, hebrew: species });

  // Saved: the photo darkened under the tree, then the thanks.
  if (step === "done") {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <VerifiedTree photo={shot?.uri ?? null} kind={reportedKind}>
          <Text style={styles.doneTitle} accessibilityRole="header">
            {doneAngle !== null
              ? t.contribute.angle.doneTitle
              : t.contribute.done.title}
          </Text>
          {doneAngle !== null ? (
            <>
              <Text style={styles.doneStatus}>{t.contribute.done.status}</Text>
              <Text style={styles.doneText}>
                {fill(t.contribute.angle.doneBody, {
                  photos: photosWords(doneAngle, LANG, t),
                })}
              </Text>
            </>
          ) : identified ? (
            <>
              <Text style={styles.doneText}>
                {`${t.contribute.identified}: ${LANG === "he" ? identified.he : identified.la}`}
              </Text>
              <Text style={styles.doneText}>{t.contribute.demoSaved}</Text>
            </>
          ) : (
            <>
              <Text style={styles.doneStatus}>{t.contribute.done.status}</Text>
              <Text style={styles.doneText}>
                {awardLine(award, LANG, t) ?? t.contribute.done.body}
              </Text>
            </>
          )}
          <GlassButton
            tone="sun"
            label={t.contribute.done.back}
            onPress={cancel}
            style={styles.doneButton}
          />
        </VerifiedTree>
      </>
    );
  }

  const photoCard = shot ? (
    <View style={styles.photoRow}>
      <View>
        <Image
          source={{ uri: shot.uri }}
          style={styles.photo}
          accessibilityLabel={t.contribute.photoAlt}
        />
        {/* Delete this photo: back to the camera for another. */}
        <Pressable
          onPress={retake}
          accessibilityRole="button"
          accessibilityLabel={t.contribute.deletePhoto}
          hitSlop={8}
          style={styles.deletePhoto}
        >
          <SymbolView
            name="trash.fill"
            size={14}
            tintColor={colors.onTint}
            style={styles.deleteIcon}
          />
        </Pressable>
      </View>
      <UploadStatus
        upload={identified ? null : upload}
        onRetry={() => startUpload(shot.uri)}
      />
    </View>
  ) : null;

  const errorLine = error ? (
    <Text style={styles.error} accessibilityRole="alert">
      {error}
    </Text>
  ) : null;

  let body: ReactNode;
  if (step === "place") {
    body = (
      <>
        {photoCard}
        {recognised}
        <Text style={styles.muted}>{t.contribute.place.hint}</Text>
        {trees.isPending ? (
          <View style={styles.row}>
            <ActivityIndicator />
            <Text style={styles.muted}>{t.contribute.place.searching}</Text>
          </View>
        ) : nearby.length === 0 ? (
          <Text style={styles.muted}>{t.contribute.place.none}</Text>
        ) : (
          <View style={styles.group} accessibilityRole="radiogroup">
            <Text style={styles.legend}>{t.contribute.place.nearby}</Text>
            {nearby.map(({ tree, distance }) => {
              const report = around.byTree.get(tree.id);
              const away = fill(t.contribute.place.away, {
                distance: words.formatDistance(Math.round(distance)),
              });
              return (
                <Choice
                  key={tree.id}
                  selected={picked === tree.id}
                  onPress={() => setChoice(tree.id)}
                  label={treeName(tree)}
                  detail={
                    report ? `${away} · ${alreadyLine(report, LANG, t)}` : away
                  }
                />
              );
            })}
            {around.newTrees.map((report) => (
              <Choice
                key={report.id}
                selected={picked === REPORT + report.id}
                onPress={() => setChoice(REPORT + report.id)}
                label={fill(t.contribute.angle.newReported, {
                  species: report.species ?? t.contribute.angle.unknown,
                })}
                detail={`${fill(t.contribute.place.away, {
                  distance: words.formatDistance(
                    Math.round(metresBetween(report, pin!)),
                  ),
                })} · ${alreadyLine(report, LANG, t)}`}
              />
            ))}
            <Choice
              selected={picked === NEW}
              onPress={() => setChoice(NEW)}
              label={t.contribute.place.newTree}
            />
          </View>
        )}
        {angleReport ? (
          <Text style={styles.muted}>
            {angleReport.confidence !== null
              ? `${t.contribute.angle.hint} ${fill(t.contribute.angle.confidence, { percent: percent.format(angleReport.confidence) })}`
              : t.contribute.angle.hint}
          </Text>
        ) : null}
        {errorLine}
        <View style={styles.actions}>
          {angleReport ? (
            <Button
              label={t.contribute.angle.add}
              busy={sending}
              disabled={
                sending || upload?.state === "failed" || !angleReport.can_add
              }
              onPress={() => void sendAngle(angleReport)}
            />
          ) : (
            <Button
              label={t.contribute.next}
              disabled={!effectiveChoice || Boolean(picked?.startsWith(REPORT))}
              onPress={() => {
                setError(null);
                setStep("details");
              }}
            />
          )}
          <Button
            label={t.contribute.place.retake}
            variant="secondary"
            onPress={retake}
          />
          <Button
            label={t.contribute.cancel}
            variant="ghost"
            onPress={cancel}
          />
        </View>
      </>
    );
  } else {
    const isNew = effectiveChoice === NEW;
    const askSpecies = isNew || kind === "update";
    const datasetSpecies = chosen ? treeName(chosen) : null;
    body = (
      <>
        {photoCard}
        {identifiedCard}
        {chosen ? (
          <View style={styles.group} accessibilityRole="radiogroup">
            <Text style={styles.legend}>{datasetSpecies}</Text>
            <Choice
              selected={kind === "confirm"}
              onPress={() => setKind("confirm")}
              label={t.contribute.details.confirm}
            />
            <Choice
              selected={kind === "update"}
              onPress={() => setKind("update")}
              label={t.contribute.details.update}
            />
          </View>
        ) : null}

        {askSpecies ? (
          <View style={styles.group}>
            <Text style={styles.legend}>{t.contribute.details.species}</Text>
            <TextInput
              value={species}
              onChangeText={setSpecies}
              maxLength={200}
              style={styles.input}
              accessibilityLabel={t.contribute.details.species}
              placeholder={
                datasetSpecies
                  ? fill(t.contribute.details.speciesInDataset, {
                      species: datasetSpecies,
                    })
                  : t.contribute.details.optional
              }
              placeholderTextColor={colors.tertiaryLabel}
            />
          </View>
        ) : null}

        <View style={styles.group} accessibilityRole="radiogroup">
          <Text style={styles.legend}>
            {t.contribute.details.condition}{" "}
            <Text style={styles.muted}>({t.contribute.details.optional})</Text>
          </Text>
          {TREE_CONDITIONS.map((value) => (
            <Choice
              key={value}
              selected={condition === value}
              onPress={() => setCondition(condition === value ? null : value)}
              label={t.contribute.details.conditions[value]}
            />
          ))}
        </View>

        <View style={styles.group}>
          <Text style={styles.legend}>{t.contribute.details.comment}</Text>
          <TextInput
            value={comment}
            onChangeText={setComment}
            maxLength={1000}
            multiline
            style={[styles.input, styles.comment]}
            accessibilityLabel={t.contribute.details.comment}
            placeholder={t.contribute.details.optional}
            placeholderTextColor={colors.tertiaryLabel}
          />
        </View>

        {sending ? (
          <Text style={styles.muted}>{t.contribute.progress.saving}</Text>
        ) : null}
        {errorLine}
        <Text style={styles.licence}>{t.contribute.licence}</Text>
        <View style={styles.actions}>
          <Button
            label={t.contribute.send}
            busy={sending}
            disabled={sending || (upload?.state === "failed" && !identified)}
            onPress={() => void send()}
          />
          <Button
            label={t.nav.back}
            variant="secondary"
            disabled={sending}
            onPress={() => setStep("place")}
          />
          <Button
            label={t.contribute.cancel}
            variant="ghost"
            onPress={cancel}
          />
        </View>
      </>
    );
  }

  const mapHeight = Math.round(height * 0.38);
  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ height: mapHeight }}>
        <MapView
          markers={markers}
          fit={fit}
          padding={{ top: insets.top, bottom: 24 }}
          onPress={movePin}
          onMarkerPress={(id) => {
            if (step === "place" && id !== PIN) {
              void Haptics.selectionAsync();
              setChoice(id);
            }
          }}
        />
      </View>
      <KeyboardAvoidingView behavior="padding" style={styles.sheetWrap}>
        <ScrollView
          style={styles.sheet}
          contentContainerStyle={[
            styles.sheetContent,
            { paddingBottom: insets.bottom + 24 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.title} accessibilityRole="header">
            {t.contribute.title}
          </Text>
          {body}
        </ScrollView>
      </KeyboardAvoidingView>
      {/* Saving: the photo darkened, the yellow tree changing kind. */}
      {sending ? (
        <View style={StyleSheet.absoluteFill}>
          <VerifiedTree
            photo={shot?.uri ?? null}
            kind={null}
            status={t.contribute.progress.verifying}
          />
        </View>
      ) : null}
    </View>
  );
}

/** The photo's upload: a progress bar, then nothing, or a retry. */
function UploadStatus({
  upload,
  onRetry,
}: {
  upload: Upload | null;
  onRetry: () => void;
}) {
  if (!upload || upload.state === "done") return <View style={styles.flex} />;
  if (upload.state === "failed") {
    return (
      <View style={[styles.flex, styles.uploadBox]}>
        <Text style={styles.error} accessibilityRole="alert">
          {t.contribute.errors.upload}
        </Text>
        <Button
          label={t.contribute.retry}
          variant="secondary"
          onPress={onRetry}
        />
      </View>
    );
  }
  return (
    <View style={[styles.flex, styles.uploadBox]}>
      <View
        style={styles.track}
        accessibilityRole="progressbar"
        accessibilityLabel={t.contribute.progress.label}
        accessibilityValue={{
          min: 0,
          max: 100,
          now: Math.round(upload.progress * 100),
        }}
      >
        <View
          style={[
            styles.bar,
            { width: `${Math.round(upload.progress * 100)}%` },
          ]}
        />
      </View>
      <Text style={styles.muted}>
        {fill(t.contribute.progress.uploading, {
          percent: percent.format(upload.progress),
        })}
      </Text>
    </View>
  );
}

function Choice({
  selected,
  onPress,
  label,
  detail,
}: {
  selected: boolean;
  onPress: () => void;
  label: string;
  detail?: string;
}) {
  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={[styles.choice, selected && styles.choiceOn]}
    >
      <SymbolView
        name={selected ? "checkmark.circle.fill" : "circle"}
        size={22}
        tintColor={selected ? colors.tint : colors.tertiaryLabel}
      />
      <Text style={styles.choiceLabel}>{label}</Text>
      {detail ? <Text style={styles.muted}>{detail}</Text> : null}
    </Pressable>
  );
}

function Button({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  busy = false,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "ghost";
  disabled?: boolean;
  busy?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled, busy }}
      style={({ pressed }) => [
        styles.button,
        variant === "primary" && styles.primary,
        variant === "secondary" && styles.secondary,
        (disabled || pressed) && styles.dim,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={colors.onTint} />
      ) : (
        <Text
          style={[
            styles.buttonLabel,
            variant === "primary" && { color: colors.onTint },
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const percent = new Intl.NumberFormat(LANG, {
  style: "percent",
  maximumFractionDigits: 0,
});

/** The tree's species in the app's language, else its genus. */
function treeName(tree: Tree) {
  const name =
    LANG === "he"
      ? (tree.species_he ?? tree.species_en)
      : (tree.species_en ?? tree.species_he);
  return name ?? tree.genus ?? t.contribute.place.unknownSpecies;
}

function errorMessage(err: unknown) {
  if (err instanceof ApiRequestError) {
    if (err.code === "already_reported")
      return t.contribute.errors.alreadyReported;
    if (err.code === "stale_photo") return t.contribute.errors.stale;
    if (err.code === "unknown_tree") return t.contribute.errors.unknownTree;
    if (err.code === "too_far") return t.contribute.errors.tooFar;
    if (err.code === "enough_photos") return t.contribute.errors.enoughPhotos;
    if (err.code === "already_added") return t.contribute.errors.alreadyAdded;
  }
  return t.contribute.errors.failed;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.groupedBackground },
  flex: { flex: 1 },
  sheetWrap: { flex: 1 },
  sheet: {
    flex: 1,
    marginTop: -20,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: colors.groupedBackground,
  },
  sheetContent: { padding: 20, gap: 16 },
  title: {
    color: colors.label,
    fontSize: 22,
    fontWeight: "700",
    textAlign: "left",
  },
  heading: {
    color: colors.label,
    fontSize: 22,
    fontWeight: "700",
    textAlign: "center",
  },
  muted: { color: colors.secondaryLabel, fontSize: 15, textAlign: "left" },
  licence: { color: colors.secondaryLabel, fontSize: 13, textAlign: "left" },
  error: {
    color: colors.danger,
    fontSize: 15,
    fontWeight: "600",
    textAlign: "left",
  },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  photoRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  photo: { width: 72, height: 96, borderRadius: 12 },
  deletePhoto: {
    position: "absolute",
    top: -8,
    right: -8,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.tint,
  },
  deleteIcon: { width: 14, height: 14 },
  uploadBox: { gap: 8 },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.fill,
    overflow: "hidden",
  },
  bar: { height: 6, backgroundColor: colors.leaf },
  group: {
    backgroundColor: colors.cell,
    borderRadius: 16,
    borderCurve: "continuous",
    paddingVertical: 4,
    overflow: "hidden",
  },
  legend: {
    color: colors.secondaryLabel,
    fontSize: 13,
    fontWeight: "600",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
    textAlign: "left",
  },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  choiceOn: { backgroundColor: colors.fill },
  choiceLabel: {
    flex: 1,
    color: colors.label,
    fontSize: 17,
    textAlign: "left",
  },
  input: {
    color: colors.label,
    fontSize: 17,
    paddingHorizontal: 16,
    paddingVertical: 12,
    // Text from people can be in any script; the field follows it.
    writingDirection: "auto",
    textAlign: "left",
  },
  comment: { minHeight: 88, textAlignVertical: "top" },
  actions: { gap: 10 },
  button: {
    minHeight: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  primary: { backgroundColor: colors.tint },
  secondary: { backgroundColor: colors.fill },
  dim: { opacity: 0.5 },
  buttonLabel: { color: colors.tint, fontSize: 17, fontWeight: "600" },
  identified: {
    alignSelf: "stretch",
    alignItems: "center",
    gap: 2,
    padding: 12,
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: colors.groupedBackground,
  },
  doneTitle: {
    color: "#ffffff",
    fontSize: 28,
    fontWeight: "700",
    textAlign: "center",
  },
  doneStatus: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "600",
    textAlign: "center",
  },
  doneText: {
    color: "rgba(255, 255, 255, 0.8)",
    fontSize: 15,
    textAlign: "center",
  },
  doneButton: { alignSelf: "stretch", marginTop: 12 },
  identifiedName: { color: colors.label, fontSize: 20, fontWeight: "700" },
  latin: { fontStyle: "italic" },
  // The route's yellow, behind the brown, as the waiting trees are drawn.
  noConnection: {
    flex: 1,
    alignItems: "center",
    padding: 24,
    gap: 16,
    backgroundColor: colors.groupedBackground,
  },
});

/** Where demo mode's tree stands, for its photo: none for a real tree. */
function demoPlace(id: string | null) {
  const tree = demoTree(id);
  return tree ? { lat: tree.lat, lng: tree.lng } : null;
}
