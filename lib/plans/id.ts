/** The address of a plan is also the key to it, so it is a random UUID (122 random bits). */
const PLAN_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const UUID_BYTES = 16;

export function isPlanId(value: unknown): value is string {
  return typeof value === "string" && PLAN_ID.test(value);
}

/** crypto.randomUUID needs a secure page; a phone on the local network does not have one. */
export function newPlanId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const random = crypto.getRandomValues(new Uint8Array(UUID_BYTES));
  const bytes = random.map((b, i) => (i === 6 ? (b & 0x0f) | 0x40 : i === 8 ? (b & 0x3f) | 0x80 : b));
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

export function planPath(id: string): string {
  return `/plan/${id}`;
}

/** The plan id in a page address, or null. */
export function planIdFromPath(pathname: string): string | null {
  const id = /^\/plan\/([^/]+)\/?$/.exec(pathname)?.[1];
  return isPlanId(id) ? id : null;
}

/** Page addresses without the part that opens a private plan or a shared link, for analytics. */
export function withoutPlanIds(address: string): string {
  return address.replace(/\/(plan|p)\/[^/?#]+/g, "/$1/[id]");
}
