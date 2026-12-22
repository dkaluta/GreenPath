import {
  createStorySchema,
  freshFix,
  nearTree,
  rankStories,
  reportStorySchema,
  STORIES_PER_DAY,
  STORIES_PER_PERSON,
  STORY_HIDE_REPORTS,
  STORY_NEAR_M,
  storiesQuerySchema,
  type Stories,
  type Story,
  type StoryTrees,
} from "@shared/schemas/story";
import { treesQuerySchema } from "@shared/schemas/tree";
import { Hono, type Context } from "hono";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { getOrCreateProfile, supabaseProfileStore } from "../lib/profiles";
import { cityIdAt } from "../lib/routing/cities";
import { createAdminClient } from "../lib/supabase";
import { findTrees } from "./trees";

/*
 * Tree stories (mid-course review): a short note about a tree, built from
 * set phrases (shared/schemas/story.ts). No free text is ever taken or
 * stored, and a note is shown with no sign of who wrote it: not a name,
 * not a username. Only its writer is told it is theirs (`mine`).
 *
 *   GET    /api/stories?tree=ID        the tree's notes, best first
 *   GET    /api/stories/trees?bbox=    trees in a box that have notes
 *   POST   /api/stories                add one, standing by the tree
 *   POST   /api/stories/:id/helpful    mark someone else's note helpful
 *   DELETE /api/stories/:id/helpful    take the mark back
 *   POST   /api/stories/:id/report     report someone else's note
 *   DELETE /api/stories/:id            take one's own back
 *
 * Nobody's user id or username leaves the server with a note. A note is
 * written from a fresh, precise location within STORY_NEAR_M of the tree, one per person per tree, a few per tree. Notes
 * nobody marks helpful fade and free their place (rankStories). Each mark
 * is a leaderboard point for the writer, up to three a note
 * (20261218140000_story_points.sql). A note the asker reported is not
 * shown to them again; STORY_HIDE_REPORTS reports hide it from everyone.
 */

const DAY_MS = 86_400_000;
/** The most marks the map gets for one box. */
const MARKS = 500;
/** Degrees around the person to look for the tree in: about 60 m. */
const LOOK_DEG = 0.0006;

type StoryRow = {
  id: string;
  user_id: string;
  template: string;
  words: Record<string, string>;
  created_at: string;
};

type Db = ReturnType<typeof createAdminClient>;

/** Of these notes, who marked which helpful. */
async function helpfulMarks(db: Db, ids: string[]) {
  const marks = new Map<string, Set<string>>();
  if (ids.length === 0) return marks;
  const { data, error } = await db
    .from("tree_story_helpful")
    .select("story_id, user_id")
    .in("story_id", ids)
    .returns<{ story_id: string; user_id: string }[]>();
  if (error) throw error;
  for (const row of data) {
    const set = marks.get(row.story_id) ?? new Set<string>();
    set.add(row.user_id);
    marks.set(row.story_id, set);
  }
  return marks;
}

/** A tree's notes that are not hidden, with how many found each helpful. */
async function treeStories(db: Db, treeId: string) {
  const { data: rows, error } = await db
    .from("tree_stories")
    .select("id, user_id, template, words, created_at")
    .eq("tree_id", treeId)
    .is("hidden_at", null)
    .returns<StoryRow[]>();
  if (error) throw error;
  const marks = await helpfulMarks(
    db,
    rows.map((row) => row.id),
  );
  return rows.map((row) => ({
    ...row,
    marks: marks.get(row.id) ?? new Set<string>(),
    helpful: marks.get(row.id)?.size ?? 0,
  }));
}

/** The note, if it is shown, for marking or reporting it. */
async function shownStory(db: Db, id: string) {
  const { data, error } = await db
    .from("tree_stories")
    .select("id, user_id")
    .eq("id", id)
    .is("hidden_at", null)
    .maybeSingle<{ id: string; user_id: string }>();
  if (error) throw error;
  return data;
}

/**
 * The tree the person says they stand by, from the tree data around them,
 * if their fix is fresh and they are within STORY_NEAR_M of it; else the
 * error to answer with. Tree stories and access phrases (./access.ts)
 * both ask it.
 */
export async function treeHere(
  c: Context<AppEnv>,
  input: {
    tree_id: string;
    location: { lat: number; lng: number };
    located_at: string;
  },
) {
  if (!freshFix(input.located_at))
    return {
      ok: false as const,
      response: fail(c, 400, "stale_location", "The location is too old"),
    };
  const { lat, lng } = input.location;
  const found = await findTrees(c.env, [
    lng - LOOK_DEG,
    lat - LOOK_DEG,
    lng + LOOK_DEG,
    lat + LOOK_DEG,
  ]);
  const tree = found.trees.find((t) => t.id === input.tree_id);
  if (!tree || !nearTree(input.location, tree))
    return {
      ok: false as const,
      response: fail(
        c,
        400,
        "too_far",
        `Stand within ${STORY_NEAR_M} m of the tree`,
      ),
    };
  return { ok: true as const, tree };
}

const failed = (c: Context<AppEnv>) =>
  fail(c, 500, "server_error", "Could not read or save the notes");

export const stories = new Hono<AppEnv>()
  .get("/", validate("query", storiesQuerySchema), async (c) => {
    const userId = c.get("user").id;
    const { tree } = c.req.valid("query");
    const db = createAdminClient(c.env);
    try {
      const rows = await treeStories(db, tree);
      const ranked = rankStories(rows);

      const ids = rows.map((row) => row.id);
      const reported = new Set<string>();
      if (ids.length > 0) {
        const { data, error } = await db
          .from("tree_story_reports")
          .select("story_id")
          .eq("user_id", userId)
          .in("story_id", ids)
          .returns<{ story_id: string }[]>();
        if (error) throw error;
        for (const row of data) reported.add(row.story_id);
      }

      // Hidden ones count too: hiding a note does not free the writer.
      const { data: own, error: ownError } = await db
        .from("tree_stories")
        .select("id")
        .eq("tree_id", tree)
        .eq("user_id", userId)
        .returns<{ id: string }[]>();
      if (ownError) throw ownError;

      const body: Stories = {
        stories: ranked.shown.flatMap(({ story, faded }): Story[] => {
          if (reported.has(story.id)) return [];
          return [
            {
              id: story.id,
              template: story.template,
              words: story.words,
              created_at: story.created_at,
              helpful: story.helpful,
              marked: story.marks.has(userId),
              mine: story.user_id === userId,
              faded,
            },
          ];
        }),
        can_add: own.length < STORIES_PER_PERSON && !ranked.full,
        full: ranked.full,
      };
      return c.json(body);
    } catch {
      return failed(c);
    }
  })

  .get("/trees", validate("query", treesQuerySchema), async (c) => {
    const [west, south, east, north] = c.req.valid("query").bbox;
    const db = createAdminClient(c.env);
    const { data, error } = await db
      .from("tree_stories")
      .select("tree_id, lat, lng")
      .is("hidden_at", null)
      .gte("lat", south)
      .lte("lat", north)
      .gte("lng", west)
      .lte("lng", east)
      .limit(MARKS)
      .returns<StoryTrees["trees"]>();
    if (error) return failed(c);
    const seen = new Set<string>();
    const body: StoryTrees = {
      trees: data.filter((row) => {
        if (seen.has(row.tree_id)) return false;
        seen.add(row.tree_id);
        return true;
      }),
    };
    return c.json(body);
  })

  .post("/", validate("json", createStorySchema), async (c) => {
    const userId = c.get("user").id;
    const input = c.req.valid("json");
    const here = await treeHere(c, input);
    if (!here.ok) return here.response;
    const { tree } = here;

    const db = createAdminClient(c.env);
    try {
      const since = new Date(Date.now() - DAY_MS).toISOString();
      const { data: recent, error } = await db
        .from("tree_stories")
        .select("id")
        .eq("user_id", userId)
        .gte("created_at", since)
        .returns<{ id: string }[]>();
      if (error) throw error;
      if (recent.length >= STORIES_PER_DAY)
        return fail(c, 429, "too_many_stories", "Enough notes for today");

      const { data: own, error: ownError } = await db
        .from("tree_stories")
        .select("id")
        .eq("tree_id", tree.id)
        .eq("user_id", userId)
        .returns<{ id: string }[]>();
      if (ownError) throw ownError;
      if (own.length >= STORIES_PER_PERSON)
        return fail(c, 409, "already_told", "One note per tree");

      if (rankStories(await treeStories(db, tree.id)).full)
        return fail(c, 409, "tree_full", "This tree has enough notes");

      // Not shown with the note: the profile is what puts the writer on
      // the leaderboard when the note is marked helpful.
      await getOrCreateProfile(supabaseProfileStore(db), userId);
      const { data: saved, error: insertError } = await db
        .from("tree_stories")
        .insert({
          user_id: userId,
          tree_id: tree.id,
          lat: tree.lat,
          lng: tree.lng,
          city: cityIdAt({ lat: tree.lat, lng: tree.lng }),
          template: input.template,
          words: input.words,
        })
        .select("id, created_at")
        .single<{ id: string; created_at: string }>();
      if (insertError) {
        // Two sends at once: the unique (tree, person) index says no.
        if (insertError.code === "23505")
          return fail(c, 409, "already_told", "One note per tree");
        throw insertError;
      }

      const story: Story = {
        id: saved.id,
        template: input.template,
        words: input.words,
        created_at: saved.created_at,
        helpful: 0,
        marked: false,
        mine: true,
        faded: false,
      };
      return c.json(story, 201);
    } catch {
      return failed(c);
    }
  })

  .post("/:id/helpful", async (c) => {
    const userId = c.get("user").id;
    const id = c.req.param("id");
    const db = createAdminClient(c.env);
    try {
      const story = await shownStory(db, id);
      if (!story) return fail(c, 404, "not_found", "No such note");
      if (story.user_id === userId)
        return fail(c, 400, "own_story", "Not your own note");
      const { error } = await db
        .from("tree_story_helpful")
        .insert({ story_id: id, user_id: userId });
      // Marked already: that is fine, it stays marked.
      if (error && error.code !== "23505") throw error;
      return c.json({ marked: true }, 201);
    } catch {
      return failed(c);
    }
  })

  .delete("/:id/helpful", async (c) => {
    const userId = c.get("user").id;
    const db = createAdminClient(c.env);
    const { error } = await db
      .from("tree_story_helpful")
      .delete()
      .eq("story_id", c.req.param("id"))
      .eq("user_id", userId);
    if (error) return failed(c);
    return c.body(null, 204);
  })

  .post("/:id/report", validate("json", reportStorySchema), async (c) => {
    const userId = c.get("user").id;
    const id = c.req.param("id");
    const { reason } = c.req.valid("json");
    const db = createAdminClient(c.env);
    try {
      const story = await shownStory(db, id);
      if (!story) return fail(c, 404, "not_found", "No such note");
      if (story.user_id === userId)
        return fail(c, 400, "own_story", "Delete your own note instead");

      const { error: insertError } = await db
        .from("tree_story_reports")
        .insert({ story_id: id, user_id: userId, reason });
      if (insertError) {
        if (insertError.code === "23505")
          return fail(c, 409, "already_reported", "Already reported");
        throw insertError;
      }

      const { data: reports, error: countError } = await db
        .from("tree_story_reports")
        .select("user_id")
        .eq("story_id", id)
        .returns<{ user_id: string }[]>();
      if (countError) throw countError;
      const hidden = reports.length >= STORY_HIDE_REPORTS;
      if (hidden) {
        const { error: hideError } = await db
          .from("tree_stories")
          .update({ hidden_at: new Date().toISOString() })
          .eq("id", id);
        if (hideError) throw hideError;
      }
      return c.json({ hidden }, 201);
    } catch {
      return failed(c);
    }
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
    if (error) return failed(c);
    if (data.length === 0) return fail(c, 404, "not_found", "No such note");
    return c.body(null, 204);
  });
