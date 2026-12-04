import { z } from "zod";
import { ALENO_HOST, FORATABLE_HOSTS, isOwnSitePage, isProviderHost } from "@/lib/booking/providers";
import { PROVIDER_LABELS, type BookingDetection, type BookingLink, type ReserveWish } from "@/lib/booking/types";

/**
 * Turns a detected booking page into a link that already carries the plan's
 * date and, where the system supports it and the plan knows it, the group size. Nothing about the
 * visitor ever goes into the link.
 */

export const MIN_PARTY_SIZE = 1;
export const MAX_PARTY_SIZE = 20;

/** Parameter names that could carry a person's details. Never present in a link we hand out. */
export const PERSONAL_PARAMS = ["firstName", "lastName", "name", "email", "phone", "comment"] as const;
const PERSONAL_PARAM_NAMES: ReadonlySet<string> = new Set(PERSONAL_PARAMS.map((name) => name.toLowerCase()));

function isCalendarDate(text: string): boolean {
  const parsed = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text;
}

export const reserveWishSchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(isCalendarDate),
  time: z
    .string()
    .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
    .nullable(),
  partySize: z.number().int().min(MIN_PARTY_SIZE).max(MAX_PARTY_SIZE).nullable(),
});

/** The address without personal parameters and without a fragment; null unless it is plain https. */
function cleanUrl(raw: string | null): URL | null {
  if (!raw || !URL.canParse(raw)) return null;
  const source = new URL(raw);
  if (source.protocol !== "https:" || source.username || source.password) return null;
  const kept = [...source.searchParams].filter(([name]) => !PERSONAL_PARAM_NAMES.has(name.toLowerCase()));
  const url = new URL(`${source.origin}${source.pathname}`);
  for (const [name, value] of kept) url.searchParams.append(name, value);
  return url;
}

/** aleno reads `date`, `paxDef` and the valueless flag `direct`; it has no time parameter. No known party size, no `paxDef`. */
function alenoLink(url: URL, wish: ReserveWish): string {
  const kept = ["k", "locale"].flatMap((name) => {
    const value = url.searchParams.get(name);
    return value ? [`${name}=${encodeURIComponent(value)}`] : [];
  });
  const party = wish.partySize === null ? [] : [`paxDef=${wish.partySize}`];
  const query = [...kept, `date=${wish.date}`, ...party, "direct"].join("&");
  return `${url.origin}${url.pathname}?${query}`;
}

/** foratable reads `date` only; its page ignores group size and time. */
function foratableLink(url: URL, wish: ReserveWish): string {
  const next = new URL(url);
  next.searchParams.set("date", wish.date);
  return next.href;
}

const NO_BOOKING_LINK: BookingLink = { provider: "none", label: PROVIDER_LABELS.none, url: null, contactHref: null, prefilled: [] };
const CONTACT_HREF = /^(?:tel|mailto):\S/i;

function contactLink(contactHref: string | null): BookingLink {
  if (!contactHref || !CONTACT_HREF.test(contactHref)) return NO_BOOKING_LINK;
  return { provider: "contact", label: PROVIDER_LABELS.contact, url: null, contactHref, prefilled: [] };
}

/**
 * The link for the visitor. A detection may come out of the cache, so it is
 * checked again here: the address must be https and on one of the system's own
 * hosts, or, where only the system's script was found, on the restaurant's own
 * website (`websiteUri`, from the server-side place record). Contact details
 * must be a phone or email target. Anything else becomes "no online booking".
 * An invalid wish never fails the link: the plain booking page is returned and
 * nothing is marked as prefilled.
 */
export function buildBookingLink(detection: BookingDetection, wish: ReserveWish, websiteUri: string | null = null): BookingLink {
  const { provider } = detection;
  if (provider === "none") return NO_BOOKING_LINK;
  if (provider === "contact") return contactLink(detection.contactHref);
  const base = { provider, label: PROVIDER_LABELS[provider], contactHref: null };
  if (detection.bookingUrl === null) return { ...base, url: null, prefilled: [] };
  const url = cleanUrl(detection.bookingUrl);
  if (!url || !(isProviderHost(provider, url.hostname) || isOwnSitePage(provider, url.hostname, websiteUri))) return NO_BOOKING_LINK;

  const parsed = reserveWishSchema.safeParse(wish);
  if (parsed.success && provider === "aleno" && url.hostname === ALENO_HOST && url.searchParams.has("k")) {
    return { ...base, url: alenoLink(url, parsed.data), prefilled: parsed.data.partySize === null ? ["date"] : ["date", "partySize"] };
  }
  if (parsed.success && provider === "foratable" && FORATABLE_HOSTS.has(url.hostname)) {
    return { ...base, url: foratableLink(url, parsed.data), prefilled: ["date"] };
  }
  return { ...base, url: url.href, prefilled: [] };
}
