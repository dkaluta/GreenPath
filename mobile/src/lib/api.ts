import {
  areaChallengesSchema,
  type AreaChallenges,
} from "@shared/schemas/areaChallenge";
import {
  storiesSchema,
  storySchema,
  storyTreesSchema,
  type CreateStoryInput,
  type Stories,
  type Story,
  type StoryReportReason,
  type StoryTrees,
} from "@shared/schemas/story";
import {
  treeAccessListSchema,
  type CreateAccessInput,
  type TreeAccessList,
} from "@shared/schemas/access";
import { demoContribution, isDemoTree } from "@shared/demo";
import {
  collectionSchema,
  type Collection,
} from "@shared/schemas/verification";
import {
  profileSchema,
  type Address,
  type Profile,
} from "@shared/schemas/profile";
import {
  placesResponseSchema,
  type PlacesResponse,
} from "@shared/schemas/places";
import {
  citiesResponseSchema,
  type CitiesResponse,
} from "@shared/schemas/city";
import {
  routesResponseSchema,
  type RouteRequest,
  type RoutesResponse,
} from "@shared/schemas/route";
import {
  coverageResponseSchema,
  type CoverageResponse,
} from "@shared/schemas/coverage";
import type { CreateReportInput } from "@shared/schemas/report";
import { whereResponseSchema, type WhereResponse } from "@shared/schemas/where";
import {
  weatherResponseSchema,
  type WeatherResponse,
} from "@shared/schemas/weather";
import { treesResponseSchema, type TreesResponse } from "@shared/schemas/tree";
import {
  contributionSchema,
  type Contribution,
  type CreateContributionInput,
  addedPhotoSchema,
  nearbyContributionsSchema,
  type AddContributionPhotoInput,
  type AddedPhoto,
  type NearbyContributions,
} from "@shared/schemas/contribution";
import { isApiError } from "@shared/index";
import Constants from "expo-constants";
import { ApiRequestError, createClient } from "./client";

export { ApiRequestError } from "./client";

/*
 * Every call the phone app makes to the GreenPath API is in this file, so
 * when the API changes (Israel-wide routing is on its way) there is one
 * place to follow it. The shapes are the zod schemas in shared/, the same
 * ones the Worker validates with; answers are checked against them, so a
 * change on the server shows up as a clear error here instead of a crash
 * deep in a screen.
 *
 * The API is at app.json's `extra.apiUrl`; set EXPO_PUBLIC_API_URL to use
 * another one (for example `npm run dev` on this computer:
 * EXPO_PUBLIC_API_URL=http://localhost:3000).
 */

export const API_URL: string =
  process.env.EXPO_PUBLIC_API_URL ??
  (Constants.expoConfig?.extra?.apiUrl as string | undefined) ??
  "https://app.greenpath.workers.dev";

let tokenSource: () => Promise<string | null> = async () => null;

/** Called by the sign-in code so requests carry the person's token. */
export function setTokenSource(source: () => Promise<string | null>) {
  tokenSource = source;
}

const request = createClient({
  baseUrl: API_URL,
  getToken: () => tokenSource(),
});

/** GET /api/cities: the cities with shade data. */
export async function getCities(signal?: AbortSignal): Promise<CitiesResponse> {
  return citiesResponseSchema.parse(await request("/api/cities", { signal }));
}

/** POST /api/routes: two to four shaded routes, shadiest first. */
/** Where shaded routes can be found: the cities, or the whole country. */
export async function getCoverage(
  signal?: AbortSignal,
): Promise<CoverageResponse> {
  return coverageResponseSchema.parse(
    await request("/api/coverage", { signal }),
  );
}

export async function getRoutes(
  body: RouteRequest,
  signal?: AbortSignal,
): Promise<RoutesResponse> {
  return routesResponseSchema.parse(
    await request("/api/routes", { method: "POST", body, signal }),
  );
}

/** GET /api/places: the server's search over the whole country. */
export async function getPlaces(
  params: URLSearchParams,
  signal?: AbortSignal,
): Promise<PlacesResponse> {
  return placesResponseSchema.parse(
    await request(`/api/places?${params}`, { signal }),
  );
}

/** GET /api/where: roughly where the request comes from, by its IP address. */
export async function getWhere(signal?: AbortSignal): Promise<WhereResponse> {
  return whereResponseSchema.parse(await request("/api/where", { signal }));
}

/** GET /api/weather: how it is outside, roughly where the request comes from. */
export async function getWeather(
  signal?: AbortSignal,
): Promise<WeatherResponse> {
  return weatherResponseSchema.parse(await request("/api/weather", { signal }));
}

/** GET /api/me: the signed-in person's username, made on the first call. */
export async function getMe(): Promise<Profile> {
  return profileSchema.parse(await request("/api/me"));
}

/** PATCH /api/me: how the app addresses the person, kept with the profile. */
export async function saveAddress(address: Address): Promise<void> {
  await request("/api/me", { method: "PATCH", body: { address } });
}

/**
 * POST /api/passkeys/:id: which provider made a new passkey (its AAGUID),
 * for the passkey list on the web's settings.
 */
export async function savePasskeyProvider(
  passkeyId: string,
  aaguid: string,
): Promise<void> {
  await request(`/api/passkeys/${passkeyId}`, {
    method: "POST",
    body: { aaguid },
  });
}

/** POST /api/me/username/reroll: a new generated username. */
export async function rerollUsername(): Promise<Profile> {
  return profileSchema.parse(
    await request("/api/me/username/reroll", { method: "POST" }),
  );
}

/** GET /api/collection: the species collected and the streets helped. */
export async function getCollection(signal?: AbortSignal): Promise<Collection> {
  return collectionSchema.parse(await request("/api/collection", { signal }));
}

/** GET /api/challenges/area: an already mapped area's challenges. */
export async function getAreaChallenges(
  point: { lat: number; lng: number },
  signal?: AbortSignal,
): Promise<AreaChallenges> {
  const query = new URLSearchParams({
    lat: point.lat.toFixed(3),
    lng: point.lng.toFixed(3),
  });
  return areaChallengesSchema.parse(
    await request(`/api/challenges/area?${query.toString()}`, { signal }),
  );
}

/** GET /api/trees: the יע"ד trees in a box (minLng,minLat,maxLng,maxLat). */
export async function getTrees(
  bbox: readonly [number, number, number, number],
  signal?: AbortSignal,
): Promise<TreesResponse> {
  return treesResponseSchema.parse(
    await request(`/api/trees?bbox=${bbox.join(",")}`, { signal }),
  );
}

/** Where POST /api/uploads put a photo. */
export type UploadedPhoto = { path: string; url: string | null };

/**
 * POST /api/uploads: one JPEG from the camera (a file:// uri), reporting
 * progress from 0 to 1. XMLHttpRequest rather than fetch, because fetch
 * cannot report upload progress; same token and errors as the rest.
 */
export async function uploadPhoto(
  uri: string,
  onProgress: (share: number) => void,
  signal: AbortSignal,
): Promise<UploadedPhoto> {
  const token = await tokenSource();
  const form = new FormData();
  // React Native's FormData sends a local file from its uri.
  form.append("file", {
    uri,
    name: "tree.jpg",
    type: "image/jpeg",
  } as unknown as Blob);

  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error("Cancelled"));
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_URL.replace(/\/+$/, "")}/api/uploads`);
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("Accept", "application/json");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      let payload: unknown = null;
      try {
        payload = JSON.parse(xhr.responseText);
      } catch {
        // Not JSON: handled below.
      }
      if (xhr.status >= 200 && xhr.status < 300 && payload) {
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
    xhr.onabort = () => reject(new Error("Cancelled"));
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(form);
  });
}

/**
 * POST /api/contributions: a reported tree, saved as pending review. A
 * report of demo mode's made-up tree (shared/demo.ts) is answered here
 * and never sent.
 */
/**
 * Takes back a photo just uploaded but never sent with a report (the
 * photo's bin, or taking another). Best effort: a copy left behind is
 * never shown.
 */
export async function discardUpload(path: string): Promise<void> {
  await request("/api/uploads", { method: "DELETE", body: { path } }).catch(
    () => undefined,
  );
}

export async function createContribution(
  body: CreateContributionInput,
): Promise<Contribution> {
  if (isDemoTree(body.tree_id)) return demoContribution(body);
  return contributionSchema.parse(
    await request("/api/contributions", { method: "POST", body }),
  );
}

/** Reports near a point that another angle could be added to. */
export async function getNearbyReports(
  point: { lat: number; lng: number },
  signal?: AbortSignal,
): Promise<NearbyContributions> {
  return nearbyContributionsSchema.parse(
    await request(`/api/contributions/near?lat=${point.lat}&lng=${point.lng}`, {
      signal,
    }),
  );
}

/** Adds another angle of a tree to someone's report. */
export async function addReportPhoto(
  id: string,
  body: AddContributionPhotoInput,
): Promise<AddedPhoto> {
  return addedPhotoSchema.parse(
    await request(`/api/contributions/${id}/photos`, { method: "POST", body }),
  );
}

/**
 * A quick report from the walk, without a photo: a tree missing from the
 * map, no shade here, or a damaged tree (POST /api/reports, as the web's
 * report sheet).
 */
export async function createReport(body: CreateReportInput): Promise<void> {
  await request("/api/reports", { method: "POST", body });
}

/**
 * Deletes one of the person's own sent photos, and the check or report it
 * was sent with (DELETE /api/collection/photos, as the web's species page).
 */
export async function deletePhoto(path: string): Promise<void> {
  await request("/api/collection/photos", { method: "DELETE", body: { path } });
}

/** GET /api/stories: the short notes about a tree, newest first. */
export async function getStories(
  treeId: string,
  signal?: AbortSignal,
): Promise<Stories> {
  const query = new URLSearchParams({ tree: treeId });
  return storiesSchema.parse(
    await request(`/api/stories?${query.toString()}`, { signal }),
  );
}

/** POST /api/stories: adds the person's note, standing by the tree. */
export async function addStory(input: CreateStoryInput): Promise<Story> {
  return storySchema.parse(
    await request("/api/stories", { method: "POST", body: input }),
  );
}

/** POST or DELETE /api/stories/:id/helpful: marks a note helpful, or not. */
export async function markHelpful(id: string, marked: boolean): Promise<void> {
  await request(`/api/stories/${encodeURIComponent(id)}/helpful`, {
    method: marked ? "POST" : "DELETE",
  });
}

/** GET /api/stories/trees: the trees in a box that have notes. */
export async function getStoryTrees(
  bbox: readonly number[],
  signal?: AbortSignal,
): Promise<StoryTrees> {
  return storyTreesSchema.parse(
    await request(`/api/stories/trees?bbox=${bbox.join(",")}`, { signal }),
  );
}

/** POST /api/stories/:id/report: reports someone else's note. */
export async function reportStory(
  id: string,
  reason: StoryReportReason,
): Promise<void> {
  await request(`/api/stories/${encodeURIComponent(id)}/report`, {
    method: "POST",
    body: { reason },
  });
}

/** DELETE /api/stories/:id: takes the person's own note back. */
export async function deleteStory(id: string): Promise<void> {
  await request(`/api/stories/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
/** GET /api/access: what people said about the pavement by a tree. */
export async function getTreeAccess(
  treeId: string,
  signal?: AbortSignal,
): Promise<TreeAccessList> {
  const query = new URLSearchParams({ tree: treeId });
  return treeAccessListSchema.parse(
    await request(`/api/access?${query.toString()}`, { signal }),
  );
}

/**
 * POST /api/access: says a phrase about the pavement, standing by the tree
 * (confirming it, if someone else said it). Answers the tree's list.
 */
export async function sayAccess(
  input: CreateAccessInput,
): Promise<TreeAccessList> {
  return treeAccessListSchema.parse(
    await request("/api/access", { method: "POST", body: input }),
  );
}

/** DELETE /api/access: takes the person's own phrase about a tree back. */
export async function deleteAccess(treeId: string): Promise<void> {
  const query = new URLSearchParams({ tree: treeId });
  await request(`/api/access?${query.toString()}`, { method: "DELETE" });
}
