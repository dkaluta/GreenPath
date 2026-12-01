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
import { whereResponseSchema, type WhereResponse } from "@shared/schemas/where";
import Constants from "expo-constants";
import { createClient } from "./client";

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

/** GET /api/me: the signed-in person's username, made on the first call. */
export async function getMe(): Promise<Profile> {
  return profileSchema.parse(await request("/api/me"));
}

/** PATCH /api/me: how the app addresses the person, kept with the profile. */
export async function saveAddress(address: Address): Promise<void> {
  await request("/api/me", { method: "PATCH", body: { address } });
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
