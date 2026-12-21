/** A postcode before or after the town: "40001 Segovia", "Lisboa 1100-148", "London SW1A". */
const POSTCODE_BEFORE = /^(?:[A-Z]{1,2}-)?\d[\d -]{2,8}\s+(?=\p{L})/u;
const POSTCODE_AFTER = /\s+(?:\d[\d -]{2,9}|[A-Z]{1,2}\d[A-Z\d]?(?: \d[A-Z]{2})?)$/u;

/** The town of a place name from Google, for people to read: "40001 Segovia, Castile and Leon, Spain" becomes "Segovia". */
export function cityName(location: string): string {
  const town = location.split(",")[0]?.trim() ?? "";
  return town.replace(POSTCODE_BEFORE, "").replace(POSTCODE_AFTER, "").trim() || town || location;
}
