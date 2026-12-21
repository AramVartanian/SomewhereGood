import { contactLabel } from "./contact";
import type { ReserveState } from "./reserveState";
import type { BookingLink, ReserveWish } from "./types";
import { formatWishDate } from "./wish";

/** What the Reserve control does when it is tapped, said before the tap. */
export interface ReserveAction {
  kind: "book" | "call" | "email" | "website";
  label: string;
  href: string;
}

/** Null while the lookup runs and when the restaurant offers no way to book. */
export function reserveAction(state: ReserveState, websiteUri: string | null): ReserveAction | null {
  if (state.phase === "failed") return websiteUri ? { kind: "website", label: "Open their website", href: websiteUri } : null;
  if (state.phase !== "found") return null;
  const { link } = state;
  if (link.url) return { kind: "book", label: `Reserve on ${link.label}`, href: link.url };
  const contact = link.contactHref ? contactLabel(link.contactHref) : null;
  if (!link.contactHref || !contact) return null;
  return contact.kind === "phone" ? { kind: "call", label: `Call ${contact.text}`, href: link.contactHref } : { kind: "email", label: "Email to book", href: link.contactHref };
}

/** What the booking page already knows; null when the link sets nothing. Promises only what the link really does. */
export function reserveNote(link: BookingLink, wish: ReserveWish): string | null {
  if (!link.url || !link.prefilled.includes("date")) return null;
  const people = link.prefilled.includes("partySize") && wish.partySize !== null ? `, ${wish.partySize} ${wish.partySize === 1 ? "person" : "people"}` : "";
  return `Opens set to ${formatWishDate(wish.date)}${people}. You confirm there.`;
}
