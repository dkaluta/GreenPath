import {
  requestDecisionSchema,
  REVIEW_PAGE_SIZE,
  reviewDecisionSchema,
  reviewerRequestInputSchema,
  reviewStatusFilterSchema,
  type RejectReason,
  type RequestStatus,
  type ReviewAccess,
  type ReviewDetail,
  type ReviewerRequest,
  type ReviewItem,
  type ReviewQueue,
} from "@shared/schemas/review";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Hono, type Context } from "hono";
import { createMiddleware } from "hono/factory";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { IMAGE_BUCKET, IMAGE_URL_TTL_SECONDS } from "../lib/storage";
import { settleContribution } from "../lib/points";
import { createAdminClient } from "../lib/supabase";

/*
 * Reviewing tree reports (the /review screen).
 *
 *   GET  /api/review/access         what the person may do, their request
 *   POST /api/review/requests       ask to become a reviewer (anyone)
 *   GET  /api/review/requests       open requests (granters)
 *   POST /api/review/requests/:id   approve or decline one (granters)
 *   GET  /api/review                the queue: ?status=pending|approved|rejected
 *   GET  /api/review/:id            one report, with the reports it duplicates
 *   POST /api/review/:id            approve, or reject with a reason
 *
 * Only reviewers (supabase/migrations/20261214120000_reviewers.sql) see
 * reports. Granters, the Hasadna's people, are reviewers who also decide
 * who else becomes one; approving a request adds the person. A decision changes the report's status and nothing else:
 * the national tree data is never written. Rules:
 *
 * - Nobody decides on their own report.
 * - A report is decided once; deciding again is a 409.
 * - Of a group of duplicate new trees, only one can be approved.
 *
 * Reporters and reviewers are shown by their generated usernames only.
 */

const COLUMNS =
  "id, user_id, kind, tree_id, tree_code, dataset_species, lat, lng, photo_path, photo_lat, photo_lng, photo_accuracy_m, captured_at, species, condition, comment, status, duplicate_of, reviewed_at, reviewed_by, review_reason, review_note, ai_status, ai_is_tree, ai_species, ai_species_he, ai_confidence, ai_matches_dataset, ai_condition, ai_notes, created_at";

export type ReviewRow = {
  id: string;
  user_id: string;
  kind: ReviewItem["kind"];
  tree_id: string | null;
  tree_code: string | null;
  dataset_species: string | null;
  lat: number;
  lng: number;
  photo_path: string;
  photo_lat: number;
  photo_lng: number;
  photo_accuracy_m: number;
  captured_at: string;
  species: string | null;
  condition: ReviewItem["condition"];
  comment: string | null;
  status: ReviewItem["status"];
  duplicate_of: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
  review_reason: RejectReason | null;
  review_note: string | null;
  ai_status: ReviewItem["ai"]["status"];
  ai_is_tree: boolean | null;
  ai_species: string | null;
  ai_species_he: string | null;
  ai_confidence: number | null;
  ai_matches_dataset: ReviewItem["ai"]["matches_dataset"];
  ai_condition: ReviewItem["condition"];
  ai_notes: string | null;
  created_at: string;
};

export type Decided = Pick<
  ReviewRow,
  "status" | "reviewed_at" | "reviewed_by" | "review_reason" | "review_note"
>;

export type RequestRow = {
  id: string;
  user_id: string;
  message: string | null;
  status: RequestStatus;
  created_at: string;
};

export type RequestDecided = {
  status: Exclude<RequestStatus, "pending">;
  decided_at: string;
  decided_by: string;
  decision_note: string | null;
};

/** What the routes need from the database; tests pass a fake. */
export interface ReviewStore {
  /** Whether they review, and whether they also grant. */
  access(userId: string): Promise<{ reviewer: boolean; granter: boolean }>;
  latestRequest(userId: string): Promise<RequestRow | null>;
  /** "exists" when they already have an open request. */
  createRequest(
    userId: string,
    message: string | null,
  ): Promise<RequestRow | "exists">;
  /** Open requests, oldest first. */
  pendingRequests(): Promise<RequestRow[]>;
  getRequest(id: string): Promise<RequestRow | null>;
  /** Sets the decision only if the request is still open; null if not. */
  decideRequest(
    id: string,
    decision: RequestDecided,
  ): Promise<RequestRow | null>;
  /** Makes them a reviewer (not a granter); no change if they are one. */
  addReviewer(userId: string, addedBy: string): Promise<void>;
  /** Each person's reports so far, and how many were approved. */
  reportCounts(
    userIds: string[],
  ): Promise<Map<string, { reports: number; approved: number }>>;
  /**
   * A page of reports with this status: pending oldest first (a queue),
   * decided newest first. `cursor` is the last row's created_at.
   */
  list(
    status: ReviewRow["status"],
    cursor: string | null,
    limit: number,
  ): Promise<ReviewRow[]>;
  countPending(): Promise<number>;
  get(id: string): Promise<ReviewRow | null>;
  /** The report `row` repeats, and the reports that repeat it. */
  related(row: ReviewRow): Promise<ReviewRow[]>;
  usernames(userIds: string[]): Promise<Map<string, string>>;
  photoUrls(paths: string[]): Promise<Map<string, string>>;
  /**
   * The other angles of these reports (tree_contribution_photos), as
   * storage paths per report id, oldest first.
   */
  morePhotos?(ids: string[]): Promise<Map<string, string[]>>;
  /** Sets the decision only if the report is still pending; null if not. */
  decide(id: string, decision: Decided): Promise<ReviewRow | null>;
}

export function supabaseReviewStore(db: SupabaseClient): ReviewStore {
  const table = () => db.from("tree_contributions");
  const rows = (data: unknown) => (data ?? []) as ReviewRow[];
  const requests = () => db.from("reviewer_requests");
  const REQUEST_COLUMNS = "id, user_id, message, status, created_at";
  return {
    async access(userId) {
      const { data, error } = await db
        .from("reviewers")
        .select("can_grant")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw error;
      const row = data as { can_grant: boolean } | null;
      return { reviewer: row !== null, granter: row?.can_grant === true };
    },
    async latestRequest(userId) {
      const { data, error } = await requests()
        .select(REQUEST_COLUMNS)
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data as RequestRow | null) ?? null;
    },
    async createRequest(userId, message) {
      const { data, error } = await requests()
        .insert({ user_id: userId, message })
        .select(REQUEST_COLUMNS)
        .single();
      // The one-open-request index (23505: unique violation).
      if (error?.code === "23505") return "exists";
      if (error) throw error;
      return data as RequestRow;
    },
    async pendingRequests() {
      const { data, error } = await requests()
        .select(REQUEST_COLUMNS)
        .eq("status", "pending")
        .order("created_at")
        .limit(100);
      if (error) throw error;
      return (data ?? []) as RequestRow[];
    },
    async getRequest(id) {
      const { data, error } = await requests()
        .select(REQUEST_COLUMNS)
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return (data as RequestRow | null) ?? null;
    },
    async decideRequest(id, decision) {
      const { data, error } = await requests()
        .update(decision)
        .eq("id", id)
        .eq("status", "pending")
        .select(REQUEST_COLUMNS)
        .maybeSingle();
      if (error) throw error;
      return (data as RequestRow | null) ?? null;
    },
    async addReviewer(userId, addedBy) {
      const { error } = await db
        .from("reviewers")
        .upsert(
          { user_id: userId, added_by: addedBy },
          { onConflict: "user_id", ignoreDuplicates: true },
        );
      if (error) throw error;
    },
    async reportCounts(userIds) {
      const counts = new Map<string, { reports: number; approved: number }>();
      if (userIds.length === 0) return counts;
      const { data, error } = await table()
        .select("user_id, status")
        .in("user_id", userIds)
        .neq("status", "rejected");
      if (error) throw error;
      for (const row of (data ?? []) as { user_id: string; status: string }[]) {
        const count = counts.get(row.user_id) ?? { reports: 0, approved: 0 };
        count.reports++;
        if (row.status === "approved") count.approved++;
        counts.set(row.user_id, count);
      }
      return counts;
    },
    async list(status, cursor, limit) {
      const pending = status === "pending";
      let query = table()
        .select(COLUMNS)
        .eq("status", status)
        .order("created_at", { ascending: pending })
        .limit(limit);
      if (cursor)
        query = pending
          ? query.gt("created_at", cursor)
          : query.lt("created_at", cursor);
      const { data, error } = await query;
      if (error) throw error;
      return rows(data);
    },
    async countPending() {
      const { count, error } = await table()
        .select("id", { count: "exact", head: true })
        .eq("status", "pending");
      if (error) throw error;
      return count ?? 0;
    },
    async get(id) {
      const { data, error } = await table()
        .select(COLUMNS)
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return (data as ReviewRow | null) ?? null;
    },
    async related(row) {
      const ors = [`duplicate_of.eq.${row.id}`];
      if (row.duplicate_of) {
        ors.push(`id.eq.${row.duplicate_of}`);
        ors.push(`duplicate_of.eq.${row.duplicate_of}`);
      }
      const { data, error } = await table()
        .select(COLUMNS)
        .or(ors.join(","))
        .neq("id", row.id)
        .order("created_at");
      if (error) throw error;
      return rows(data);
    },
    async usernames(userIds) {
      if (userIds.length === 0) return new Map();
      const { data, error } = await db
        .from("profiles")
        .select("id, username")
        .in("id", userIds);
      if (error) throw error;
      return new Map(
        ((data ?? []) as { id: string; username: string }[]).map((p) => [
          p.id,
          p.username,
        ]),
      );
    },
    async photoUrls(paths) {
      if (paths.length === 0) return new Map();
      const { data } = await db.storage
        .from(IMAGE_BUCKET)
        .createSignedUrls(paths, IMAGE_URL_TTL_SECONDS);
      return new Map(
        (data ?? []).flatMap((item) =>
          item.path && item.signedUrl ? [[item.path, item.signedUrl]] : [],
        ),
      );
    },
    async morePhotos(ids) {
      if (ids.length === 0) return new Map();
      const { data, error } = await db
        .from("tree_contribution_photos")
        .select("contribution_id, photo_path")
        .in("contribution_id", ids)
        .order("created_at");
      if (error) throw error;
      const found = new Map<string, string[]>();
      for (const row of (data ?? []) as {
        contribution_id: string;
        photo_path: string;
      }[]) {
        const list = found.get(row.contribution_id) ?? [];
        list.push(row.photo_path);
        found.set(row.contribution_id, list);
      }
      return found;
    },
    async decide(id, decision) {
      const { data, error } = await table()
        .update(decision)
        .eq("id", id)
        .eq("status", "pending")
        .select(COLUMNS)
        .maybeSingle();
      if (error) throw error;
      const row = (data as ReviewRow | null) ?? null;
      if (row && decision.status !== "pending")
        await settleContribution(db, row.id, decision.status);
      return row;
    },
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Rows as the screen shows them: usernames, signed photo links. */
async function toItems(
  store: ReviewStore,
  rows: ReviewRow[],
  viewerId: string,
): Promise<ReviewItem[]> {
  const people = new Set<string>();
  for (const row of rows) {
    people.add(row.user_id);
    if (row.reviewed_by && UUID.test(row.reviewed_by))
      people.add(row.reviewed_by);
  }
  const more = (await store.morePhotos?.(rows.map((row) => row.id))) ?? null;
  const [names, photos] = await Promise.all([
    store.usernames([...people]),
    store.photoUrls([
      ...new Set([
        ...rows.map((row) => row.photo_path),
        ...[...(more?.values() ?? [])].flat(),
      ]),
    ]),
  ]);
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    tree_id: row.tree_id,
    tree_code: row.tree_code,
    dataset_species: row.dataset_species,
    location: { lat: row.lat, lng: row.lng },
    photo_location: { lat: row.photo_lat, lng: row.photo_lng },
    photo_accuracy_m: row.photo_accuracy_m,
    captured_at: row.captured_at,
    photo_url: photos.get(row.photo_path) ?? null,
    ...(more
      ? {
          more_photo_urls: (more.get(row.id) ?? []).flatMap((path) => {
            const url = photos.get(path);
            return url ? [url] : [];
          }),
        }
      : {}),
    created_at: row.created_at,
    species: row.species,
    condition: row.condition,
    comment: row.comment,
    reporter: names.get(row.user_id) ?? null,
    own: row.user_id === viewerId,
    status: row.status,
    duplicate_of: row.duplicate_of,
    reviewed_at: row.reviewed_at,
    // A person by their username; an automated reviewer by its name.
    reviewed_by:
      row.reviewed_by && UUID.test(row.reviewed_by)
        ? (names.get(row.reviewed_by) ?? null)
        : row.reviewed_by,
    review_reason: row.review_reason,
    review_note: row.review_note,
    ai: {
      status: row.ai_status,
      is_tree: row.ai_is_tree,
      species: row.ai_species,
      species_he: row.ai_species_he,
      confidence: row.ai_confidence,
      matches_dataset: row.ai_matches_dataset,
      condition: row.ai_condition,
      notes: row.ai_notes,
    },
  }));
}

export function createReviewRoutes(
  getStore: (c: Context<AppEnv>) => ReviewStore = (c) =>
    supabaseReviewStore(createAdminClient(c.env)),
) {
  const onlyReviewers = createMiddleware<AppEnv>(async (c, next) => {
    if (!(await getStore(c).access(c.get("user").id)).reviewer) {
      return fail(c, 403, "not_reviewer", "Only reviewers can see this.");
    }
    await next();
  });
  const onlyGranters = createMiddleware<AppEnv>(async (c, next) => {
    if (!(await getStore(c).access(c.get("user").id)).granter) {
      return fail(
        c,
        403,
        "not_granter",
        "Only the Hasadna's team can decide on requests.",
      );
    }
    await next();
  });

  return (
    new Hono<AppEnv>()
      // What the person may do, and their own request. Anyone logged in.
      .get("/access", async (c) => {
        const userId = c.get("user").id;
        const store = getStore(c);
        const [access, request] = await Promise.all([
          store.access(userId),
          store.latestRequest(userId),
        ]);
        const body: ReviewAccess = {
          ...access,
          request: request
            ? { status: request.status, created_at: request.created_at }
            : null,
        };
        return c.json(body);
      })

      // Ask to become a reviewer. Anyone logged in, once at a time.
      .post(
        "/requests",
        validate("json", reviewerRequestInputSchema),
        async (c) => {
          const userId = c.get("user").id;
          const store = getStore(c);
          if ((await store.access(userId)).reviewer) {
            return fail(
              c,
              409,
              "already_reviewer",
              "You are already a reviewer.",
            );
          }
          const created = await store.createRequest(
            userId,
            c.req.valid("json").message || null,
          );
          if (created === "exists") {
            return fail(
              c,
              409,
              "request_open",
              "Your request is already waiting for an answer.",
            );
          }
          return c.json(
            { status: created.status, created_at: created.created_at },
            201,
          );
        },
      )

      .get("/requests", onlyGranters, async (c) => {
        const store = getStore(c);
        const rows = await store.pendingRequests();
        const people = [...new Set(rows.map((row) => row.user_id))];
        const [names, counts] = await Promise.all([
          store.usernames(people),
          store.reportCounts(people),
        ]);
        const list: ReviewerRequest[] = rows.map((row) => ({
          id: row.id,
          username: names.get(row.user_id) ?? null,
          message: row.message,
          created_at: row.created_at,
          reports: counts.get(row.user_id)?.reports ?? 0,
          approved_reports: counts.get(row.user_id)?.approved ?? 0,
        }));
        return c.json(list);
      })

      .post(
        "/requests/:id",
        onlyGranters,
        validate("json", requestDecisionSchema),
        async (c) => {
          const userId = c.get("user").id;
          const store = getStore(c);
          const decision = c.req.valid("json");
          const request = UUID.test(c.req.param("id"))
            ? await store.getRequest(c.req.param("id"))
            : null;
          if (!request) {
            return fail(c, 404, "not_found", "There is no such request.");
          }
          if (request.user_id === userId) {
            return fail(
              c,
              403,
              "own_request",
              "You cannot decide on your own request.",
            );
          }
          const decided = await store.decideRequest(request.id, {
            status: decision.status,
            decided_at: new Date().toISOString(),
            decided_by: userId,
            decision_note: decision.note || null,
          });
          if (!decided) {
            return fail(
              c,
              409,
              "already_decided",
              "Someone already decided on this request.",
            );
          }
          if (decided.status === "approved") {
            await store.addReviewer(decided.user_id, userId);
          }
          return c.json({ id: decided.id, status: decided.status });
        },
      )

      .use("/", onlyReviewers)
      .use("/:id", onlyReviewers)

      .get("/", async (c) => {
        const status = reviewStatusFilterSchema.safeParse(
          c.req.query("status") ?? "pending",
        );
        if (!status.success) {
          return fail(c, 400, "bad_status", "There is no such status.");
        }
        const store = getStore(c);
        const [rows, pending] = await Promise.all([
          store.list(
            status.data,
            c.req.query("cursor") ?? null,
            REVIEW_PAGE_SIZE + 1,
          ),
          store.countPending(),
        ]);
        const page = rows.slice(0, REVIEW_PAGE_SIZE);
        const queue: ReviewQueue = {
          items: await toItems(store, page, c.get("user").id),
          pending,
          next:
            rows.length > REVIEW_PAGE_SIZE
              ? (page.at(-1)?.created_at ?? null)
              : null,
        };
        return c.json(queue);
      })

      .get("/:id", async (c) => {
        const store = getStore(c);
        const row = UUID.test(c.req.param("id"))
          ? await store.get(c.req.param("id"))
          : null;
        if (!row) return fail(c, 404, "not_found", "There is no such report.");
        const related = await store.related(row);
        const [item, ...others] = await toItems(
          store,
          [row, ...related],
          c.get("user").id,
        );
        const detail: ReviewDetail = { item, related: others };
        return c.json(detail);
      })

      .post("/:id", validate("json", reviewDecisionSchema), async (c) => {
        const decision = c.req.valid("json");
        const userId = c.get("user").id;
        const store = getStore(c);
        const row = UUID.test(c.req.param("id"))
          ? await store.get(c.req.param("id"))
          : null;
        if (!row) return fail(c, 404, "not_found", "There is no such report.");
        if (row.user_id === userId) {
          return fail(
            c,
            403,
            "own_report",
            "You cannot review your own report.",
          );
        }
        if (row.status !== "pending") {
          return fail(
            c,
            409,
            "already_decided",
            "Someone already decided on this report.",
          );
        }
        if (decision.status === "approved" && row.kind === "new") {
          const related = await store.related(row);
          if (related.some((other) => other.status === "approved")) {
            return fail(
              c,
              409,
              "duplicate_approved",
              "A report of this same tree was already approved.",
            );
          }
        }

        const decided = await store.decide(row.id, {
          status: decision.status,
          reviewed_at: new Date().toISOString(),
          reviewed_by: userId,
          review_reason:
            decision.status === "rejected" ? decision.reason : null,
          review_note: decision.note || null,
        });
        if (!decided) {
          return fail(
            c,
            409,
            "already_decided",
            "Someone already decided on this report.",
          );
        }
        const [item] = await toItems(store, [decided], userId);
        return c.json(item);
      })
  );
}

export const review = createReviewRoutes();
