import { metresBetween } from "@shared/schemas/contribution";
import {
  REJECT_REASONS,
  type RejectReason,
  type ReviewerRequest,
  type ReviewItem,
} from "@shared/schemas/review";
import { useState } from "react";
import { useSearchParams } from "react-router";
import {
  Button,
  Field,
  RadioGroup,
  Spinner,
  Tabs,
  Textarea,
  useToast,
} from "../../components";
import { MapView } from "../../features/map";
import { treePageUrl } from "../../features/map/style";
import {
  useDecide,
  useDecideRequest,
  useReviewAccess,
  useReviewDetail,
  useReviewerRequests,
  useReviewQueue,
} from "../../features/review/hooks";
import {
  fill,
  formatDistance,
  formatPercent,
  plural,
} from "../../features/walks/format";
import { ApiRequestError } from "../../lib/api";
import { LANG } from "../../lib/config";
import { cx } from "../../lib/cx";
import { t } from "../../lib/i18n";
import styles from "./ReviewPage.module.css";

/**
 * Reviewing tree reports: the queue on one side, the report on the other
 * (one at a time on a phone). Each report shows its photo, where it was
 * taken and where the pin is, what the person said, what the national
 * database says and what image recognition guessed, and is approved or
 * rejected with a reason. Granters, the Hasadna's people, also get the
 * requests to become a reviewer. Server: server/routes/review.ts.
 */

type Tab = ReviewItem["status"] | "requests";
const STATUSES: ReviewItem["status"][] = ["pending", "approved", "rejected"];

const dateFormat = new Intl.DateTimeFormat(LANG, {
  dateStyle: "medium",
  timeStyle: "short",
});
const formatDate = (iso: string) => dateFormat.format(new Date(iso));

export default function ReviewPage() {
  const access = useReviewAccess();
  const [params, setParams] = useSearchParams();
  const tab = (params.get("status") as Tab | null) ?? "pending";
  const selected = params.get("id");

  const reviewer = access.data?.reviewer === true;
  const granter = access.data?.granter === true;
  const status = tab === "requests" ? "pending" : tab;
  const queue = useReviewQueue(status, reviewer && tab !== "requests");

  const select = (id: string | null) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (id) next.set("id", id);
        else next.delete("id");
        return next;
      },
      { replace: false },
    );
  const setTab = (value: Tab) => setParams({ status: value });

  if (access.isPending) {
    return (
      <main className={styles.page}>
        <Spinner size="lg" />
      </main>
    );
  }
  if (!reviewer) {
    return (
      <main className={styles.page}>
        <h1 className={styles.title}>{t.review.title}</h1>
        <p className={styles.muted}>{t.review.notReviewer}</p>
      </main>
    );
  }

  const items = queue.data?.pages.flatMap((page) => page.items) ?? [];
  const pending = queue.data?.pages[0]?.pending;

  // After a decision, the next report waiting below this one.
  const afterDecision = (id: string) => {
    if (tab !== "pending") return;
    const index = items.findIndex((item) => item.id === id);
    select(items[index + 1]?.id ?? null);
  };

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{t.review.title}</h1>
        {pending !== undefined ? (
          <p className={styles.muted}>
            {plural(t.review.pendingCount, pending)}
          </p>
        ) : null}
      </header>

      <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)}>
        <Tabs.List aria-label={t.review.statusLabel}>
          {STATUSES.map((value) => (
            <Tabs.Tab key={value} value={value}>
              {t.review.statuses[value]}
            </Tabs.Tab>
          ))}
          {granter ? (
            <Tabs.Tab value="requests">{t.review.requests.tab}</Tabs.Tab>
          ) : null}
        </Tabs.List>
      </Tabs>

      {tab === "requests" ? (
        <Requests />
      ) : (
        <div className={cx(styles.split, selected && styles.showingDetail)}>
          <section className={styles.queue} aria-label={t.review.statusLabel}>
            {queue.isPending ? (
              <Spinner />
            ) : queue.isError ? (
              <Failed onRetry={() => void queue.refetch()} />
            ) : items.length === 0 ? (
              <p className={styles.muted}>{t.review.empty[status]}</p>
            ) : (
              <>
                <ul className={styles.list}>
                  {items.map((item) => (
                    <li key={item.id}>
                      <QueueRow
                        item={item}
                        current={item.id === selected}
                        onSelect={() => select(item.id)}
                      />
                    </li>
                  ))}
                </ul>
                {queue.hasNextPage ? (
                  <Button
                    variant="secondary"
                    loading={queue.isFetchingNextPage}
                    onClick={() => void queue.fetchNextPage()}
                  >
                    {t.review.more}
                  </Button>
                ) : null}
              </>
            )}
          </section>

          <section className={styles.detail}>
            {selected ? (
              <Detail
                key={selected}
                id={selected}
                onBack={() => select(null)}
                onDecided={afterDecision}
                onSelect={select}
              />
            ) : (
              <p className={styles.muted}>{t.review.pick}</p>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

function Failed({ onRetry }: { onRetry: () => void }) {
  return (
    <div className={styles.stack}>
      <p role="alert" className={styles.error}>
        {t.review.failed}
      </p>
      <Button variant="secondary" onClick={onRetry}>
        {t.review.retry}
      </Button>
    </div>
  );
}

function QueueRow({
  item,
  current,
  onSelect,
}: {
  item: ReviewItem;
  current: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.row}
      aria-current={current ? "true" : undefined}
      onClick={onSelect}
    >
      {item.photo_url ? (
        <img className={styles.thumb} src={item.photo_url} alt="" />
      ) : (
        <span className={styles.thumb} aria-hidden="true" />
      )}
      <span className={styles.rowText}>
        <span className={styles.rowTitle}>{t.review.kinds[item.kind]}</span>
        <span className={styles.rowMeta}>
          {item.reporter ?? t.review.unknownReporter} ·{" "}
          {formatDate(item.created_at)}
        </span>
        {item.duplicate_of ? (
          <span className={styles.badge}>{t.review.reasons.duplicate}</span>
        ) : null}
      </span>
    </button>
  );
}

function Detail({
  id,
  onBack,
  onDecided,
  onSelect,
}: {
  id: string;
  onBack: () => void;
  onDecided: (id: string) => void;
  onSelect: (id: string) => void;
}) {
  const detail = useReviewDetail(id);

  if (detail.isPending) return <Spinner />;
  if (detail.isError) return <Failed onRetry={() => void detail.refetch()} />;

  const { item, related } = detail.data;
  const moved = metresBetween(item.location, item.photo_location);

  return (
    <article className={styles.report}>
      <button type="button" className={styles.back} onClick={onBack}>
        {t.review.back}
      </button>

      <header>
        <h2 className={styles.reportTitle}>{t.review.kinds[item.kind]}</h2>
        <p className={styles.muted}>
          {fill(t.review.reportedBy, {
            name: item.reporter ?? t.review.unknownReporter,
          })}{" "}
          · {formatDate(item.created_at)}
        </p>
      </header>

      <div className={styles.media}>
        {item.photo_url ? (
          <a href={item.photo_url} target="_blank" rel="noreferrer">
            <img
              className={styles.photo}
              src={item.photo_url}
              alt={t.review.photo}
            />
          </a>
        ) : (
          <p className={styles.muted}>{t.review.noPhoto}</p>
        )}
        {item.more_photo_urls?.length ? (
          <div className={styles.moreAngles}>
            <p className={styles.muted}>
              {fill(t.review.moreAngles, {
                count: item.more_photo_urls.length,
              })}
            </p>
            {item.more_photo_urls.map((url, i) => (
              <a key={url} href={url} target="_blank" rel="noreferrer">
                <img
                  className={styles.thumb}
                  src={url}
                  alt={fill(t.review.moreAngle, { n: i + 2 })}
                />
              </a>
            ))}
          </div>
        ) : null}
        <div className={styles.mapBox}>
          <MapView
            className={styles.map}
            center={[item.location.lng, item.location.lat]}
            zoom={18}
            markers={[
              {
                id: "tree",
                kind: "tree",
                position: [item.location.lng, item.location.lat],
              },
              {
                id: "photo",
                kind: "start",
                position: [item.photo_location.lng, item.photo_location.lat],
                label: t.review.photo,
              },
            ]}
          />
        </div>
      </div>

      <dl className={styles.facts}>
        <Fact label={t.review.where}>
          <span>
            {fill(t.review.accuracy, {
              distance: formatDistance(item.photo_accuracy_m),
            })}
          </span>
          {moved >= 3 ? (
            <span>
              {fill(t.review.pinMoved, { distance: formatDistance(moved) })}
            </span>
          ) : null}
          <span>
            {fill(t.review.taken, { date: formatDate(item.captured_at) })}
          </span>
        </Fact>

        <Fact label={t.review.said}>
          <span>
            {t.review.species}: {item.species ?? t.review.nothing}
          </span>
          <span>
            {t.review.condition}:{" "}
            {item.condition
              ? t.contribute.details.conditions[item.condition]
              : t.review.nothing}
          </span>
          {item.comment ? (
            <span dir="auto">
              {t.review.comment}: {item.comment}
            </span>
          ) : null}
        </Fact>

        {item.tree_id ? (
          <Fact label={t.review.dataset}>
            <span>
              {t.review.datasetSpecies}:{" "}
              {item.dataset_species ?? t.review.nothing}
            </span>
            {item.tree_code ? (
              <span>
                {t.review.treeCode}:{" "}
                <a
                  href={treePageUrl(item.tree_code)}
                  target="_blank"
                  rel="noreferrer"
                >
                  {item.tree_code}
                </a>
              </span>
            ) : null}
          </Fact>
        ) : null}

        <Fact label={t.review.ai.title}>
          <Recognition ai={item.ai} />
          <span className={styles.hint}>{t.review.ai.hint}</span>
        </Fact>
      </dl>

      {related.length > 0 ? (
        <section className={styles.related}>
          <h3 className={styles.sectionTitle}>{t.review.related}</h3>
          <p className={styles.muted}>{t.review.relatedNote}</p>
          <ul className={styles.list}>
            {related.map((other) => (
              <li key={other.id}>
                <QueueRow
                  item={other}
                  current={false}
                  onSelect={() => onSelect(other.id)}
                />
                <span className={styles.relatedStatus}>
                  {t.review.statuses[other.status]}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Decision item={item} onDecided={() => onDecided(item.id)} />
    </article>
  );
}

function Fact({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className={styles.fact}>
      <dt className={styles.factLabel}>{label}</dt>
      <dd className={styles.factValue}>{children}</dd>
    </div>
  );
}

function Recognition({ ai }: { ai: ReviewItem["ai"] }) {
  if (ai.status === "queued") return <span>{t.review.ai.queued}</span>;
  if (ai.status === "failed") return <span>{t.review.ai.failed}</span>;
  if (ai.status === "skipped") return <span>{t.review.ai.skipped}</span>;
  if (ai.is_tree === false)
    return <span className={styles.warning}>{t.review.ai.notTree}</span>;
  const name = [ai.species_he, ai.species].filter(Boolean).join(" · ");
  return (
    <>
      {name ? (
        <span>
          {name}
          {ai.confidence !== null
            ? ` (${fill(t.review.ai.confidence, { percent: formatPercent(ai.confidence) })})`
            : ""}
        </span>
      ) : null}
      {ai.matches_dataset ? (
        <span className={cx(ai.matches_dataset === "no" && styles.warning)}>
          {t.review.ai.matches[ai.matches_dataset]}
        </span>
      ) : null}
      {ai.condition ? (
        <span>
          {t.review.condition}: {t.contribute.details.conditions[ai.condition]}
        </span>
      ) : null}
      {ai.notes ? <span dir="auto">{ai.notes}</span> : null}
    </>
  );
}

function Decision({
  item,
  onDecided,
}: {
  item: ReviewItem;
  onDecided: () => void;
}) {
  const decide = useDecide();
  const toast = useToast();
  const [reason, setReason] = useState<RejectReason | null>(
    item.duplicate_of ? "duplicate" : null,
  );
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (item.status !== "pending") {
    return (
      <section className={styles.decision}>
        <h3 className={styles.sectionTitle}>{t.review.decision}</h3>
        <p>
          {fill(t.review.decidedBy, {
            status: t.review.decided[item.status],
            name: item.reviewed_by ?? t.review.unknownReporter,
            date: item.reviewed_at ? formatDate(item.reviewed_at) : "",
          })}
        </p>
        {item.review_reason ? (
          <p>{t.review.reasons[item.review_reason]}</p>
        ) : null}
        {item.review_note ? <p dir="auto">{item.review_note}</p> : null}
      </section>
    );
  }

  if (item.own) {
    return (
      <section className={styles.decision}>
        <p className={styles.muted}>{t.review.own}</p>
      </section>
    );
  }

  const send = (status: "approved" | "rejected") => {
    setError(null);
    decide.mutate(
      {
        id: item.id,
        decision:
          status === "approved"
            ? { status, note: note || undefined }
            : { status, reason: reason!, note: note || undefined },
      },
      {
        onSuccess: () => {
          toast.add({ title: t.review.saved[status] });
          onDecided();
        },
        onError: (failure) => {
          const code = failure instanceof ApiRequestError ? failure.code : null;
          setError(
            code === "already_decided"
              ? t.review.conflict
              : code === "duplicate_approved"
                ? t.review.duplicateApproved
                : t.review.saveFailed,
          );
        },
      },
    );
  };

  return (
    <section className={styles.decision}>
      <h3 className={styles.sectionTitle}>{t.review.decision}</h3>
      <Field label={t.review.reason}>
        <RadioGroup
          value={reason}
          onValueChange={(value) => setReason(value as RejectReason)}
          className={styles.reasons}
        >
          {REJECT_REASONS.map((value) => (
            <RadioGroup.Option key={value} value={value}>
              {t.review.reasons[value]}
            </RadioGroup.Option>
          ))}
        </RadioGroup>
      </Field>
      <Field label={t.review.note}>
        <Textarea
          rows={2}
          maxLength={1000}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
      <div className={styles.actions}>
        <Button
          loading={
            decide.isPending && decide.variables?.decision.status === "approved"
          }
          disabled={decide.isPending}
          onClick={() => send("approved")}
        >
          {t.review.approve}
        </Button>
        <Button
          variant="danger"
          loading={
            decide.isPending && decide.variables?.decision.status === "rejected"
          }
          disabled={decide.isPending || reason === null}
          onClick={() => send("rejected")}
        >
          {t.review.reject}
        </Button>
      </div>
    </section>
  );
}

/** Requests to become a reviewer: only granters see this tab. */
function Requests() {
  const requests = useReviewerRequests(true);

  if (requests.isPending) return <Spinner />;
  if (requests.isError)
    return <Failed onRetry={() => void requests.refetch()} />;
  if (requests.data.length === 0)
    return <p className={styles.muted}>{t.review.requests.empty}</p>;

  return (
    <ul className={styles.requests}>
      {requests.data.map((request) => (
        <li key={request.id}>
          <RequestCard request={request} />
        </li>
      ))}
    </ul>
  );
}

function RequestCard({ request }: { request: ReviewerRequest }) {
  const decide = useDecideRequest();
  const toast = useToast();
  const name = request.username ?? t.review.unknownReporter;

  const send = (status: "approved" | "declined") =>
    decide.mutate(
      { id: request.id, decision: { status } },
      {
        onSuccess: () =>
          toast.add({ title: fill(t.review.requests[status], { name }) }),
        onError: () =>
          toast.add({ title: t.review.requests.failed, type: "error" }),
      },
    );

  return (
    <article className={styles.requestCard}>
      <header>
        <h3 className={styles.sectionTitle}>{name}</h3>
        <p className={styles.muted}>
          {formatDate(request.created_at)} ·{" "}
          {fill(t.review.requests.track, {
            reports: String(request.reports),
            approved: String(request.approved_reports),
          })}
        </p>
      </header>
      <p dir="auto" className={cx(!request.message && styles.muted)}>
        {request.message ?? t.review.requests.noMessage}
      </p>
      <div className={styles.actions}>
        <Button
          size="sm"
          disabled={decide.isPending}
          onClick={() => send("approved")}
        >
          {t.review.requests.approve}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={decide.isPending}
          onClick={() => send("declined")}
        >
          {t.review.requests.decline}
        </Button>
      </div>
    </article>
  );
}
