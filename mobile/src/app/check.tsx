import { kindFor } from "@client/features/collection/kinds";
import { identifiedTree } from "@client/features/verifications/candidates";
import {
  FOUND_MS,
  FOUND_STILL_MS,
} from "@client/features/verifications/collect";
import { rankFor } from "@client/features/collection/progress";
import {
  phoneFields,
  type StopTree,
} from "@client/features/verifications/flow";
import { recordTree } from "@client/features/walks/session";
import { isDemoMode } from "@client/features/demo/mode";
import { isDemoTree } from "@shared/demo";
import type { VerificationAnswer } from "@shared/schemas/verification";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { grownBy } from "@/check/grown";
import { LevelUp, type Grown } from "@/check/LevelUp";
import { Match, type MatchAnswer } from "@/check/Match";
import { PaneButton, QuietButton } from "@/check/PaneButton";
import { Thanks, type Checked } from "@/check/Thanks";
import { boxOf, stopTree } from "@/check/tree";
import { TreeBadge } from "@/components/Brand";
import { TreeCamera, type Shot } from "@/contribute/TreeCamera";
import { VerifiedTree } from "@/contribute/VerifiedTree";
import {
  createVerification,
  discardUpload,
  getCollection,
  getTrees,
  identifyTree,
  uploadPhoto,
  type UploadedPhoto,
} from "@/lib/api";
import { ensureAccount, useAccount } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { useHardwareBack } from "@/lib/useHardwareBack";
import { addReported } from "@/navigation/reported";
import { paneColors } from "@/theme/colors";
import { Text } from "@/theme/type";

/*
 * Checking a tree the app asked about, the web's /navigate/capture,
 * /navigate/checking and /navigate/match in one screen over the map or the
 * walk, which goes on under it: the phone's camera, the photo darkened while
 * it is identified, "is it this tree?", and the thanks, the first place
 * that says whether the tree is rare and what it was worth. When the check
 * moved the person up a stage, the level-up screen last.
 *
 * Opened with the tree's id, from the home map, the walk's prompt, or the
 * Live Activity (greenpath://check?tree=…). Reporting a tree nobody asked
 * about, and demo mode's made-up trees, stay in ./contribute.tsx.
 */

/** The least time before the yellow tree settles, however quick the answer. */
const SETTLE_MS = 1800;
/** The longest wait for recognition; the comparison opens without it. */
const MAX_WAIT_MS = 10_000;

const wait = (ms: number) =>
  new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));

type Step =
  | { at: "camera" }
  /** Sending the photo and asking what it shows; `tree` once it settled. */
  | { at: "checking"; shot: Shot; tree: StopTree | null; failed: boolean }
  | { at: "match"; shot: Shot; tree: StopTree; photo: UploadedPhoto }
  | { at: "thanks"; checked: Checked; grown: Grown | null }
  | { at: "level"; grown: Grown };

export default function CheckScreen() {
  const { tree } = useLocalSearchParams<{ tree?: string }>();
  // Not a tree of the data: it can only be reported.
  if (typeof tree !== "string" || isDemoTree(tree) || !stopTree(tree, []))
    return (
      <Redirect
        href={{ pathname: "/contribute", params: tree ? { tree } : {} }}
      />
    );
  return <Check key={tree} id={tree} />;
}

function Check({ id }: { id: string }) {
  const { session, failed: noAccount, retry } = useAccount();
  const queryClient = useQueryClient();
  const still = useReducedMotion();
  const [step, setStep] = useState<Step>({ at: "camera" });
  const [chosen, setChosen] = useState<VerificationAnswer | null>(null);
  const [failed, setFailed] = useState(false);
  /** The photo on its way, or there but not yet part of a check. */
  const upload = useRef<{
    controller: AbortController;
    done: Promise<UploadedPhoto>;
  } | null>(null);

  // What they had before this tree, for the points and the stage after it.
  const collection = useQuery({
    queryKey: ["collection", session?.user.id],
    queryFn: ({ signal }) => getCollection(signal),
    enabled: session !== null,
  });

  // The tree as the data has it, asked for while the camera is open.
  const record = {
    queryKey: ["trees", "check", id],
    queryFn: () => getTrees(boxOf(id)!),
    staleTime: 60 * 60 * 1000,
  };
  useQuery({ ...record, enabled: session !== null });

  /** Stops the photo's upload, and deletes the copy if it got there. */
  function dropUpload() {
    const current = upload.current;
    upload.current = null;
    if (!current) return;
    current.controller.abort();
    current.done.then(
      (photo) => discardUpload(photo.path),
      () => undefined,
    );
  }
  useEffect(() => dropUpload, []);

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  function retake() {
    dropUpload();
    setStep({ at: "camera" });
  }

  // Once a photo is taken, back is the camera again.
  useHardwareBack(step.at === "checking" || step.at === "match", retake);

  /** Sends the photo, asks what it shows, and opens the comparison. */
  async function check(shot: Shot) {
    dropUpload();
    const controller = new AbortController();
    // A quick shutter can come before the temporary account.
    const done = ensureAccount().then(() =>
      uploadPhoto(shot.uri, () => undefined, controller.signal),
    );
    upload.current = { controller, done };
    setStep({ at: "checking", shot, tree: null, failed: false });
    const settled = wait(SETTLE_MS);
    const records = queryClient.fetchQuery(record).then(
      (data) => data.trees,
      () => [],
    );
    let photo: UploadedPhoto;
    try {
      photo = await done;
    } catch {
      if (!controller.signal.aborted)
        setStep({ at: "checking", shot, tree: null, failed: true });
      return;
    }
    const asked = stopTree(id, await records)!;
    const found = await Promise.race([
      identifyTree(
        {
          photo_path: photo.path,
          tree_id: asked.id,
          location: { lat: asked.lat, lng: asked.lng },
          geotag: { ...shot.photoLocation, accuracy_m: shot.accuracyM },
          demo: isDemoMode(),
        },
        controller.signal,
      ).catch(() => null),
      wait(MAX_WAIT_MS),
    ]);
    await settled;
    if (controller.signal.aborted) return;
    const tree = identifiedTree(asked, found);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setStep({ at: "checking", shot, tree, failed: false });
    await wait(session && !still ? FOUND_MS : FOUND_STILL_MS);
    if (controller.signal.aborted) return;
    setStep({ at: "match", shot, tree, photo });
  }

  async function answer({ value, species }: MatchAnswer) {
    if (step.at !== "match") return;
    const { tree, shot, photo } = step;
    // Only a yes names the tree. Otherwise it is a tree all the same, and
    // what the data called it, if anything, is what the answer is about.
    const yes = value === "same";
    const had = collection.data;
    setFailed(false);
    setChosen(value);
    try {
      const saved = await createVerification({
        tree_id: tree.id,
        location: { lat: tree.lat, lng: tree.lng },
        species: (yes ? species : tree.species) || null,
        street: tree.street,
        answer: value,
        tree_photo_path: photo.path,
        ...phoneFields({ ...shot.photoLocation, accuracy: shot.accuracyM }),
      });
      // It is the check's now: leaving no longer deletes it.
      upload.current = null;
      recordTree(
        {
          treeId: tree.id,
          species: yes ? species || null : null,
          answer: value,
          rarity: saved.rarity,
          points: saved.award?.points,
        },
        had?.points,
      );
      // The walk does not ask about it again, nor about the one beside it
      // that the photo turned out to show.
      addReported(id);
      if (tree.id !== id) addReported(tree.id);
      void queryClient.invalidateQueries({ queryKey: ["collection"] });
      setStep({
        at: "thanks",
        checked: {
          tree: {
            id: tree.id,
            species: yes ? species : "",
            lat: tree.lat,
            lng: tree.lng,
          },
          rarity: saved.rarity,
          award: saved.award ?? null,
        },
        grown: grownBy(
          { rarity: saved.rarity, award: saved.award ?? null },
          had ? { trees: had.trees_verified, points: had.points } : null,
        ),
      });
    } catch {
      setFailed(true);
      setChosen(null);
    }
  }

  if (noAccount) return <NoConnection onRetry={retry} onClose={close} />;

  switch (step.at) {
    case "camera":
      return (
        <TreeCamera onCapture={(shot) => void check(shot)} onCancel={close} />
      );
    case "checking":
      return (
        <VerifiedTree
          photo={step.shot.uri}
          kind={
            step.failed
              ? "other"
              : step.tree &&
                kindFor({
                  latin:
                    step.tree.candidates?.[0]?.species ?? step.tree.species,
                })
          }
          status={`${t.verify.checking.title} ${t.verify.checking.body}`}
          // Figma 1841:4714: the tree and the person's avatar, no logo.
          me={
            session && !step.failed
              ? rankFor(collection.data?.points ?? 0)
              : null
          }
          logo={false}
        >
          {step.failed ? (
            <View style={styles.failed}>
              <Text style={styles.failedText} accessibilityRole="alert">
                {t.contribute.errors.upload}
              </Text>
              <PaneButton
                label={t.summary.retry}
                color={paneColors.sun}
                ink={paneColors.ink}
                onPress={() => void check(step.shot)}
              />
              <QuietButton
                label={t.verify.match.retake}
                ink={paneColors.light}
                onPress={retake}
              />
            </View>
          ) : null}
        </VerifiedTree>
      );
    case "match":
      return (
        <Match
          tree={step.tree}
          photo={step.shot.uri}
          chosen={chosen}
          failed={failed}
          onAnswer={(value) => void answer(value)}
          // The camera again, for another photo.
          onBack={retake}
        />
      );
    case "thanks":
      return (
        <Thanks
          checked={step.checked}
          onNext={() => {
            if (step.grown) setStep({ at: "level", grown: step.grown });
            else close();
          }}
        />
      );
    case "level":
      return (
        <LevelUp
          grown={step.grown}
          onBack={close}
          // Over the walk, if there is one: closing the garden is back on it.
          onGarden={() => router.replace("/collection")}
        />
      );
  }
}

/** Not even a temporary account could be started: only trying again. */
function NoConnection({
  onRetry,
  onClose,
}: {
  onRetry: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.noConnection, { paddingTop: insets.top + 24 }]}>
      <TreeBadge size="large" />
      <Text style={styles.noConnectionTitle} accessibilityRole="header">
        {t.verify.noConnection}
      </Text>
      <PaneButton
        label={t.collection.retry}
        style={styles.wide}
        onPress={onRetry}
      />
      <QuietButton label={t.contribute.cancel} onPress={onClose} />
    </View>
  );
}

const styles = StyleSheet.create({
  failed: { alignSelf: "stretch", gap: 12 },
  failedText: {
    color: "#ffffff",
    fontSize: 17,
    lineHeight: 22,
    textAlign: "center",
  },
  noConnection: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24,
    backgroundColor: paneColors.light,
  },
  noConnectionTitle: {
    color: paneColors.ink,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "500",
    textAlign: "center",
  },
  wide: { alignSelf: "stretch" },
});
