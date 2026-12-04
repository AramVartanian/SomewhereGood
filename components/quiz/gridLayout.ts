export type Columns = 2 | 3;

/** Desktop columns that fill every row evenly where the count allows it (3 for 6, 2 for 4). */
export function desktopColumns(count: number): Columns {
  if (count % 3 === 0) return 3;
  return count % 2 === 0 ? 2 : 3;
}

/** Full class names, spelled out so Tailwind can see them. */
export const DESKTOP_GRID: Record<Columns, string> = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-3",
};
