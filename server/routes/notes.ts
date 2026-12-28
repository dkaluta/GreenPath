import {
  noteParamSchema,
  saveNoteSchema,
  type TreeNote,
  type TreeNotes,
} from "@shared/schemas/note";
import { Hono, type Context } from "hono";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { createAdminClient } from "../lib/supabase";

/*
 * A person's notes on trees: free text that nobody else is ever shown.
 *
 *   GET    /api/notes         one's own, the latest first
 *   PUT    /api/notes/:tree   write one, over the one before
 *   DELETE /api/notes/:tree   delete it
 *
 * The server's key can read every row, so every query here is held to the
 * caller's own id. There is no way to ask for somebody else's, no count of
 * them, and they are in no export. The text is never logged.
 */

const COLUMNS = "tree_id, text, species, updated_at";
/** Plenty for one person; keeps a runaway account from costing a lot. */
const ROW_LIMIT = 1000;

const failed = (c: Context<AppEnv>, code: string | undefined) => {
  console.error("tree notes failed:", code);
  return fail(c, 500, "database_error", "Could not read or save the note.");
};

export const notes = new Hono<AppEnv>()
  .get("/", async (c) => {
    const { data, error } = await createAdminClient(c.env)
      .from("tree_notes")
      .select(COLUMNS)
      .eq("user_id", c.get("user").id)
      .order("updated_at", { ascending: false })
      .limit(ROW_LIMIT)
      .returns<TreeNote[]>();
    if (error) return failed(c, error.code);
    // Not kept by anything on the way, or by the browser after signing out.
    c.header("Cache-Control", "no-store");
    return c.json({ notes: data } satisfies TreeNotes);
  })

  .put(
    "/:tree",
    validate("param", noteParamSchema),
    validate("json", saveNoteSchema),
    async (c) => {
      const { text, species } = c.req.valid("json");
      const { data, error } = await createAdminClient(c.env)
        .from("tree_notes")
        .upsert(
          {
            user_id: c.get("user").id,
            tree_id: c.req.valid("param").tree,
            text,
            // Left as it was when not sent.
            ...(species ? { species } : {}),
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,tree_id" },
        )
        .select(COLUMNS)
        .single<TreeNote>();
      if (error) return failed(c, error.code);
      return c.json(data);
    },
  )

  .delete("/:tree", validate("param", noteParamSchema), async (c) => {
    const { error } = await createAdminClient(c.env)
      .from("tree_notes")
      .delete()
      .eq("user_id", c.get("user").id)
      .eq("tree_id", c.req.valid("param").tree);
    if (error) return failed(c, error.code);
    return c.body(null, 204);
  });
