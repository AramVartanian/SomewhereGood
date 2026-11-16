export type PanelAlign = "left" | "right";

export interface Span {
  left: number;
  right: number;
}

/** The big number and its unit for the group size row. Empty means "not set". */
export function groupSizeText(size: number | null): { count: string; unit: string } {
  if (size === null) return { count: "Not set", unit: "" };
  return { count: String(size), unit: size === 1 ? "person" : "people" };
}

const fits = (left: number, width: number, bounds: Span) => left >= bounds.left && left + width <= bounds.right;

/** Which chip edge a panel lines up with: the preferred one, or the other when only that one stays inside the bounds. */
export function pickAlign(chip: Span, panelWidth: number, bounds: Span, preferred: PanelAlign): PanelAlign {
  const other: PanelAlign = preferred === "left" ? "right" : "left";
  const leftOf = (align: PanelAlign) => (align === "left" ? chip.left : chip.right - panelWidth);
  if (fits(leftOf(preferred), panelWidth, bounds)) return preferred;
  return fits(leftOf(other), panelWidth, bounds) ? other : preferred;
}
