/** Period-against-period changes and the class comparison score. Pure. */
import type { KpiDelta } from "@/types/reports";
import { formatNumber } from "@/lib/format";

export interface DeltaOptions {
  /** False for figures where a rise is bad (failures, dues). */
  higherIsBetter?: boolean;
  /** Appended to the number: "%", " students". */
  unit?: string;
  digits?: number;
  suffix?: string;
}

/**
 * The change from `previous` to `current`. Percentages are compared in points
 * (92.4 against 91.1 is "1.3%"). Null when there is nothing to compare with.
 */
export function delta(current: number | null, previous: number | null, { higherIsBetter = true, unit = "", digits = 1, suffix }: DeltaOptions = {}): KpiDelta | undefined {
  if (current === null || previous === null || !Number.isFinite(current) || !Number.isFinite(previous)) return undefined;
  const f = 10 ** digits;
  const change = Math.round((current - previous) * f) / f;
  const direction = change < 0 ? "down" : "up";
  return {
    label: `${formatNumber(Math.abs(change), { decimals: digits })}${unit}`,
    direction,
    good: change === 0 || (change > 0) === higherIsBetter,
    suffix,
  };
}

export const change = (current: number | null, previous: number | null): number | null =>
  current === null || previous === null ? null : Math.round((current - previous) * 10) / 10;

/** The biggest movers either way. */
export function movers<T>(list: T[], changeOf: (item: T) => number | null, count = 3): { improved: T[]; dropped: T[] } {
  const scored = list.map((item) => ({ item, c: changeOf(item) })).filter((x): x is { item: T; c: number } => x.c !== null);
  scored.sort((a, b) => b.c - a.c);
  return {
    improved: scored.filter((x) => x.c > 0).slice(0, count).map((x) => x.item),
    dropped: scored.filter((x) => x.c < 0).slice(-count).reverse().map((x) => x.item),
  };
}

export const CLASS_SCORE_WEIGHTS = { results: 0.5, attendance: 0.3, fees: 0.2 } as const;

/**
 * One number per class for "Classes Compared": results, attendance and fees,
 * weighted. A missing part drops out and the others share its weight.
 */
export function classScore(parts: { results: number | null; attendance: number | null; fees: number | null }): number | null {
  let total = 0;
  let weight = 0;
  for (const key of Object.keys(CLASS_SCORE_WEIGHTS) as (keyof typeof CLASS_SCORE_WEIGHTS)[]) {
    const v = parts[key];
    if (v === null) continue;
    total += v * CLASS_SCORE_WEIGHTS[key];
    weight += CLASS_SCORE_WEIGHTS[key];
  }
  return weight ? Math.round(total / weight) : null;
}
