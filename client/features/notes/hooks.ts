import { isDemoTree } from "@shared/demo";
import type { SaveNoteInput, TreeNote, TreeNotes } from "@shared/schemas/note";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";

/*
 * The person's own notes on trees (server/routes/notes.ts). Kept in memory
 * under their id, never on the device.
 */

const notesKey = (userId: string | undefined) => ["notes", userId] as const;

export function useNotes() {
  const { user } = useAuth();
  return useQuery({
    queryKey: notesKey(user?.id),
    queryFn: ({ signal }) => api<TreeNotes>("/api/notes", { signal }),
    enabled: Boolean(user),
  });
}

const pathOf = (treeId: string) => `/api/notes/${encodeURIComponent(treeId)}`;

export function useSaveNote() {
  const client = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({
      treeId,
      ...body
    }: SaveNoteInput & { treeId: string }): Promise<unknown> =>
      // Nothing about a demo tree is kept.
      isDemoTree(treeId)
        ? null
        : api<TreeNote>(pathOf(treeId), { method: "PUT", body }),
    onSuccess: () => client.invalidateQueries({ queryKey: notesKey(user?.id) }),
  });
}

export function useDeleteNote() {
  const client = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: (treeId: string) =>
      api<unknown>(pathOf(treeId), { method: "DELETE" }),
    onSuccess: () => client.invalidateQueries({ queryKey: notesKey(user?.id) }),
  });
}
