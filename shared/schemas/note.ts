import { z } from "zod";
import { treeIdSchema } from "./report";

/*
 * Notes on trees: free text for the writer alone (server/routes/notes.ts).
 */

export const NOTE_MAX_LENGTH = 1000;

export const noteParamSchema = z.object({ tree: treeIdSchema });

export const saveNoteSchema = z.object({
  text: z.string().trim().min(1).max(NOTE_MAX_LENGTH),
  /** What the tree is, to name it in the person's list. */
  species: z.string().trim().min(1).max(200).nullish(),
});
export type SaveNoteInput = z.infer<typeof saveNoteSchema>;

export type TreeNote = {
  tree_id: string;
  text: string;
  species: string | null;
  updated_at: string;
};
export type TreeNotes = { notes: TreeNote[] };
