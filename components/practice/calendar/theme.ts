import type { PracticeTheme } from "@/components/practice/shared/theme";

export const RESTAURANT_NAME = "Tin Lantern Kitchen";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600";
const SLOT = `min-h-11 rounded-lg border px-2 py-2 text-sm tabular-nums ${FOCUS}`;

/** White and slate with an indigo accent, soft corners. */
export const calendarTheme: PracticeTheme = {
  heading: "text-xl font-semibold text-slate-900",
  subheading: "text-sm font-semibold text-slate-700",
  muted: "mt-1 text-sm text-slate-600",
  label: "mb-1 block text-sm font-medium text-slate-800",
  input: `block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 aria-invalid:border-rose-600 ${FOCUS}`,
  error: "mt-1 text-sm text-rose-700",
  primary: `min-h-11 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 ${FOCUS}`,
  secondary: `min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-400 ${FOCUS}`,
  slot: `${SLOT} border-slate-300 bg-white text-slate-900 hover:border-indigo-600`,
  slotSelected: `${SLOT} border-indigo-600 bg-indigo-600 font-semibold text-white`,
  slotSoldOut: `${SLOT} cursor-not-allowed border-slate-200 bg-slate-100 text-slate-500 line-through decoration-slate-400`,
  summary: "grid gap-1 rounded-lg bg-slate-50 p-4 text-sm text-slate-800",
};
