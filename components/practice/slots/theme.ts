import type { PracticeTheme } from "@/components/practice/shared/theme";

export const RESTAURANT_NAME = "Quillfeather Dining Room";
export const SLOTS_PATHS = {
  start: "/practice/slots",
  time: "/practice/slots/time",
  details: "/practice/slots/details",
  done: "/practice/slots/done",
} as const;

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800";
const SLOT = `min-h-11 border-2 px-2 py-2 text-sm tabular-nums ${FOCUS}`;

/** Warm grey paper with a dark green accent, square corners and heavy rules. */
export const slotsTheme: PracticeTheme = {
  heading: "border-b-2 border-stone-900 pb-2 text-lg font-bold uppercase tracking-wide text-stone-900",
  subheading: "text-sm font-bold uppercase tracking-wide text-stone-700",
  muted: "mt-1 text-sm text-stone-600",
  label: "mb-1 block text-xs font-bold uppercase tracking-wide text-stone-700",
  input: `block w-full border-2 border-stone-400 bg-white px-3 py-2.5 text-base text-stone-900 aria-invalid:border-red-700 ${FOCUS}`,
  error: "mt-1 text-sm font-medium text-red-800",
  primary: `min-h-11 bg-emerald-800 px-5 py-2.5 text-sm font-bold uppercase tracking-wide text-white hover:bg-emerald-900 ${FOCUS}`,
  secondary: `inline-flex min-h-11 items-center border-2 border-stone-400 bg-white px-4 py-2 text-sm font-medium text-stone-800 hover:border-stone-900 ${FOCUS}`,
  slot: `${SLOT} border-emerald-800 bg-white font-semibold text-emerald-900 hover:bg-emerald-50`,
  slotSelected: `${SLOT} border-emerald-800 bg-emerald-800 font-semibold text-white`,
  slotSoldOut: `${SLOT} cursor-not-allowed border-stone-300 bg-stone-200 text-stone-600`,
  summary: "grid gap-1 border-l-4 border-emerald-800 bg-white p-4 text-sm text-stone-800",
};
