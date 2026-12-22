import {
  ACCESS_PER_DAY,
  ACCESS_PER_PERSON,
  accessPoints,
  accessQuerySchema,
  createAccessSchema,
  isConfirmed,
  type AccessRow,
  type TreeAccessList,
} from "@shared/schemas/access";
import { Hono, type Context } from "hono";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { createAdminClient } from "../lib/supabase";
import { treeHere } from "./stories";

/*
 * Access phrases (shared/schemas/access.ts): what the pavement by a tree is
 * like for a stroller or a walker, from a small fixed set. The same rules
 * as tree stories (./stories.ts): no free text, said only standing by the
 * tree, one per person per tree, and shown with no sign of who said it,
 * only how many people did. Only the asker is told which one is theirs.
 *
 *   GET    /api/access?tree=ID   the tree's phrases, most said first
 *   POST   /api/access           say one, standing by the tree; saying the
 *                                phrase someone else said confirms it, and
 *                                saying one's own again keeps it fresh
 *   DELETE /api/access?tree=ID   take one's own back
 *
 * Step-free routes show them as warnings, and go round a phrase once
 * ACCESS_CONFIRMED_BY people say it (server/lib/routing/access.ts).
 */

const DAY_MS = 86_400_000;

type Db = ReturnType<typeof createAdminClient>;

async function treeRows(db: Db, treeId: string) {
  const { data, error } = await db
    .from("tree_access_notes")
    .select("user_id, tree_id, lat, lng, phrase, created_at")
    .eq("tree_id", treeId)
    .returns<AccessRow[]>();
  if (error) throw error;
  return data;
}

/** The tree's phrases as the asker sees them. */
function listFor(rows: AccessRow[], userId: string): TreeAccessList {
  const own = rows.find((row) => row.user_id === userId);
  const phrases = accessPoints(rows)
    .map((point) => ({
      phrase: point.phrase,
      people: point.people,
      confirmed: isConfirmed(point.people),
      mine: own?.phrase === point.phrase,
    }))
    .sort((a, b) => b.people - a.people);
  return { phrases, can_add: !own };
}

const failed = (c: Context<AppEnv>) =>
  fail(c, 500, "server_error", "Could not read or save the phrases");

export const access = new Hono<AppEnv>()
  .get("/", validate("query", accessQuerySchema), async (c) => {
    const db = createAdminClient(c.env);
    try {
      const rows = await treeRows(db, c.req.valid("query").tree);
      return c.json(listFor(rows, c.get("user").id));
    } catch {
      return failed(c);
    }
  })

  .post("/", validate("json", createAccessSchema), async (c) => {
    const userId = c.get("user").id;
    const input = c.req.valid("json");
    const here = await treeHere(c, input);
    if (!here.ok) return here.response;
    const { tree } = here;

    const db = createAdminClient(c.env);
    try {
      const rows = await treeRows(db, tree.id);
      const own = rows.filter((row) => row.user_id === userId);
      // Saying one's own phrase again, standing there: it still holds.
      if (own.some((row) => row.phrase === input.phrase)) {
        const { error } = await db
          .from("tree_access_notes")
          .update({ created_at: new Date().toISOString() })
          .eq("tree_id", tree.id)
          .eq("user_id", userId);
        if (error) throw error;
        return c.json(listFor(await treeRows(db, tree.id), userId));
      }
      if (own.length >= ACCESS_PER_PERSON)
        return fail(c, 409, "already_told", "One phrase per tree");

      const since = new Date(Date.now() - DAY_MS).toISOString();
      const { data: recent, error } = await db
        .from("tree_access_notes")
        .select("id")
        .eq("user_id", userId)
        .gte("created_at", since)
        .returns<{ id: string }[]>();
      if (error) throw error;
      if (recent.length >= ACCESS_PER_DAY)
        return fail(c, 429, "too_many_stories", "Enough for today");

      const { error: insertError } = await db.from("tree_access_notes").insert({
        user_id: userId,
        tree_id: tree.id,
        lat: tree.lat,
        lng: tree.lng,
        phrase: input.phrase,
      });
      if (insertError) {
        // Two sends at once: the unique (tree, person) index says no.
        if (insertError.code === "23505")
          return fail(c, 409, "already_told", "One phrase per tree");
        throw insertError;
      }
      return c.json(listFor(await treeRows(db, tree.id), userId), 201);
    } catch {
      return failed(c);
    }
  })

  .delete("/", validate("query", accessQuerySchema), async (c) => {
    const db = createAdminClient(c.env);
    const { data, error } = await db
      .from("tree_access_notes")
      .delete()
      .eq("tree_id", c.req.valid("query").tree)
      .eq("user_id", c.get("user").id)
      .select("id")
      .returns<{ id: string }[]>();
    if (error) return failed(c);
    if (data.length === 0) return fail(c, 404, "not_found", "No such phrase");
    return c.body(null, 204);
  });
