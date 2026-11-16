/**
 * The landing page text styles, one string each, so every label, caption and chip reads the same.
 * Inter only: 12 for labels and captions, 14 for chips and tiles.
 */
export const LABEL = "text-xs font-medium text-muted";
export const CAPTION = "text-xs text-muted";
export const CHIP_TEXT = "text-sm font-medium";

const TILE = "flex min-h-11 w-full items-center gap-2.5 rounded-2xl border px-2.5 py-1.5 text-left transition-colors";

/** A choice inside a picker panel. The chosen one is soft red with a red edge. */
export const tileClass = (selected: boolean) => `${TILE} ${CHIP_TEXT} ${selected ? "border-red/40 bg-red-soft text-red" : "border-line bg-paper text-ink hover:bg-cream"}`;
