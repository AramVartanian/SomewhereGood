/** Run ids of the practice sites. Kept apart from the schemas so pages that only need an id stay small. */

export const RUN_ID_PATTERN = /^[a-z0-9-]{8,40}$/;
const GENERATED_RUN_ID_BYTES = 8;
const HEX = 16;

export function isValidRunId(value: unknown): value is string {
  return typeof value === "string" && RUN_ID_PATTERN.test(value);
}

/** A fresh run id for a visit that came without one. */
export function generateRunId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(GENERATED_RUN_ID_BYTES));
  return `p-${Array.from(bytes, (b) => b.toString(HEX).padStart(2, "0")).join("")}`;
}
