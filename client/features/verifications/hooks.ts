import type {
  CreateVerificationInput,
  Verification,
} from "@shared/schemas/verification";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";

export type UploadedPhoto = {
  path: string;
  url: string | null;
  /** Where the phone was when it was taken, if it shared that. */
  geotag?: { lat: number; lng: number; accuracy_m: number } | null;
};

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

/** Records the answer to "is it the same tree?". */
export function useCreateVerification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateVerificationInput) =>
      api<Verification>("/api/verifications", { method: "POST", body: input }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["collection"] });
      // The trees still waiting for a name.
      void queryClient.invalidateQueries({ queryKey: ["unidentified"] });
    },
  });
}
