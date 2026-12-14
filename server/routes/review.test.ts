import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { describe, expect, it } from "vitest";
import type {
  ReviewDetail,
  ReviewItem,
  ReviewQueue,
} from "@shared/schemas/review";
import { REVIEW_PAGE_SIZE } from "@shared/schemas/review";
import type { AppEnv } from "../env";
import {
  createReviewRoutes,
  type RequestRow,
  type ReviewRow,
  type ReviewStore,
} from "./review";

/*
 * The review routes over a tree_contributions table in memory. What these
 * guard: only reviewers get in; nobody decides on their own report; a
 * report is decided once; only one of a group of duplicate new trees is
 * approved; people show only as usernames.
 */

const REVIEWER = "11111111-1111-4111-8111-111111111111";
const WALKER = "22222222-2222-4222-8222-222222222222";
const STRANGER = "33333333-3333-4333-8333-333333333333";

let next = 0;
function row(fields: Partial<ReviewRow> = {}): ReviewRow {
  next++;
  const id = `aaaaaaaa-aaaa-4aaa-8aaa-${String(next).padStart(12, "0")}`;
  return {
    id,
    user_id: WALKER,
    kind: "new",
    tree_id: null,
    tree_code: null,
    dataset_species: null,
    lat: 32.07,
    lng: 34.81,
    photo_path: `${WALKER}/${id}.jpg`,
    photo_lat: 32.07,
    photo_lng: 34.81,
    photo_accuracy_m: 8,
    captured_at: "2026-12-10T09:00:00Z",
    species: null,
    condition: null,
    comment: null,
    status: "pending",
    duplicate_of: null,
    reviewed_at: null,
    reviewed_by: null,
    review_reason: null,
    review_note: null,
    ai_status: "done",
    ai_is_tree: true,
    ai_species: "Ficus microcarpa",
    ai_species_he: "פיקוס השדרות",
    ai_confidence: 0.9,
    ai_matches_dataset: null,
    ai_condition: "healthy",
    ai_notes: null,
    created_at: `2026-12-10T09:${String(next % 60).padStart(2, "0")}:00Z`,
    ...fields,
  };
}

const GRANTER = "44444444-4444-4444-8444-444444444444";

function memoryStore(
  rows: ReviewRow[],
  reviewers = [REVIEWER],
  granters = [GRANTER],
  requests: RequestRow[] = [],
) {
  const store: ReviewStore & {
    reviewers: string[];
    requests: RequestRow[];
  } = {
    reviewers,
    requests,
    async access(userId) {
      const granter = granters.includes(userId);
      return { reviewer: granter || reviewers.includes(userId), granter };
    },
    async latestRequest(userId) {
      return requests.filter((r) => r.user_id === userId).at(-1) ?? null;
    },
    async createRequest(userId, message) {
      if (requests.some((r) => r.user_id === userId && r.status === "pending"))
        return "exists";
      const request: RequestRow = {
        id: `bbbbbbbb-bbbb-4bbb-8bbb-${String(requests.length + 1).padStart(12, "0")}`,
        user_id: userId,
        message,
        status: "pending",
        created_at: "2026-12-14T09:00:00Z",
      };
      requests.push(request);
      return request;
    },
    async pendingRequests() {
      return requests.filter((r) => r.status === "pending");
    },
    async getRequest(id) {
      return requests.find((r) => r.id === id) ?? null;
    },
    async decideRequest(id, decision) {
      const found = requests.find((r) => r.id === id && r.status === "pending");
      if (!found) return null;
      found.status = decision.status;
      return found;
    },
    async addReviewer(userId) {
      if (!reviewers.includes(userId)) reviewers.push(userId);
    },
    async reportCounts(ids) {
      return new Map(
        ids.map((id) => {
          const mine = rows.filter(
            (r) => r.user_id === id && r.status !== "rejected",
          );
          return [
            id,
            {
              reports: mine.length,
              approved: mine.filter((r) => r.status === "approved").length,
            },
          ];
        }),
      );
    },
    async list(status, cursor, limit) {
      const pending = status === "pending";
      return rows
        .filter((r) => r.status === status)
        .filter(
          (r) =>
            !cursor ||
            (pending ? r.created_at > cursor : r.created_at < cursor),
        )
        .sort((a, b) =>
          pending
            ? a.created_at.localeCompare(b.created_at)
            : b.created_at.localeCompare(a.created_at),
        )
        .slice(0, limit);
    },
    async countPending() {
      return rows.filter((r) => r.status === "pending").length;
    },
    async get(id) {
      return rows.find((r) => r.id === id) ?? null;
    },
    async related(of) {
      return rows.filter(
        (r) =>
          r.id !== of.id &&
          (r.duplicate_of === of.id ||
            (of.duplicate_of !== null &&
              (r.id === of.duplicate_of ||
                r.duplicate_of === of.duplicate_of))),
      );
    },
    async usernames(ids) {
      const names: Record<string, string> = {
        [REVIEWER]: "calm green fig",
        [WALKER]: "gentle shady olive",
      };
      return new Map(ids.flatMap((id) => (names[id] ? [[id, names[id]]] : [])));
    },
    async photoUrls(paths) {
      return new Map(paths.map((p) => [p, `https://photos.test/${p}`]));
    },
    async decide(id, decision) {
      const found = rows.find((r) => r.id === id && r.status === "pending");
      if (!found) return null;
      Object.assign(found, decision);
      return found;
    },
  };
  return store;
}

function appFor(userId: string, store: ReviewStore) {
  const fakeAuth = createMiddleware<AppEnv>(async (c, next) => {
    c.set("user", { id: userId });
    await next();
  });
  return new Hono<AppEnv>().use("*", fakeAuth).route(
    "/api/review",
    createReviewRoutes(() => store),
  );
}

const post = (body: unknown) => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

describe("/api/review", () => {
  it("tells anyone whether they are a reviewer, and lets only reviewers in", async () => {
    const store = memoryStore([row()]);
    const walker = appFor(WALKER, store);
    expect(await (await walker.request("/api/review/access")).json()).toEqual({
      reviewer: false,
      granter: false,
      request: null,
    });
    expect((await walker.request("/api/review")).status).toBe(403);
    const pending = store.list("pending", null, 1);
    const id = (await pending)[0].id;
    expect((await walker.request(`/api/review/${id}`)).status).toBe(403);
    expect(
      (await walker.request(`/api/review/${id}`, post({ status: "approved" })))
        .status,
    ).toBe(403);

    const reviewer = appFor(REVIEWER, store);
    expect(
      await (await reviewer.request("/api/review/access")).json(),
    ).toMatchObject({ reviewer: true, granter: false });
  });

  it("lists pending reports oldest first, with usernames and photo links", async () => {
    const rows = [
      row({ created_at: "2026-12-10T10:00:00Z" }),
      row({ created_at: "2026-12-10T08:00:00Z", user_id: STRANGER }),
      row({
        status: "approved",
        reviewed_at: "2026-12-11T00:00:00Z",
        reviewed_by: REVIEWER,
      }),
    ];
    const res = await appFor(REVIEWER, memoryStore(rows)).request(
      "/api/review",
    );
    const queue = (await res.json()) as ReviewQueue;
    expect(queue.pending).toBe(2);
    expect(queue.items.map((i) => i.created_at)).toEqual([
      "2026-12-10T08:00:00Z",
      "2026-12-10T10:00:00Z",
    ]);
    expect(queue.items[1].reporter).toBe("gentle shady olive");
    // No username on file: shown as nobody, never as the id.
    expect(queue.items[0].reporter).toBeNull();
    expect(queue.items[1].photo_url).toMatch(/^https:\/\/photos\.test\//);
    expect(queue.items[1].ai.species_he).toBe("פיקוס השדרות");
    // Only the username: no account id (the photo link's folder aside).
    for (const item of queue.items) {
      expect(JSON.stringify({ ...item, photo_url: null })).not.toContain(
        WALKER,
      );
    }
    expect(queue.next).toBeNull();
  });

  it("pages through a long queue", async () => {
    const rows = Array.from({ length: REVIEW_PAGE_SIZE + 3 }, (_, i) =>
      row({ created_at: `2026-12-10T10:${String(i).padStart(2, "0")}:00Z` }),
    );
    const app = appFor(REVIEWER, memoryStore(rows));
    const first = (await (
      await app.request("/api/review")
    ).json()) as ReviewQueue;
    expect(first.items).toHaveLength(REVIEW_PAGE_SIZE);
    expect(first.next).not.toBeNull();
    const second = (await (
      await app.request(`/api/review?cursor=${encodeURIComponent(first.next!)}`)
    ).json()) as ReviewQueue;
    expect(second.items).toHaveLength(3);
    expect(second.next).toBeNull();
  });

  it("shows decided reports with who decided, by username", async () => {
    const rows = [
      row({
        status: "rejected",
        reviewed_at: "2026-12-11T00:00:00Z",
        reviewed_by: REVIEWER,
        review_reason: "not_a_tree",
      }),
      row({
        status: "approved",
        reviewed_at: "2026-12-11T00:00:00Z",
        reviewed_by: "recognizer",
      }),
    ];
    const app = appFor(REVIEWER, memoryStore(rows));
    const rejected = (await (
      await app.request("/api/review?status=rejected")
    ).json()) as ReviewQueue;
    expect(rejected.items[0].reviewed_by).toBe("calm green fig");
    expect(rejected.items[0].review_reason).toBe("not_a_tree");
    const approved = (await (
      await app.request("/api/review?status=approved")
    ).json()) as ReviewQueue;
    expect(approved.items[0].reviewed_by).toBe("recognizer");
    expect((await app.request("/api/review?status=maybe")).status).toBe(400);
  });

  it("approves a report, once", async () => {
    const report = row();
    const store = memoryStore([report]);
    const app = appFor(REVIEWER, store);
    const res = await app.request(
      `/api/review/${report.id}`,
      post({ status: "approved", note: "Clear photo" }),
    );
    expect(res.status).toBe(200);
    const item = (await res.json()) as ReviewItem;
    expect(item.status).toBe("approved");
    expect(item.reviewed_by).toBe("calm green fig");
    expect(report.reviewed_by).toBe(REVIEWER);
    expect(report.review_note).toBe("Clear photo");
    expect(report.reviewed_at).not.toBeNull();

    const again = await app.request(
      `/api/review/${report.id}`,
      post({ status: "rejected", reason: "other" }),
    );
    expect(again.status).toBe(409);
    expect(report.status).toBe("approved");
  });

  it("rejects only with a reason", async () => {
    const report = row();
    const app = appFor(REVIEWER, memoryStore([report]));
    expect(
      (
        await app.request(
          `/api/review/${report.id}`,
          post({ status: "rejected" }),
        )
      ).status,
    ).toBe(400);
    const res = await app.request(
      `/api/review/${report.id}`,
      post({ status: "rejected", reason: "unclear_photo" }),
    );
    expect(res.status).toBe(200);
    expect(report.status).toBe("rejected");
    expect(report.review_reason).toBe("unclear_photo");
  });

  it("never lets a reviewer decide on their own report", async () => {
    const own = row({ user_id: REVIEWER });
    const app = appFor(REVIEWER, memoryStore([own]));
    const detail = (await (
      await app.request(`/api/review/${own.id}`)
    ).json()) as ReviewDetail;
    expect(detail.item.own).toBe(true);
    const res = await app.request(
      `/api/review/${own.id}`,
      post({ status: "approved" }),
    );
    expect(res.status).toBe(403);
    expect(own.status).toBe("pending");
  });

  it("shows duplicates together and approves only one of them", async () => {
    const first = row({
      status: "approved",
      reviewed_at: "2026-12-11T00:00:00Z",
      reviewed_by: REVIEWER,
    });
    const repeat = row({ user_id: STRANGER, duplicate_of: first.id });
    const app = appFor(REVIEWER, memoryStore([first, repeat]));

    const detail = (await (
      await app.request(`/api/review/${repeat.id}`)
    ).json()) as ReviewDetail;
    expect(detail.related.map((r) => r.id)).toEqual([first.id]);

    const approve = await app.request(
      `/api/review/${repeat.id}`,
      post({ status: "approved" }),
    );
    expect(approve.status).toBe(409);
    expect(repeat.status).toBe("pending");

    const reject = await app.request(
      `/api/review/${repeat.id}`,
      post({ status: "rejected", reason: "duplicate" }),
    );
    expect(reject.status).toBe(200);
  });

  it("answers 404 for a report that does not exist", async () => {
    const app = appFor(REVIEWER, memoryStore([]));
    expect((await app.request("/api/review/not-an-id")).status).toBe(404);
    expect(
      (
        await app.request(
          "/api/review/aaaaaaaa-aaaa-4aaa-8aaa-999999999999",
          post({ status: "approved" }),
        )
      ).status,
    ).toBe(404);
  });
});

describe("/api/review/requests", () => {
  it("lets anyone ask once, and shows where their request stands", async () => {
    const store = memoryStore([row()]);
    const walker = appFor(WALKER, store);
    const ask = await walker.request(
      "/api/review/requests",
      post({ message: "I walk every morning" }),
    );
    expect(ask.status).toBe(201);
    expect(
      (await walker.request("/api/review/requests", post({}))).status,
    ).toBe(409);
    expect(await (await walker.request("/api/review/access")).json()).toEqual({
      reviewer: false,
      granter: false,
      request: { status: "pending", created_at: "2026-12-14T09:00:00Z" },
    });
    // Asking is not reviewing.
    expect((await walker.request("/api/review")).status).toBe(403);
  });

  it("does not take a request from someone who already reviews", async () => {
    const app = appFor(REVIEWER, memoryStore([]));
    expect((await app.request("/api/review/requests", post({}))).status).toBe(
      409,
    );
  });

  it("shows requests only to granters, with usernames and track records", async () => {
    const store = memoryStore([
      row(),
      row({
        status: "approved",
        reviewed_at: "2026-12-11T00:00:00Z",
        reviewed_by: REVIEWER,
      }),
    ]);
    await appFor(WALKER, store).request(
      "/api/review/requests",
      post({ message: "Happy to help" }),
    );
    expect(
      (await appFor(REVIEWER, store).request("/api/review/requests")).status,
    ).toBe(403);
    const res = await appFor(GRANTER, store).request("/api/review/requests");
    expect(res.status).toBe(200);
    const list: unknown = await res.json();
    expect(list).toEqual([
      expect.objectContaining({
        username: "gentle shady olive",
        message: "Happy to help",
        reports: 2,
        approved_reports: 1,
      }),
    ]);
    expect(JSON.stringify(list)).not.toContain(WALKER);
  });

  it("makes an approved person a reviewer, once", async () => {
    const store = memoryStore([row()]);
    const walker = appFor(WALKER, store);
    await walker.request("/api/review/requests", post({}));
    const id = store.requests[0].id;

    const byReviewer = await appFor(REVIEWER, store).request(
      `/api/review/requests/${id}`,
      post({ status: "approved" }),
    );
    expect(byReviewer.status).toBe(403);

    const granter = appFor(GRANTER, store);
    const approve = await granter.request(
      `/api/review/requests/${id}`,
      post({ status: "approved", note: "Welcome" }),
    );
    expect(approve.status).toBe(200);
    expect(store.reviewers).toContain(WALKER);
    expect((await walker.request("/api/review")).status).toBe(200);
    const again = await granter.request(
      `/api/review/requests/${id}`,
      post({ status: "declined" }),
    );
    expect(again.status).toBe(409);
  });

  it("declines without making anyone a reviewer, and they may ask again", async () => {
    const store = memoryStore([]);
    const walker = appFor(WALKER, store);
    await walker.request("/api/review/requests", post({}));
    await appFor(GRANTER, store).request(
      `/api/review/requests/${store.requests[0].id}`,
      post({ status: "declined" }),
    );
    expect(store.reviewers).not.toContain(WALKER);
    expect(
      await (await walker.request("/api/review/access")).json(),
    ).toMatchObject({ request: { status: "declined" } });
    expect(
      (await walker.request("/api/review/requests", post({}))).status,
    ).toBe(201);
  });

  it("never lets a granter decide on their own request", async () => {
    const id = "bbbbbbbb-bbbb-4bbb-8bbb-000000000099";
    const store = memoryStore(
      [],
      [],
      [GRANTER],
      [
        {
          id,
          user_id: GRANTER,
          message: null,
          status: "pending",
          created_at: "2026-12-14T09:00:00Z",
        },
      ],
    );
    const res = await appFor(GRANTER, store).request(
      `/api/review/requests/${id}`,
      post({ status: "approved" }),
    );
    expect(res.status).toBe(403);
  });
});
