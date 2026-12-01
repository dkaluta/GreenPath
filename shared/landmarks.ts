/** OSM tags, as key → value. */
export type Tags = Record<string, string>;

/**
 * What kind of landmark these tags make, or null for places nobody walks
 * to by name (shops, cafés, parking). The kinds are the ones the app names
 * in the search results (client/features/places/search.ts). The pilot
 * script reads them from OSM tags, the app from the country search's
 * category (client/features/places/serverPlaces.ts).
 */
export function landmarkKind(tags: Tags): string | null {
  const { amenity, shop, railway, leisure, tourism, place, historic, highway } =
    tags;
  if (
    [
      "station",
      "halt",
      "tram_stop",
      "stop",
      "platform",
      "subway_entrance",
    ].includes(railway ?? "") ||
    tags.public_transport === "station" ||
    amenity === "bus_station"
  )
    return "station";
  if (shop === "mall" || shop === "department_store") return "mall";
  if (amenity === "townhall") return "cityHall";
  if (
    place === "square" ||
    (highway === "pedestrian" && /^כיכר|square|ميدان/i.test(tags.name ?? ""))
  )
    return "square";
  if (["park", "garden", "nature_reserve", "dog_park"].includes(leisure ?? ""))
    return "park";
  if (
    ["stadium", "sports_centre", "swimming_pool"].includes(leisure ?? "") &&
    tags.name
  )
    return "sport";
  if (["hospital"].includes(amenity ?? "") || tags.healthcare === "hospital")
    return "hospital";
  if (["school", "university", "college"].includes(amenity ?? ""))
    return "education";
  if (
    [
      "museum",
      "gallery",
      "attraction",
      "zoo",
      "theme_park",
      "viewpoint",
    ].includes(tourism ?? "") ||
    [
      "theatre",
      "cinema",
      "arts_centre",
      "library",
      "community_centre",
      "conference_centre",
    ].includes(amenity ?? "")
  )
    return "culture";
  if (amenity === "place_of_worship") return "worship";
  if (
    [
      "memorial",
      "monument",
      "archaeological_site",
      "building",
      "castle",
    ].includes(historic ?? "")
  )
    return "memorial";
  if (
    [
      "marketplace",
      "police",
      "post_office",
      "courthouse",
      "fire_station",
    ].includes(amenity ?? "")
  )
    return "service";
  if (place === "neighbourhood" || place === "quarter" || place === "suburb")
    return "neighbourhood";
  if (
    tags.building &&
    tags.name &&
    !["yes", "house", "apartments", "residential"].includes(tags.building)
  )
    return "building";
  return null;
}
