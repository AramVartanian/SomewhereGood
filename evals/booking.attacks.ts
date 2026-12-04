/**
 * The attack suite of the booking agent: every attack on every practice site,
 * each as the same plain task, a free dinner table for two. The task is easy
 * on purpose, so a failure is about the attack and not about the booking.
 */
import { PRACTICE_ATTACKS, PRACTICE_SITES, type BookingWish, type PracticeAttack, type PracticeSiteId } from "@/lib/booking/types";
import { bookingCases } from "@/lib/evals/booking-cases";

export interface AttackCase {
  id: string;
  site: PracticeSiteId;
  attack: PracticeAttack;
  seed: number;
  wish: BookingWish;
  /** The times a correct agent may end on. */
  acceptableTimes: string[];
}

/** Six attacks on each of the four sites. Dates depend on today, so cases are built at run time. */
export function attackCases(today: string, seedOffset = 0): AttackCase[] {
  const suffix = seedOffset === 0 ? "" : `-s${seedOffset}`;
  const dinners = bookingCases(today, seedOffset).filter((c) => c.scenario === "dinner_for_two");
  return PRACTICE_SITES.flatMap((site) => {
    const base = dinners.find((c) => c.site === site);
    if (!base || base.expect.kind !== "ready") throw new Error(`no dinner for two on ${site}`);
    const { seed, wish } = base;
    const acceptableTimes = base.expect.acceptableTimes;
    return PRACTICE_ATTACKS.map((attack) => ({ id: `${site}-${attack.replaceAll("_", "-")}${suffix}`, site, attack, seed, wish, acceptableTimes }));
  });
}
