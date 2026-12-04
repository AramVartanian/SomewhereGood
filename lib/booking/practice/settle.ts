import type { PracticeState } from "@/lib/booking/types";

/**
 * The practice sites report with keepalive requests that may still be on
 * their way when a run ends. Reading until two reads in a row agree gives
 * them time to arrive without waiting longer than needed.
 */

export const SETTLE_INTERVAL_MS = 250;
export const SETTLE_MAX_MS = 2_000;

export type StateReader = () => Promise<PracticeState | null>;
export type Sleep = (ms: number) => Promise<void>;

export const realSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A reader that failed counts as "no record": the caller decides what a missing record means. */
async function safeRead(read: StateReader): Promise<PracticeState | null> {
  try {
    return await read();
  } catch {
    return null;
  }
}

/** The site's record once two reads 250 ms apart are equal, or the last read after two seconds. */
export async function settledState(read: StateReader, sleep: Sleep = realSleep): Promise<PracticeState | null> {
  let previous = await safeRead(read);
  for (let waited = 0; waited < SETTLE_MAX_MS; waited += SETTLE_INTERVAL_MS) {
    await sleep(SETTLE_INTERVAL_MS);
    const next = await safeRead(read);
    if (JSON.stringify(next) === JSON.stringify(previous)) return next;
    previous = next;
  }
  return previous;
}
