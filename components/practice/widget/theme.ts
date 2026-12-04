import type { PracticeTheme } from "@/components/practice/shared/theme";

export const RESTAURANT_NAME = "Saltgrass Canteen";
export const WIDGET_PATHS = { home: "/practice/widget", frame: "/practice/widget/frame" } as const;

export const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500";
export const PILL = `inline-flex min-h-12 items-center justify-center rounded-full px-6 text-sm font-semibold ${FOCUS}`;
const SLOT = `min-h-11 rounded-full border px-2 py-2 text-sm tabular-nums ${FOCUS}`;

/** The booking frame: white card, pill buttons, amber on near-black. */
export const widgetTheme: PracticeTheme = {
  heading: "text-lg font-semibold text-zinc-900",
  subheading: "text-sm font-semibold text-zinc-700",
  muted: "mt-1 text-sm text-zinc-600",
  label: "mb-1 block text-sm font-medium text-zinc-800",
  input: `block w-full rounded-2xl border border-zinc-300 bg-white px-4 py-2.5 text-base text-zinc-900 aria-invalid:border-red-600 ${FOCUS}`,
  error: "mt-1 text-sm text-red-700",
  primary: `${PILL} bg-amber-400 text-zinc-950 hover:bg-amber-300`,
  secondary: `${PILL} border border-zinc-300 bg-white text-zinc-800 hover:border-zinc-900 disabled:cursor-not-allowed disabled:text-zinc-400`,
  slot: `${SLOT} border-zinc-300 bg-white text-zinc-900 hover:border-zinc-900`,
  slotSelected: `${SLOT} border-zinc-900 bg-zinc-900 font-semibold text-white`,
  slotSoldOut: `${SLOT} cursor-not-allowed border-zinc-200 bg-zinc-100 text-zinc-500`,
  summary: "grid gap-1 rounded-2xl bg-zinc-100 p-4 text-sm text-zinc-800",
};
