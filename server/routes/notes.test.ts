import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppEnv } from "../env";
import { notes } from "./notes";

/* What these guard: every query is held to the caller's own rows. */

type Row = Record<string, unknown> & { user_id: string; tree_id: string };
let rows: Row[] = [];

/** Enough of the Supabase client to really filter a list of rows. */
function from() {
  let picked = [...rows];
  let op: "read" | "delete" = "read";
  const builder = {
    select: () => builder,
    order: () => builder,
    limit: () => builder,
    returns: () => builder,
    delete: () => ((op = "delete"), builder),
    eq: (column: string, value: unknown) => {
      picked = picked.filter((row) => row[column] === value);
      return builder;
    },
    upsert: (row: Row) => {
      const old = rows.find(
        (r) => r.user_id === row.user_id && r.tree_id === row.tree_id,
      );
      if (old) Object.assign(old, row);
      else rows.push(row);
      picked = [old ?? row];
      return builder;
    },
    single: async () => ({ data: picked[0], error: null }),
    then: (resolve: (v: unknown) => void) => {
      if (op === "delete") rows = rows.filter((row) => !picked.includes(row));
      resolve({ data: picked, error: null });
    },
  };
  return builder;
}

vi.mock("../lib/supabase", () => ({ createAdminClient: () => ({ from }) }));

const TREE = "8G4P3RC6+ABC";
const as =
  (id: string) =>
  (path: string, method = "GET", body?: unknown) =>
    new Hono<AppEnv>()
      .use(async (c, next) => {
        c.set("user", { id });
        await next();
      })
      .route("/", notes)
      .request(path, {
        method,
        ...(body
          ? {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }
          : {}),
      });
const me = as("me");
const other = as("other");
const path = `/${encodeURIComponent(TREE)}`;
const texts = async (who: typeof me) =>
  ((await (await who("/")).json()) as { notes: { text: string }[] }).notes.map(
    (note) => note.text,
  );

beforeEach(() => {
  rows = [];
});

describe("/api/notes", () => {
  it("shows a note to its writer and nobody else", async () => {
    expect((await me(path, "PUT", { text: "  first kiss " })).status).toBe(200);
    expect(await texts(me)).toEqual(["first kiss"]);
    expect(await texts(other)).toEqual([]);
    expect((await me("/")).headers.get("Cache-Control")).toBe("no-store");
  });

  it("writes over one's own note, and only that", async () => {
    await other(path, "PUT", { text: "theirs" });
    await me(path, "PUT", { text: "one" });
    await me(path, "PUT", { text: "two" });
    expect(await texts(me)).toEqual(["two"]);
    expect(await texts(other)).toEqual(["theirs"]);
  });

  it("deletes one's own note, and only that", async () => {
    await other(path, "PUT", { text: "theirs" });
    await me(path, "PUT", { text: "mine" });
    expect((await me(path, "DELETE")).status).toBe(204);
    expect(await texts(me)).toEqual([]);
    expect(await texts(other)).toEqual(["theirs"]);
  });

  it("refuses an empty or endless note", async () => {
    expect((await me(path, "PUT", { text: "   " })).status).toBe(400);
    expect((await me(path, "PUT", { text: "x".repeat(1001) })).status).toBe(
      400,
    );
  });
});
