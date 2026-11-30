/** Number of validated categorical series slots (theme.css --color-series-1..5). */
export const SERIES_SLOTS = 5;

/**
 * Color for categorical series `i`, in fixed order. Past the last slot the
 * caller should fold extra series into "Other" or use small multiples
 * (never cycle colors).
 */
export function seriesColor(i: number): string {
  if (i >= SERIES_SLOTS) throw new Error(`Only ${SERIES_SLOTS} series colors exist; group the rest into "Other".`);
  return `hsl(var(--color-series-${i + 1}))`;
}

export interface SeriesDef<K extends string = string> {
  key: K;
  label: string;
  /** A token colour with a meaning ("hsl(var(--color-danger))" for failures) instead of the slot colour. */
  color?: string;
  /** Draw this series with the hatch (e.g. "last term" next to "this term"). Bar charts only. */
  hatched?: boolean;
  /** Draw as a faded "previous period" bar behind the current one. Bar charts only. */
  ghost?: boolean;
  /** Line charts: draw dashed in the colour of series `dashed` (its previous period). */
  dashed?: number;
}

/** Shared Recharts axis styling (hairline-free, muted ticks). */
export const AXIS_TICK = { className: "fill-fg-muted text-xs" } as const;
