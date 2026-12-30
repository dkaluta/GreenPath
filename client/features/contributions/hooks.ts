import type {
  AddContributionPhotoInput,
  AddedPhoto,
  Contribution,
  CreateContributionInput,
  NearbyContributions,
} from "@shared/schemas/contribution";
import { demoContribution, isDemoTree } from "@shared/demo";
import { isApiError } from "@shared/index";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, ApiRequestError } from "../../lib/api";
import { supabase } from "../../lib/supabase";
import type { UploadedPhoto } from "../verifications/hooks";

/*
 * Talking to POST /api/uploads and POST /api/contributions for "report a
 * tree". See supabase/migrations/20261201120000_tree_contributions.sql.
 */

/**
 * Uploads a photo through POST /api/uploads, reporting progress from 0 to 1.
 *
 * XMLHttpRequest rather than api(), because fetch() cannot report upload
 * progress. Same token and same errors as api().
 */
export async function uploadPhoto(
  file: File,
  onProgress: (share: number) => void,
  signal: AbortSignal,
): Promise<UploadedPhoto> {
  const { data } = await supabase.auth.getSession();
  signal.throwIfAborted();
  const token = data.session?.access_token;
  const form = new FormData();
  form.append("file", file);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/uploads");
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.responseType = "json";
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      const payload: unknown = xhr.response;
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(1);
        resolve(payload as UploadedPhoto);
      } else if (isApiError(payload)) {
        reject(
          new ApiRequestError(
            xhr.status,
            payload.error.code,
            payload.error.message,
          ),
        );
      } else {
        reject(
          new ApiRequestError(
            xhr.status,
            "unexpected_error",
            `The server returned ${xhr.status}.`,
          ),
        );
      }
    };
    xhr.onerror = () =>
      reject(new ApiRequestError(0, "network_error", "No connection."));
    xhr.onabort = () => reject(new DOMException("Cancelled", "AbortError"));
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(form);
  });
}

/**
 * Sends a report, except a report of one of demo mode's made-up trees
 * (shared/demo.ts): that one is answered here and never leaves the device.
 */
export function sendContribution(
  input: CreateContributionInput,
  post: (input: CreateContributionInput) => Promise<Contribution> = (body) =>
    api<Contribution>("/api/contributions", { method: "POST", body }),
): Promise<Contribution> {
  if (isDemoTree(input.tree_id))
    return Promise.resolve(demoContribution(input));
  return post(input);
}

/** Sends the report, once its photo is uploaded. */
export function useCreateContribution() {
  return useMutation({
    mutationFn: (input: CreateContributionInput) => sendContribution(input),
  });
}

/** The reports near a point that a photo could be added to. */
export function useNearbyReports(point: { lat: number; lng: number } | null) {
  const key = point ? `${point.lat.toFixed(5)},${point.lng.toFixed(5)}` : "";
  return useQuery({
    queryKey: ["contributions", "near", key],
    queryFn: ({ signal }) =>
      api<NearbyContributions>(
        `/api/contributions/near?lat=${point!.lat}&lng=${point!.lng}`,
        { signal },
      ),
    enabled: point !== null,
    staleTime: 60 * 1000,
  });
}

/** Adds another angle to a report, once its photo is uploaded. */
export function useAddReportPhoto() {
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: AddContributionPhotoInput;
    }) =>
      api<AddedPhoto>(`/api/contributions/${id}/photos`, {
        method: "POST",
        body: input,
      }),
  });
}
