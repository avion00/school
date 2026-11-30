/** Grouping, sorting, totals and paging for report rows. Pure. */
import type { ReportCell, ReportColumn, ReportRow } from "@/types/reports";

export const numbersOf = (rows: ReportRow[], key: string): number[] =>
  rows.map((r) => r.cells[key]).filter((v): v is number => typeof v === "number" && Number.isFinite(v));

export const sumOf = (values: number[]) => values.reduce((a, b) => a + b, 0);

export function averageOf(values: number[], digits = 1): number | null {
  if (!values.length) return null;
  const f = 10 ** digits;
  return Math.round((sumOf(values) / values.length) * f) / f;
}

/** `part` of `whole` as a percentage (0 when there is nothing to count). */
export function percent(part: number, whole: number, digits = 1): number {
  if (!whole) return 0;
  const f = 10 ** digits;
  return Math.round((part / whole) * 100 * f) / f;
}

export function groupBy<T>(list: readonly T[], key: (item: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const item of list) {
    const k = key(item);
    const group = out.get(k);
    if (group) group.push(item);
    else out.set(k, [item]);
  }
  return out;
}

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** Sorted copy; empty cells always go last. */
export function sortRows(rows: ReportRow[], key: string, direction: "asc" | "desc" = "asc"): ReportRow[] {
  const sign = direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = a.cells[key];
    const y = b.cells[key];
    if (x === y) return 0;
    if (x === null || x === undefined) return 1;
    if (y === null || y === undefined) return -1;
    return sign * (typeof x === "number" && typeof y === "number" ? x - y : collator.compare(String(x), String(y)));
  });
}

/**
 * The totals row: what each column's `total` asks for. `label` columns carry the
 * row's name. Returns null when no column is totalled or there are no rows.
 */
export function totalsRow(columns: ReportColumn[], rows: ReportRow[]): Record<string, ReportCell> | null {
  if (!rows.length || !columns.some((c) => c.total && c.total !== "none" && c.total !== "label")) return null;
  const averaging = columns.every((c) => c.total !== "sum" && c.total !== "count");
  const out: Record<string, ReportCell> = {};
  for (const c of columns) {
    const values = numbersOf(rows, c.key);
    if (c.total === "sum") out[c.key] = sumOf(values);
    else if (c.total === "avg") out[c.key] = averageOf(values, c.type === "decimal" ? 2 : 1);
    else if (c.total === "count") out[c.key] = rows.length;
    else if (c.total === "label") out[c.key] = averaging ? "Class average" : "Total";
    else out[c.key] = null;
  }
  return out;
}

export function paginate<T>(list: T[], perPage: number): T[][] {
  const pages: T[][] = [];
  for (let i = 0; i < list.length; i += perPage) pages.push(list.slice(i, i + perPage));
  return pages.length ? pages : [[]];
}

/** Rows per A4 page, with room for the letterhead and signatures: portrait holds more than landscape. */
export const ROWS_PER_PAGE = { portrait: 28, landscape: 18 } as const;
