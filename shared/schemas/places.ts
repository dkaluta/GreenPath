import { z } from "zod";

/*
 * Server-side place search for the whole country: GET /api/places?q=&near=,
 * answered by the routing service from OpenStreetMap streets, addresses and
 * places (scripts/country/places.ts). See docs/07-country-routing.markdown.
 */

export const placeKindSchema = z.enum(["street", "address", "place"]);

const namesSchema = z.object({
  he: z.string(),
  en: z.string(),
  ar: z.string(),
});

export const placeHitSchema = z.object({
  /** Stable within one build of the data. */
  id: z.string(),
  kind: placeKindSchema,
  /** The street's or place's name; for an address, its street's. */
  name: namesSchema,
  /** The house number, for an address. */
  number: z.string().nullable(),
  /** The town it is in, when it is in one. */
  town: namesSchema.nullable(),
  /** What a place is, as an OSM tag: "amenity=library", "leisure=park"… */
  category: z.string().nullable(),
  lat: z.number(),
  lng: z.number(),
});

export const placesResponseSchema = z.object({
  places: z.array(placeHitSchema),
});

export const placesQuerySchema = z.object({
  q: z.string().trim().min(1).max(100),
  /** "lat,lng": nearer places first. */
  near: z
    .string()
    .regex(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/)
    .optional(),
});

export type PlaceKind = z.infer<typeof placeKindSchema>;
export type PlaceHit = z.infer<typeof placeHitSchema>;
export type PlacesResponse = z.infer<typeof placesResponseSchema>;
