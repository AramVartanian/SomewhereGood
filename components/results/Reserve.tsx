"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CalendarCheck, Check, ExternalLink, Loader2, Mail, Phone, type LucideIcon } from "lucide-react";
import { track } from "@/lib/analytics";
import { bookAhead } from "@/lib/booking/advice";
import { reserveAction, reserveNote, type ReserveAction } from "@/lib/booking/reserveLabel";
import { reserveStateFrom, type ReserveState } from "@/lib/booking/reserveState";
import { beginLookup, finishLookup, reserveKey, stateOf, type ReserveStates } from "@/lib/booking/reserveStore";
import type { ReserveWish } from "@/lib/booking/types";
import type { PlanPlace } from "@/lib/plan/types";

/** A bookable place and what to ask for. */
export interface ReserveTarget {
  place: PlanPlace;
  wish: ReserveWish;
}

interface ReserveStore {
  stateFor: (placeId: string) => ReserveState;
  retry: (target: ReserveTarget) => void;
  /** Places whose booking page was opened, so the page can ask how it went. */
  asked: ReadonlySet<string>;
  ask: (placeId: string, isAsking: boolean) => void;
  booked: ReadonlySet<string>;
  setBooked: (placeId: string, isBooked: boolean) => void;
}

const ReserveStoreContext = createContext<ReserveStore | null>(null);

async function lookUp(planId: string, searchId: string, { place, wish }: ReserveTarget): Promise<ReserveState> {
  try {
    const res = await fetch("/api/booking/detect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ planId, searchId, placeId: place.id, ...wish }),
    });
    return reserveStateFrom(await res.json());
  } catch {
    return { phase: "failed", reason: "unavailable" };
  }
}

interface ReserveProviderProps {
  planId: string;
  searchId: string;
  targets: ReserveTarget[];
  booked: readonly string[];
  onBookedChange: (booked: string[]) => void;
  children: ReactNode;
}

/** Finds out how every stop takes bookings as soon as the plan shows, so Reserve is one tap. Steps and cards share the answer. */
export function ReserveProvider({ planId, searchId, targets, booked, onBookedChange, children }: ReserveProviderProps) {
  const [states, setStates] = useState<ReserveStates>({});
  const [asked, setAsked] = useState<ReadonlySet<string>>(new Set());
  const lookedUp = useRef<ReadonlySet<string>>(new Set());

  const start = useCallback(
    (target: ReserveTarget) => {
      const key = reserveKey(searchId, target.place.id);
      setStates((current) => beginLookup(current, key) ?? current);
      void lookUp(planId, searchId, target).then((result) => setStates((current) => finishLookup(current, key, result)));
    },
    [planId, searchId],
  );

  useEffect(() => {
    const due = targets.filter((t) => !lookedUp.current.has(reserveKey(searchId, t.place.id)));
    if (due.length === 0) return;
    lookedUp.current = new Set([...lookedUp.current, ...due.map((t) => reserveKey(searchId, t.place.id))]);
    due.forEach(start);
  }, [searchId, start, targets]);

  const store = useMemo<ReserveStore>(
    () => ({
      stateFor: (placeId) => stateOf(states, reserveKey(searchId, placeId)),
      retry: start,
      asked,
      ask: (placeId, isAsking) => setAsked((current) => new Set(isAsking ? [...current, placeId] : [...current].filter((id) => id !== placeId))),
      booked: new Set(booked),
      setBooked: (placeId, isBooked) => onBookedChange(isBooked ? [...booked.filter((id) => id !== placeId), placeId] : booked.filter((id) => id !== placeId)),
    }),
    [asked, booked, onBookedChange, searchId, start, states],
  );
  return <ReserveStoreContext.Provider value={store}>{children}</ReserveStoreContext.Provider>;
}

const BASE = "press inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-control px-3.5 text-sm sm:min-h-9";
const OUTLINE = `${BASE} border border-line bg-paper font-medium text-ink transition-colors hover:border-red hover:text-red`;
const ICONS: Record<ReserveAction["kind"], LucideIcon> = { book: CalendarCheck, call: Phone, email: Mail, website: ExternalLink };

function DidYouBook({ name, onAnswer }: { name: string; onAnswer: (isBooked: boolean) => void }) {
  return (
    <span role="group" aria-label={`Did you book ${name}?`} className="animate-reveal inline-flex items-center gap-2 text-sm">
      <span className="whitespace-nowrap text-ink">Did you book it?</span>
      <button type="button" onClick={() => onAnswer(true)} className={`${BASE} bg-red font-semibold text-white hover:bg-red-dark`}>
        Yes
      </button>
      <button type="button" onClick={() => onAnswer(false)} className={OUTLINE}>
        No
      </button>
    </span>
  );
}

/** One control with one meaning: it opens the restaurant's own booking page, or calls them. It never books. */
export function ReserveControl({ target }: { target: ReserveTarget }) {
  const store = useContext(ReserveStoreContext);
  if (!store) return null;
  const { place } = target;
  const state = store.stateFor(place.id);

  if (store.booked.has(place.id)) {
    return (
      <button
        type="button"
        aria-pressed="true"
        aria-label={`Booked: ${place.name}. Tap to undo`}
        title="Tap to undo"
        onClick={() => store.setBooked(place.id, false)}
        className={`${BASE} animate-reveal border border-red/25 bg-red-soft font-semibold text-red-dark`}
      >
        <Check size={14} strokeWidth={2} aria-hidden="true" /> Booked
      </button>
    );
  }
  if (store.asked.has(place.id)) {
    const answer = (isBooked: boolean) => {
      store.ask(place.id, false);
      if (!isBooked) return;
      store.setBooked(place.id, true);
      track("booking_marked", { placeId: place.id });
    };
    return <DidYouBook name={place.name} onAnswer={answer} />;
  }
  if (state.phase === "idle" || state.phase === "checking") {
    return (
      <span className={`${BASE} border border-line text-muted`}>
        <Loader2 size={14} strokeWidth={1.5} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> Finding how to book
      </span>
    );
  }
  const action = reserveAction(state, place.websiteUri);
  if (!action) return <span className="inline-flex min-h-9 items-center text-sm text-muted">No online booking</span>;
  const Icon = ICONS[action.kind];
  const onOpen = () => {
    track("booking_link_open", { placeId: place.id, provider: state.phase === "found" ? state.link.provider : "website" });
    store.ask(place.id, true);
  };
  const isPage = action.kind === "book" || action.kind === "website";
  return (
    <a href={action.href} {...(isPage ? { target: "_blank", rel: "noopener noreferrer" } : {})} onClick={onOpen} aria-label={`${action.label}: ${place.name}`} className={`${OUTLINE} tabular-nums`}>
      <Icon size={14} strokeWidth={1.5} aria-hidden="true" /> {action.label}
    </a>
  );
}

/** The line under a card's actions: what the booking page is set to, and a reason to book ahead. */
export function ReserveHint({ target, dayName }: { target: ReserveTarget; dayName: string }) {
  const store = useContext(ReserveStoreContext);
  if (!store || store.booked.has(target.place.id)) return null;
  const state = store.stateFor(target.place.id);
  const note = state.phase === "found" ? reserveNote(state.link, target.wish) : null;
  const text = [bookAhead(target.place, dayName, target.wish.partySize), note].filter(Boolean).join(" ");
  return text ? <p className="mt-2 text-xs text-muted">{text}</p> : null;
}
