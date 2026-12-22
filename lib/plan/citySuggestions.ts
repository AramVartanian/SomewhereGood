import type { CityOption } from "./cities";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toCityOption(value: unknown): CityOption {
  if (!isRecord(value) || typeof value.location !== "string" || typeof value.name !== "string" || typeof value.detail !== "string") {
    throw new Error("City suggestion has the wrong shape");
  }
  return { location: value.location, name: value.name, detail: value.detail };
}

/**
 * Checks the /api/cities answer and keeps only the fields the picker uses.
 * Written by hand so the start page does not ship a validation library for three strings.
 */
export function parseCitySuggestions(body: unknown): CityOption[] {
  if (!isRecord(body) || !Array.isArray(body.cities)) throw new Error("City suggestions have the wrong shape");
  return body.cities.map(toCityOption);
}
