import { BOOKING_PROVIDERS, type BookingLink, type BookingProvider } from "@/lib/booking/types";

/**
 * The pure half of the Reserve panel: what the lookup's answer means, which
 * addresses may become a link, and which answer belongs to which place.
 * The answer comes over the network, so nothing in it is trusted as typed.
 */

export type ReserveFailure = "expired" | "unavailable" | "rate_limited";

export type ReserveState = { phase: "idle" } | { phase: "checking" } | { phase: "found"; link: BookingLink } | { phase: "failed"; reason: ReserveFailure };

/** The panel state of one place. A card can be reused for another place, so the state names its place. */
export interface ReserveEntry {
  placeId: string;
  state: ReserveState;
}

export const IDLE: ReserveState = { phase: "idle" };
const UNAVAILABLE: ReserveState = { phase: "failed", reason: "unavailable" };
const CONTACT_SCHEMES = ["tel:", "mailto:"] as const;

/** The address when it is a plain https page, otherwise null. */
export function safeBookingUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || !URL.canParse(raw)) return null;
  return new URL(raw).protocol === "https:" ? raw : null;
}

/** The target when it starts a phone call or an email, otherwise null. */
export function safeContactHref(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const lower = raw.trim().toLowerCase();
  return CONTACT_SCHEMES.some((scheme) => lower.startsWith(scheme) && lower.length > scheme.length) ? raw.trim() : null;
}

function isProvider(value: unknown): value is BookingProvider {
  return typeof value === "string" && (BOOKING_PROVIDERS as readonly string[]).includes(value);
}

function prefilledOf(value: unknown): BookingLink["prefilled"] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is "date" | "partySize" => item === "date" || item === "partySize");
}

/** The link as the panel may render it; null when any address in it is not one we would open. */
export function safeLink(raw: unknown): BookingLink | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { provider, label, url, contactHref, prefilled } = raw as Record<string, unknown>;
  if (!isProvider(provider) || typeof label !== "string") return null;
  const safeUrl = url == null ? null : safeBookingUrl(url);
  const safeContact = contactHref == null ? null : safeContactHref(contactHref);
  if ((url != null && safeUrl === null) || (contactHref != null && safeContact === null)) return null;
  return { provider, label, url: safeUrl, contactHref: safeContact, prefilled: safeUrl ? prefilledOf(prefilled) : [] };
}

/** What the lookup's answer means for the panel. Anything unexpected reads as "could not check". */
export function reserveStateFrom(body: unknown): ReserveState {
  if (typeof body !== "object" || body === null) return UNAVAILABLE;
  const { status, link } = body as Record<string, unknown>;
  if (status === "expired" || status === "rate_limited") return { phase: "failed", reason: status };
  if (status !== "ok") return UNAVAILABLE;
  const safe = safeLink(link);
  return safe ? { phase: "found", link: safe } : UNAVAILABLE;
}

/** The state to show for the place the card holds now: an entry of another place counts as idle. */
export function stateFor(entry: ReserveEntry, placeId: string): ReserveState {
  return entry.placeId === placeId ? entry.state : IDLE;
}

/**
 * Takes in a finished lookup. The result is kept only when the card is still
 * waiting for that same place; a result that arrives late for another place is dropped.
 */
export function acceptResult(entry: ReserveEntry, placeId: string, result: ReserveState): ReserveEntry {
  return entry.placeId === placeId && entry.state.phase === "checking" ? { placeId, state: result } : entry;
}
