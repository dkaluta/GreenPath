import type { Identification, IdentifyInput } from "@shared/schemas/identify";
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
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import {
  Button,
  Field,
  Input,
  RadioGroup,
  Spinner,
  Textarea,
} from "../../components";
import {
  alreadyLine,
  photosWords,
  reportsAround,
} from "../../features/contributions/angles";
import {
  uploadPhoto,
  useAddReportPhoto,
  useCreateContribution,
  useNearbyReports,
} from "../../features/contributions/hooks";
import { kindFor, type TreeKind } from "../../features/collection/kinds";
import { TreeCamera, type Shot } from "../../features/contributions/TreeCamera";
import { api } from "../../lib/api";
import { useDemoMode } from "../../features/demo/mode";
import { recogniseDemoTree } from "../../features/demo/recognise";
import { MapScreen, type LngLat, type MapMarker } from "../../features/map";
import { useTrees } from "../../features/routes/hooks";
import {
  discardUpload,
  type UploadedPhoto,
} from "../../features/verifications/hooks";
import { TrashIcon } from "../../features/verifications/icons";
import { NoConnection } from "../../features/verifications/NoConnection";
import { awardLine } from "../../features/points/words";
import { VerifiedTree } from "../../features/verifications/VerifiedTree";
import {
  fill,
  formatDistance,
  formatPercent,
} from "../../features/walks/format";
import { ApiRequestError } from "../../lib/api";
import { usePhotoStep } from "../../features/verifications/usePhotoStep";
import { useAccount, useAuth } from "../../lib/auth";
import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import styles from "./ContributePage.module.css";

type Step = "camera" | "place" | "details" | "done";

type Upload =
  | { state: "uploading"; progress: number }
  | { state: "done"; photo: UploadedPhoto }
  | { state: "failed" };

const NEW = "new";
const PIN = "pin";
/** A choice that is a report someone already sent: "report:<id>". */
const REPORT = "report:";

const identify = (body: IdentifyInput) =>
  api<Identification>("/api/identify", { method: "POST", body });

/**
 * "Report a tree": photograph a tree there and then, put the pin where it
 * stands, say whether it is a tree already in יער עירוני דיגיטלי, and add
 * what you know. Saved as pending verification (POST /api/contributions);
 * see docs/08-tree-contributions.markdown.
 *
 * Four steps, each can be cancelled: the camera (live only, geotagged at
 * the shutter), the place (the photo uploads meanwhile, with progress), the
 * details, and a thank-you.
 *
 * A tree someone already photographed says so on the place step; choosing
 * it adds the photo to that report as another angle (POST
 * /api/contributions/:id/photos), with no details to fill in, and
 * recognition looks at all its photos again.
 */
export default function ContributePage() {
  // Where to go back to: a walk in progress opens this with
  // { back: "/navigate" }, so finishing or cancelling returns to the walk.
  const back = (useLocation().state as { back?: string } | null)?.back ?? "/";
  const navigate = useNavigate();
  const create = useCreateContribution();
  const addAngle = useAddReportPhoto();
  // ?tree=: a tree chosen on the map, for now only demo mode's.
  const [params] = useSearchParams();
  const demo = useDemoMode();
  const preset = params.get("tree");
  const presetDemo = demo && isDemoTree(preset) ? preset : null;
  // A demo tree is never sent, so it needs no account.
  const { ensureAccount } = useAuth();
  const account = useAccount({ enabled: !presetDemo });

  const [step, setStep] = useState<Step>("camera");
  const [shot, setShot] = useState<Shot | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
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
  /** The kind of tree sent, for the thanks. */
  const [doneKind, setDoneKind] = useState<TreeKind>("other");
  /** Photos of the tree now, when the photo went to a report as an angle. */
  const [doneAngle, setDoneAngle] = useState<number | null>(null);

  const uploading = useRef<{
    controller: AbortController;
    done: Promise<UploadedPhoto>;
  } | null>(null);

  // Stop any upload and free the preview when leaving the screen.
  useEffect(
    () => () => {
      uploading.current?.controller.abort();
    },
    [],
  );
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  function startUpload(file: File) {
    uploading.current?.controller.abort();
    const controller = new AbortController();
    setUpload({ state: "uploading", progress: 0 });
    // A quick shutter can come before the temporary account.
    const done = ensureAccount().then(() =>
      uploadPhoto(
        file,
        (progress) => setUpload({ state: "uploading", progress }),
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
    setPreview(URL.createObjectURL(next.file));
    setPin(next.photoLocation);
    setChoice(presetDemo);
    setError(null);
    setStep("place");
    photoStep.taken();
    startUpload(next.file);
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
          identify,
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
    photoStep.leave(back);
  }

  /** The photo gone: the camera again. */
  function dropPhoto() {
    dropUpload();
    setUpload(null);
    setShot(null);
    setPreview(null);
    setStep("camera");
  }

  // Going back once the photo is taken is the camera again, until it is sent.
  const photoStep = usePhotoStep(() => {
    if (step === "done") navigate(back, { replace: true });
    else dropPhoto();
  });

  // The יע"ד trees near the pin, nearest first.
  const box = pin ? boxAround(pin, MATCH_RADIUS_M) : null;
  const trees = useTrees(step === "place" || step === "details" ? box : null);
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
  const chosen: Tree | null =
    nearby.find((near) => near.tree.id === choice)?.tree ?? null;

  // Reports near the pin, for another angle of a tree already photographed.
  // Never in demo mode, where they would only get in the way.
  const reports = useNearbyReports(
    account.user && !demo && pin && (step === "place" || step === "details")
      ? pin
      : null,
  );
  const around = useMemo(
    () =>
      reportsAround(
        nearby.map((near) => near.tree.id),
        reports.data?.contributions ?? [],
      ),
    [nearby, reports.data],
  );
  /** The report the photo goes to as another angle, if it does. */
  const angleReport = choice?.startsWith(REPORT)
    ? (around.newTrees.find((r) => REPORT + r.id === choice) ?? null)
    : choice
      ? (() => {
          const report = around.byTree.get(choice);
          return report?.can_add ? report : null;
        })()
      : null;
  // No trees around: it can only be a new one.
  const effectiveChoice =
    choice ?? (trees.isSuccess && nearby.length === 0 ? NEW : null);

  const markers = useMemo<MapMarker[]>(() => {
    const list: MapMarker[] = nearby.map(({ tree }) => ({
      id: tree.id,
      position: [tree.lng, tree.lat],
      kind: tree.id === choice ? "task" : "tree",
    }));
    for (const report of around.newTrees)
      list.push({
        id: REPORT + report.id,
        position: [report.lng, report.lat],
        kind: REPORT + report.id === choice ? "task" : "tree",
      });
    if (pin)
      list.push({ id: PIN, position: [pin.lng, pin.lat], kind: "destination" });
    return list;
  }, [nearby, around.newTrees, pin, choice]);

  const fit = useMemo(
    (): LngLat[] =>
      shot ? [[shot.photoLocation.lng, shot.photoLocation.lat]] : [],
    [shot],
  );

  function movePin([lng, lat]: LngLat) {
    if (!shot) return;
    const point = { lat, lng };
    if (metresBetween(point, shot.photoLocation) > MAX_PIN_MOVE_M) {
      setError(t.contribute.place.tooFar);
      return;
    }
    setError(null);
    setPin(point);
    setChoice(null);
  }

  async function send() {
    if (!shot || !pin || !effectiveChoice) return;
    const demoChoice = isDemoTree(effectiveChoice);
    if (!demoChoice && !uploading.current) startUpload(shot.file);
    const pending = uploading.current;
    if (!demoChoice && !pending) return;
    setError(null);
    setSending(true);
    let photo: UploadedPhoto;
    try {
      // A demo tree's report is answered on the device, and the photo Claude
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
    create.mutate(
      {
        kind: contributionKind,
        tree_id: effectiveChoice === NEW ? null : effectiveChoice,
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
      },
      {
        onSuccess: () => {
          setDoneKind(reportedKind);
          setStep("done");
        },
        onError: (err) => setError(errorMessage(err)),
        onSettled: () => setSending(false),
      },
    );
  }

  /** Adds the photo to a report someone already sent, as another angle. */
  async function sendAngle(report: { id: string }) {
    if (!shot) return;
    if (!uploading.current) startUpload(shot.file);
    const pending = uploading.current;
    if (!pending) return;
    setError(null);
    setSending(true);
    let photo: UploadedPhoto;
    try {
      photo = await pending.done;
    } catch {
      setSending(false);
      setError(t.contribute.errors.upload);
      return;
    }
    addAngle.mutate(
      {
        id: report.id,
        input: {
          photo_path: photo.path,
          photo_location: shot.photoLocation,
          photo_accuracy_m: shot.accuracyM,
          captured_at: shot.capturedAt,
          photo_licence: PHOTO_LICENCE,
        },
      },
      {
        onSuccess: (added) => {
          setDoneKind(reportedKind);
          setDoneAngle(added.photos);
          setStep("done");
        },
        onError: (err) => setError(errorMessage(err)),
        onSettled: () => setSending(false),
      },
    );
  }

  // What the photo shows. Only demo trees say, for now: real reports are
  // recognised on the server after saving.
  const identified = demoIdentification(effectiveChoice);
  const identifiedCard = identified ? (
    <div className={styles.identified} role="status">
      <span className={styles.muted}>{t.contribute.identified}</span>
      <strong>{LANG === "he" ? identified.he : identified.la}</strong>
      {LANG === "he" ? (
        <span lang="la" className={styles.muted}>
          {identified.la}
        </span>
      ) : null}
    </div>
  ) : null;

  // Demo mode, while Claude looks and once it has found one.
  const recognised = recognising ? (
    <p role="status" className={styles.muted}>
      <Spinner size="sm" /> {t.verify.checking.title}
    </p>
  ) : demoFound && demoFound === effectiveChoice ? (
    identifiedCard
  ) : null;

  if (account.failed) {
    return (
      <MapScreen title={t.contribute.title}>
        <NoConnection onRetry={account.retry} />
      </MapScreen>
    );
  }

  if (step === "camera") {
    const demoAt = demoTree(presetDemo);
    return (
      <TreeCamera
        onCapture={captured}
        onCancel={cancel}
        demoAt={demoAt ? { lat: demoAt.lat, lng: demoAt.lng } : null}
      />
    );
  }

  const photoCard = preview ? (
    <div className={styles.photoRow}>
      <span className={styles.photoFrame}>
        <img
          src={preview}
          alt={t.contribute.photoAlt}
          className={styles.photo}
        />
        {/* Delete this photo: back to the camera for another. */}
        <button
          type="button"
          className={styles.deletePhoto}
          aria-label={t.contribute.deletePhoto}
          title={t.contribute.deletePhoto}
          onClick={photoStep.back}
        >
          <TrashIcon />
        </button>
      </span>
      <UploadStatus
        upload={isDemoTree(effectiveChoice) ? null : upload}
        onRetry={() => shot && startUpload(shot.file)}
      />
    </div>
  ) : null;

  const errorLine = error ? (
    <p role="alert" className={styles.error}>
      {error}
    </p>
  ) : null;

  // The kind of tree reported, for the yellow tree the thanks settles on.
  // Worked out at sending: the nearby trees are not loaded on the thanks.
  const reportedKind: TreeKind = identified
    ? kindFor({ latin: identified.la, hebrew: identified.he })
    : chosen
      ? kindFor({
          latin: chosen.species_en,
          genus: chosen.genus,
          hebrew: chosen.species_he,
        })
      : kindFor({ latin: species, hebrew: species });

  // Saved: the photo darkened under the yellow tree, then the thanks
  // (Figma "Ready for dev", 1058:1179).
  if (step === "done") {
    return (
      <VerifiedTree photo={preview} kind={doneKind}>
        <h2 className={styles.doneTitle}>
          {doneAngle !== null
            ? t.contribute.angle.doneTitle
            : t.contribute.done.title}
        </h2>
        {doneAngle !== null ? (
          <>
            <span className={styles.pending}>{t.contribute.done.status}</span>
            <p className={styles.doneText}>
              {fill(t.contribute.angle.doneBody, {
                photos: photosWords(doneAngle, LANG, t),
              })}
            </p>
          </>
        ) : identified ? (
          <>
            <p className={styles.doneText}>
              {t.contribute.identified}:{" "}
              <strong>{LANG === "he" ? identified.he : identified.la}</strong>
            </p>
            <p className={styles.doneText}>{t.contribute.demoSaved}</p>
          </>
        ) : (
          <>
            <span className={styles.pending}>{t.contribute.done.status}</span>
            <p className={styles.doneText}>
              {awardLine(create.data?.award, LANG, t) ?? t.contribute.done.body}
            </p>
          </>
        )}
        <button
          type="button"
          className={styles.doneButton}
          onClick={() => photoStep.leave(back)}
        >
          {t.contribute.done.back}
        </button>
      </VerifiedTree>
    );
  }

  if (step === "place") {
    return (
      <MapScreen
        title={t.contribute.title}
        back={false}
        expanded
        markers={markers}
        fit={fit}
        onMapClick={movePin}
        onMarkerClick={(id) => {
          if (id !== PIN) setChoice(id);
        }}
        userLocation={
          shot ? [shot.photoLocation.lng, shot.photoLocation.lat] : null
        }
      >
        {photoCard}
        {recognised}
        <p className={styles.muted}>{t.contribute.place.hint}</p>

        {trees.isPending ? (
          <p role="status" className={styles.muted}>
            <Spinner size="sm" /> {t.contribute.place.searching}
          </p>
        ) : nearby.length === 0 ? (
          <p className={styles.muted}>{t.contribute.place.none}</p>
        ) : (
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>
              {t.contribute.place.nearby}
            </legend>
            <RadioGroup
              value={choice ?? ""}
              onValueChange={(value) => setChoice(String(value))}
            >
              {nearby.map(({ tree, distance }) => {
                const report = around.byTree.get(tree.id);
                return (
                  <RadioGroup.Option key={tree.id} value={tree.id}>
                    <span className={styles.option}>
                      <span>{treeName(tree)}</span>
                      <span className={styles.muted}>
                        {fill(t.contribute.place.away, {
                          distance: formatDistance(Math.round(distance)),
                        })}
                        {report ? ` · ${alreadyLine(report, LANG, t)}` : null}
                      </span>
                    </span>
                  </RadioGroup.Option>
                );
              })}
              {around.newTrees.map((report) => (
                <RadioGroup.Option key={report.id} value={REPORT + report.id}>
                  <span className={styles.option}>
                    <span dir="auto">
                      {fill(t.contribute.angle.newReported, {
                        species: report.species ?? t.contribute.angle.unknown,
                      })}
                    </span>
                    <span className={styles.muted}>
                      {fill(t.contribute.place.away, {
                        distance: formatDistance(
                          Math.round(metresBetween(report, pin!)),
                        ),
                      })}
                      {` · ${alreadyLine(report, LANG, t)}`}
                    </span>
                  </span>
                </RadioGroup.Option>
              ))}
              <RadioGroup.Option value={NEW}>
                {t.contribute.place.newTree}
              </RadioGroup.Option>
            </RadioGroup>
          </fieldset>
        )}

        {angleReport ? (
          <p className={styles.muted}>
            {t.contribute.angle.hint}
            {angleReport.confidence !== null
              ? ` ${fill(t.contribute.angle.confidence, {
                  percent: formatPercent(angleReport.confidence),
                })}`
              : null}
          </p>
        ) : null}
        {errorLine}
        <div className={styles.actions}>
          {angleReport ? (
            <Button
              loading={sending}
              disabled={
                sending ||
                upload?.state === "failed" ||
                (angleReport.kind === "new" && !angleReport.can_add)
              }
              onClick={() => void sendAngle(angleReport)}
            >
              {t.contribute.angle.add}
            </Button>
          ) : (
            <Button
              disabled={!effectiveChoice || choice?.startsWith(REPORT)}
              onClick={() => {
                setError(null);
                setStep("details");
              }}
            >
              {t.contribute.next}
            </Button>
          )}
          <Button variant="secondary" onClick={photoStep.back}>
            {t.contribute.place.retake}
          </Button>
          <Button variant="ghost" onClick={cancel}>
            {t.contribute.cancel}
          </Button>
        </div>
      </MapScreen>
    );
  }

  // Details.
  const isNew = effectiveChoice === NEW;
  const askSpecies = isNew || kind === "update";
  const datasetSpecies = chosen ? treeName(chosen) : null;

  return (
    <>
      <MapScreen
        title={t.contribute.title}
        back={false}
        expanded
        markers={markers}
        fit={fit}
      >
        {photoCard}
        {identifiedCard}

        {chosen ? (
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>{datasetSpecies}</legend>
            <RadioGroup
              value={kind}
              onValueChange={(value) => setKind(value as "confirm" | "update")}
            >
              <RadioGroup.Option value="confirm">
                {t.contribute.details.confirm}
              </RadioGroup.Option>
              <RadioGroup.Option value="update">
                {t.contribute.details.update}
              </RadioGroup.Option>
            </RadioGroup>
          </fieldset>
        ) : null}

        {askSpecies ? (
          <Field
            label={t.contribute.details.species}
            description={
              datasetSpecies
                ? fill(t.contribute.details.speciesInDataset, {
                    species: datasetSpecies,
                  })
                : t.contribute.details.optional
            }
          >
            <Input
              value={species}
              maxLength={200}
              dir="auto"
              onChange={(event) => setSpecies(event.target.value)}
            />
          </Field>
        ) : null}

        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>
            {t.contribute.details.condition}{" "}
            <span className={styles.muted}>
              ({t.contribute.details.optional})
            </span>
          </legend>
          <RadioGroup
            value={condition ?? ""}
            onValueChange={(value) => setCondition(value as TreeCondition)}
          >
            {TREE_CONDITIONS.map((value) => (
              <RadioGroup.Option key={value} value={value}>
                {t.contribute.details.conditions[value]}
              </RadioGroup.Option>
            ))}
          </RadioGroup>
        </fieldset>

        <Field
          label={t.contribute.details.comment}
          description={t.contribute.details.optional}
        >
          <Textarea
            value={comment}
            rows={3}
            maxLength={1000}
            dir="auto"
            onChange={(event) => setComment(event.target.value)}
          />
        </Field>

        {create.isPending ? (
          <p role="status" className={styles.muted}>
            {t.contribute.progress.saving}
          </p>
        ) : null}
        {errorLine}
        <p className={styles.licence}>{t.contribute.licence}</p>
        <div className={styles.actions}>
          <Button
            loading={sending}
            disabled={sending || (upload?.state === "failed" && !identified)}
            onClick={() => void send()}
          >
            {t.contribute.send}
          </Button>
          <Button
            variant="secondary"
            disabled={sending}
            onClick={() => setStep("place")}
          >
            {t.nav.back}
          </Button>
          <Button variant="ghost" onClick={cancel}>
            {t.contribute.cancel}
          </Button>
        </div>
      </MapScreen>
      {/* Saving: the photo darkened, the yellow tree changing kind. */}
      {sending ? (
        <VerifiedTree
          photo={preview}
          kind={null}
          status={t.contribute.progress.verifying}
        />
      ) : null}
    </>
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
  if (!upload || upload.state === "done") return null;
  if (upload.state === "failed") {
    return (
      <div className={styles.upload}>
        <p role="alert" className={styles.error}>
          {t.contribute.errors.upload}
        </p>
        <Button size="sm" variant="secondary" onClick={onRetry}>
          {t.contribute.retry}
        </Button>
      </div>
    );
  }
  return (
    <div className={styles.upload}>
      <progress
        className={styles.progress}
        value={upload.progress}
        max={1}
        aria-label={t.contribute.progress.label}
      />
      <span role="status" className={styles.muted}>
        {fill(t.contribute.progress.uploading, {
          percent: formatPercent(upload.progress),
        })}
      </span>
    </div>
  );
}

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
