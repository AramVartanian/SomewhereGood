/**
 * Text Search field mask. Billing follows the highest tier in the mask:
 * rating, userRatingCount, priceLevel, regularOpeningHours and websiteUri
 * make this a Text Search Enterprise call (1,000 free per month, then
 * $35 per 1,000 at the time of writing). Keep this list minimal.
 */
export const SEARCH_FIELD_MASK = [
  // Pro
  "places.id",
  "places.displayName",
  "places.shortFormattedAddress",
  "places.location",
  "places.googleMapsUri",
  "places.primaryType",
  "places.primaryTypeDisplayName",
  "places.photos",
  "places.businessStatus",
  // Enterprise
  "places.rating",
  "places.userRatingCount",
  "places.priceLevel",
  // Same Enterprise tier as priceLevel, so it adds no cost.
  "places.priceRange",
  "places.regularOpeningHours",
  "places.websiteUri",
].join(",");

/** Place Details takes the same fields as the search, without the "places." prefix. */
export const DETAILS_FIELD_MASK = SEARCH_FIELD_MASK.split(",")
  .map((field) => field.replace(/^places\./, ""))
  .join(",");

/** Location resolve only needs Pro fields: the time zone and country cost nothing extra. */
export const LOCATION_FIELD_MASK = ["places.location", "places.viewport", "places.formattedAddress", "places.timeZone", "places.addressComponents"].join(",");

/** A typed city also needs Google's types, to tell a city from a shop or a street. */
export const CITY_FIELD_MASK = `${LOCATION_FIELD_MASK},places.types`;

/** Essentials: cheapest existence check, used by the acceptance script. */
export const EXISTS_FIELD_MASK = "id";
