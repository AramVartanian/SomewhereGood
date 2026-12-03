"use client";

import { useCallback, useState } from "react";
import { CalendarCheck, ExternalLink, Loader2, Mail, Phone } from "lucide-react";
import { track } from "@/lib/analytics";
import type { BookingDetectResponse, BookingLink, BookingWish } from "@/lib/booking/types";
import { panelText } from "@/lib/booking/wish";

/** What a card needs to look up a booking: the saved plan and what the visitor wants. */
export interface ReserveContext {
  searchId: string;
  wish: BookingWish;
}

type ReserveState = { phase: "idle" } | { phase: "checking" } | { phase: "found"; link: BookingLink } | { phase: "failed"; reason: "expired" | "unavailable" | "rate_limited" };

const FAILURE_TEXT: Record<"expired" | "unavailable" | "rate_limited", string> = {
  expired: "This plan is more than an hour old, so we cannot look this up any more. Their website has the booking details.",
  unavailable: "We could not check this right now. Their website has the booking details.",
  rate_limited: "That was a lot of lookups in a short time. Try again in a little while, or use their website.",
};

async function lookUp(placeId: string, context: ReserveContext): Promise<ReserveState> {
  try {
    const res = await fetch("/api/booking/detect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ searchId: context.searchId, placeId, ...context.wish }),
    });
    const body = (await res.json()) as Partial<BookingDetectResponse>;
    if (body.status === "ok" && body.link) return { phase: "found", link: body.link };
    if (body.status === "expired" || body.status === "rate_limited") return { phase: "failed", reason: body.status };
    return { phase: "failed", reason: "unavailable" };
  } catch {
    return { phase: "failed", reason: "unavailable" };
  }
}

export function useReserve(placeId: string, context: ReserveContext) {
  const [state, setState] = useState<ReserveState>({ phase: "idle" });
  const start = useCallback(() => {
    if (state.phase === "checking") return;
    track("card_reserve_click", { placeId });
    setState({ phase: "checking" });
    void lookUp(placeId, context).then(setState);
  }, [context, placeId, state.phase]);
  return { state, start };
}

interface ReservePanelProps {
  state: ReserveState;
  placeId: string;
  placeName: string;
  wish: BookingWish;
}

/** Says how the restaurant takes bookings and links to its own page. We never book for the visitor. */
export function ReservePanel({ state, placeId, placeName, wish }: ReservePanelProps) {
  if (state.phase === "idle") return null;
  return (
    <div className="mt-1 rounded-lg border border-line bg-cream px-3.5 py-3 text-sm text-ink" role="status" aria-live="polite">
      {state.phase === "checking" && (
        <p className="flex items-center gap-2 text-muted">
          <Loader2 size={14} strokeWidth={1.5} className="animate-spin" aria-hidden="true" /> Checking how {placeName} takes bookings
        </p>
      )}
      {state.phase === "failed" && <p className="text-muted">{FAILURE_TEXT[state.reason]}</p>}
      {state.phase === "found" && (
        <>
          <p>{panelText(state.link, wish)}</p>
          <FoundAction link={state.link} placeId={placeId} />
        </>
      )}
    </div>
  );
}

function FoundAction({ link, placeId }: { link: BookingLink; placeId: string }) {
  const className = "mt-2.5 inline-flex min-h-11 items-center gap-1.5 rounded-md bg-red px-4 text-sm font-semibold text-white hover:bg-red-dark sm:min-h-9";
  if (link.url) {
    return (
      <a href={link.url} target="_blank" rel="noopener noreferrer" onClick={() => track("booking_link_open", { placeId, provider: link.provider })} className={className}>
        Open booking page <ExternalLink size={13} strokeWidth={1.5} aria-hidden="true" />
      </a>
    );
  }
  if (!link.contactHref) return null;
  const isPhone = link.contactHref.startsWith("tel:");
  const Icon = isPhone ? Phone : Mail;
  return (
    <a href={link.contactHref} onClick={() => track("booking_link_open", { placeId, provider: link.provider })} className={className}>
      <Icon size={13} strokeWidth={1.5} aria-hidden="true" /> {isPhone ? "Call the restaurant" : "Email the restaurant"}
    </a>
  );
}

/** The button in the card's action row. */
export function ReserveButton({ onClick, busy }: { onClick: () => void; busy: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className="inline-flex items-center gap-1.5 rounded-full border border-line px-3.5 py-1.5 text-sm text-ink hover:border-red hover:text-red disabled:opacity-60"
    >
      <CalendarCheck size={13} strokeWidth={1.5} aria-hidden="true" /> Reserve
    </button>
  );
}
