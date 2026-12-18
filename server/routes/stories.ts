import {
  createStorySchema,
  reportStorySchema,
  STORIES_PER_DAY,
  STORIES_PER_TREE,
  STORY_HIDE_REPORTS,
  storiesQuerySchema,
  storyProblem,
  type Stories,
  type Story,
} from "@shared/schemas/story";
import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { getOrCreateProfile, supabaseProfileStore } from "../lib/profiles";
import { createAdminClient } from "../lib/supabase";

/*
 * Tree stories (mid-course review): a short note about a tree, signed only
 * with the writer's pseudonymous username.
 *
 *   GET    /api/stories?tree=ID     the tree's notes, newest first
 *   POST   /api/stories             { tree_id, body }: add one
 *   POST   /api/stories/:id/report  { reason }: report someone else's
 *   DELETE /api/stories/:id         take one's own back
 *
 * Nobody's user id leaves the server: a note comes with its username and
 * whether it is the asker's own. A note with a link, an email address or a
 * phone number is refused, so a note cannot point at a person. A note the
 * asker reported is not shown to them again; STORY_HIDE_REPORTS reports
 * hide it from everyone (hidden_at), for the Hasadna's people to look at.
 */

/** The most notes one tree shows. */
const SHOWN = 50;
const DAY_MS = 86_400_000;

type StoryRow = {
  id: string;
  user_id: string;
  body: string;
  created_at: string;
};

export const stories = new Hono<AppEnv>()
  .get("/", validate("query", storiesQuerySchema), async (c) => {
    const userId = c.get("user").id;
    const { tree } = c.req.valid("query");
    const db = createAdminClient(c.env);

    const { data: rows, error } = await db
      .from("tree_stories")
      .select("id, user_id, body, created_at")
      .eq("tree_id", tree)
      .is("hidden_at", null)
      .order("created_at", { ascending: false })
      .limit(SHOWN)
      .returns<StoryRow[]>();
    if (error) return fail(c, 500, "server_error", "Could not read stories");

    const ids = rows.map((row) => row.id);
    const reported = new Set<string>();
    if (ids.length > 0) {
      const { data, error: reportsError } = await db
        .from("tree_story_reports")
        .select("story_id")
        .eq("user_id", userId)
        .in("story_id", ids)
        .returns<{ story_id: string }[]>();
      if (reportsError)
        return fail(c, 500, "server_error", "Could not read stories");
      for (const row of data) reported.add(row.story_id);
    }

    const writers = [...new Set(rows.map((row) => row.user_id))];
    const names = new Map<string, string>();
    if (writers.length > 0) {
      const { data, error: namesError } = await db
        .from("profiles")
        .select("id, username")
        .in("id", writers)
        .returns<{ id: string; username: string }[]>();
      if (namesError)
        return fail(c, 500, "server_error", "Could not read stories");
      for (const row of data) names.set(row.id, row.username);
    }

    // Hidden ones count too: hiding a note does not free its place.
    const { data: own, error: ownError } = await db
      .from("tree_stories")
      .select("id")
      .eq("tree_id", tree)
      .eq("user_id", userId)
      .returns<{ id: string }[]>();
    if (ownError) return fail(c, 500, "server_error", "Could not read stories");

    const body: Stories = {
      stories: rows.flatMap((row): Story[] => {
        const username = names.get(row.user_id);
        if (!username || reported.has(row.id)) return [];
        return [
          {
            id: row.id,
            body: row.body,
            username,
            created_at: row.created_at,
            mine: row.user_id === userId,
          },
        ];
      }),
      can_add: own.length < STORIES_PER_TREE,
    };
    return c.json(body);
  })

  .post("/", validate("json", createStorySchema), async (c) => {
    const userId = c.get("user").id;
    const { tree_id, body } = c.req.valid("json");
    const problem = storyProblem(body);
    if (problem === "link")
      return fail(c, 400, "story_link", "A story cannot have a link");
    if (problem === "contact")
      return fail(
        c,
        400,
        "story_contact",
        "A story cannot have contact details",
      );

    const db = createAdminClient(c.env);
    const since = new Date(Date.now() - DAY_MS).toISOString();
    const { data: recent, error } = await db
      .from("tree_stories")
      .select("id, tree_id")
      .eq("user_id", userId)
      .gte("created_at", since)
      .returns<{ id: string; tree_id: string }[]>();
    if (error) return fail(c, 500, "server_error", "Could not save the story");
    if (recent.length >= STORIES_PER_DAY)
      return fail(c, 429, "too_many_stories", "Enough stories for today");

    const { data: own, error: ownError } = await db
      .from("tree_stories")
      .select("id")
      .eq("tree_id", tree_id)
      .eq("user_id", userId)
      .returns<{ id: string }[]>();
    if (ownError)
      return fail(c, 500, "server_error", "Could not save the story");
    if (own.length >= STORIES_PER_TREE)
      return fail(c, 409, "already_told", "One story per tree");

    // The username the note is shown with, made now if this is the first.
    const profile = await getOrCreateProfile(supabaseProfileStore(db), userId);
    const { data: saved, error: insertError } = await db
      .from("tree_stories")
      .insert({ user_id: userId, tree_id, body })
      .select("id, created_at")
      .single<{ id: string; created_at: string }>();
    if (insertError)
      return fail(c, 500, "server_error", "Could not save the story");

    const story: Story = {
      id: saved.id,
      body,
      username: profile.username,
      created_at: saved.created_at,
      mine: true,
    };
    return c.json(story, 201);
  })

  .post("/:id/report", validate("json", reportStorySchema), async (c) => {
    const userId = c.get("user").id;
    const id = c.req.param("id");
    const { reason } = c.req.valid("json");
    const db = createAdminClient(c.env);

    const { data: story, error } = await db
      .from("tree_stories")
      .select("id, user_id")
      .eq("id", id)
      .is("hidden_at", null)
      .maybeSingle<{ id: string; user_id: string }>();
    if (error) return fail(c, 500, "server_error", "Could not report");
    if (!story) return fail(c, 404, "not_found", "No such story");
    if (story.user_id === userId)
      return fail(c, 400, "own_story", "Delete your own story instead");

    const { error: insertError } = await db
      .from("tree_story_reports")
      .insert({ story_id: id, user_id: userId, reason });
    if (insertError) {
      if (insertError.code === "23505")
        return fail(c, 409, "already_reported", "Already reported");
      return fail(c, 500, "server_error", "Could not report");
    }

    const { data: reports, error: countError } = await db
      .from("tree_story_reports")
      .select("user_id")
      .eq("story_id", id)
      .returns<{ user_id: string }[]>();
    if (countError) return fail(c, 500, "server_error", "Could not report");
    const hidden = reports.length >= STORY_HIDE_REPORTS;
    if (hidden) {
      const { error: hideError } = await db
        .from("tree_stories")
        .update({ hidden_at: new Date().toISOString() })
        .eq("id", id);
      if (hideError) return fail(c, 500, "server_error", "Could not report");
    }
    return c.json({ hidden }, 201);
  })

  .delete("/:id", async (c) => {
    const userId = c.get("user").id;
    const db = createAdminClient(c.env);
    const { data, error } = await db
      .from("tree_stories")
      .delete()
      .eq("id", c.req.param("id"))
      .eq("user_id", userId)
      .select("id")
      .returns<{ id: string }[]>();
    if (error) return fail(c, 500, "server_error", "Could not delete");
    if (data.length === 0) return fail(c, 404, "not_found", "No such story");
    return c.body(null, 204);
  });
