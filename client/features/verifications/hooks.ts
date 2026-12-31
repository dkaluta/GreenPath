import { demoVerification, isDemoTree } from "@shared/demo";
import type {
  CreateVerificationInput,
  Verification,
} from "@shared/schemas/verification";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { UploadedPhoto } from "./flow";

export type { UploadedPhoto } from "./flow";

/** Uploads one photo through POST /api/uploads. */
export function useUploadPhoto() {
  return useMutation({
    mutationFn: (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      return api<UploadedPhoto>("/api/uploads", { method: "POST", formData });
    },
  });
}

/**
 * Takes back a photo just uploaded but never sent with anything (the
 * camera's "delete"). Best effort: a copy left behind is never shown.
 */
export function discardUpload(path: string) {
  return api("/api/uploads", { method: "DELETE", body: { path } }).catch(
    () => undefined,
  );
}

/**
 * Sends the answer about a tree. One about a demo tree (shared/demo.ts) is
 * answered here and never sent, and its photo is deleted.
 */
export async function sendVerification(
  input: CreateVerificationInput,
): Promise<Verification> {
  if (isDemoTree(input.tree_id)) {
    if (input.tree_photo_path) void discardUpload(input.tree_photo_path);
    return demoVerification(input);
  }
  return api<Verification>("/api/verifications", {
    method: "POST",
    body: input,
  });
}

/** Records the answer to "is it the same tree?". */
export function useCreateVerification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: sendVerification,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["collection"] });
      // The trees still waiting for a name.
      void queryClient.invalidateQueries({ queryKey: ["unidentified"] });
    },
  });
}
