/** Class names shared by the lab page: plain neutrals, small corners, one visible focus ring. */
export const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900";

export const LAB = {
  panel: "rounded border border-neutral-300 bg-white",
  panelTitle: "text-sm font-semibold text-neutral-900",
  label: "block text-sm font-medium text-neutral-800",
  control: `mt-1 block h-11 w-full rounded border border-neutral-400 bg-white px-3 text-base text-neutral-900 tabular-nums disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-500 ${FOCUS}`,
  primary: `inline-flex h-11 items-center justify-center gap-2 rounded bg-neutral-900 px-5 text-sm font-semibold text-white hover:bg-neutral-700 disabled:cursor-not-allowed disabled:bg-neutral-400 ${FOCUS}`,
  secondary: `inline-flex h-11 items-center justify-center gap-2 rounded border border-neutral-400 bg-white px-4 text-sm font-medium text-neutral-900 hover:bg-neutral-100 ${FOCUS}`,
  muted: "text-sm text-neutral-600",
  icon: { size: 16, strokeWidth: 1.5 },
} as const;
