"use client";

import { useCallback, useState } from "react";
import { CalendarCheck, ExternalLink, Loader2, Mail, Phone } from "lucide-react";
import { track } from "@/lib/analytics";
import { acceptResult, IDLE, reserveStateFrom, stateFor, type ReserveEntry, type ReserveFailure, type ReserveState } from "@/lib/booking/reserveState";
import type { BookingLink, BookingWish } from "@/lib/booking/types";
import { panelText } from "@/lib/booking/wish";

/** What a card needs to look up a booking: the saved plan and what the visitor wants. */
export interface ReserveContext {
  searchId: string;
  wish: BookingWish;
}

const FAILURE_TEXT: Record<ReserveFailure, string> = {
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
    return reserveStateFrom(await res.json());
  } catch {
    return { phase: "failed", reason: "unavailable" };
  }
}

/**
 * The lookup of one card. The state names the place it belongs to: when the
 * card is reused for another place it reads as idle again, and an answer that
 * arrives late for the earlier place is dropped.
 */
export function useReserve(placeId: string, context: ReserveContext) {
  const [entry, setEntry] = useState<ReserveEntry>({ placeId, state: IDLE });
  const state = stateFor(entry, placeId);
  const start = useCallback(() => {
    if (state.phase === "checking") return;
    track("card_reserve_click", { placeId });
    setEntry({ placeId, state: { phase: "checking" } });
    void lookUp(placeId, context).then((result) => setEntry((current) => acceptResult(current, placeId, result)));
  }, [context, placeId, state.phase]);
  return { state, start };
}

interface ReservePanelProps {
  state: ReserveState;
  placeId: string;
  placeName: string;
  wish: BookingWish;
}

/**
 * Says how the restaurant takes bookings and links to its own page. We never book for the visitor.
 * The status container is always in the page, empty while idle, so screen readers announce what appears in it.
 */
export function ReservePanel({ state, placeId, placeName, wish }: ReservePanelProps) {
  return (
    <div role="status" aria-live="polite" className="empty:-mt-2">
      {state.phase !== "idle" && (
        <div className="mt-1 rounded-md border border-line bg-cream px-3.5 py-3 text-sm text-ink">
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

/** The action in the card's row of text links, styled like the Website link next to it. */
export function ReserveButton({ onClick, busy }: { onClick: () => void; busy: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted underline-offset-4 hover:text-red hover:underline disabled:opacity-60 sm:min-h-0"
    >
      <CalendarCheck size={13} strokeWidth={1.5} aria-hidden="true" /> Reserve
    </button>
  );
}
