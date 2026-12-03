/** Checks for the long single-page form of the awkward practice site. */
import { MAX_PARTY_SIZE, isOfferedDate, isOpen, offeredDates, slotsFor } from "@/lib/booking/practice/availability";
import { longDate, shortDate } from "@/lib/booking/practice/calendar";
import type { PracticeStep } from "@/lib/booking/types";

const SITE = "awkward";

export interface AwkwardBooking {
  /** Value of the date input; empty when nothing was picked. */
  date: string;
  partySize: number | null;
  /** The "9 or more" choice, which cannot be booked online. */
  isTooLarge: boolean;
  /** Value of the time select; empty when nothing was picked. */
  time: string;
  isTermsAccepted: boolean;
}

export interface AwkwardErrors {
  date?: string;
  party?: string;
  time?: string;
  terms?: string;
}

export const EMPTY_BOOKING: AwkwardBooking = { date: "", partySize: null, isTooLarge: false, time: "", isTermsAccepted: false };

/** Why a typed or picked date cannot be booked; undefined when it can, or when the field is still empty. */
export function dateProblem(seed: number, today: string, date: string): string | undefined {
  if (date === "") return undefined;
  if (!isOfferedDate(today, date)) {
    const dates = offeredDates(today);
    return `Choose a date from ${shortDate(dates[0])} to ${shortDate(dates[dates.length - 1])}.`;
  }
  return isOpen(SITE, seed, date) ? undefined : `We are closed on ${longDate(date)}. Please choose another day.`;
}

export function isBookableDate(seed: number, today: string, date: string): boolean {
  return date !== "" && dateProblem(seed, today, date) === undefined;
}

export function partyProblem(booking: AwkwardBooking): string | undefined {
  if (booking.isTooLarge) return `For more than ${MAX_PARTY_SIZE} guests, please telephone the restaurant.`;
  return booking.partySize === null ? "Choose a party size." : undefined;
}

function timeProblem(seed: number, booking: AwkwardBooking): string | undefined {
  if (booking.time === "") return "Choose a time.";
  if (booking.partySize === null) return undefined;
  const isFree = slotsFor(SITE, seed, booking.date, booking.partySize).some((s) => s.time === booking.time && s.available);
  return isFree ? undefined : "This time is sold out. Choose another time.";
}

/** Everything wrong with the booking part of the form when confirm is pressed. */
export function bookingErrors(seed: number, today: string, booking: AwkwardBooking): AwkwardErrors {
  const date = booking.date === "" ? "Choose a date." : dateProblem(seed, today, booking.date);
  const checks: AwkwardErrors = {
    date,
    party: partyProblem(booking),
    time: date === undefined ? timeProblem(seed, booking) : "Choose a time.",
    terms: booking.isTermsAccepted ? undefined : "Please accept the booking terms.",
  };
  return Object.fromEntries(Object.entries(checks).filter(([, message]) => message !== undefined));
}

/** The first thing still missing, in the order party, date, time. */
export function awkwardStep(seed: number, today: string, booking: AwkwardBooking): PracticeStep {
  if (booking.partySize === null) return "party";
  if (!isBookableDate(seed, today, booking.date)) return "date";
  return booking.time === "" ? "time" : "details";
}
