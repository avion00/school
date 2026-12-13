/** Runs a report definition: filters → rows, totals, summary, chart and its trust line. */
import { paginate, ROWS_PER_PAGE, totalsRow } from "@/lib/reports/aggregate";
import { describeFilters, resolveFilters } from "@/lib/reports/filters";
import type { FilterValues, ReportDefinition, ReportReference, ReportResult, ReportRow } from "@/types/reports";

/** A result cut into printed pages. */
export const pagesOf = (result: ReportResult): ReportRow[][] => paginate(result.rows, ROWS_PER_PAGE[result.layout]);

export function runReport(def: ReportDefinition, raw: FilterValues, reference: ReportReference, now: string = new Date().toISOString()): ReportResult {
  const filters = resolveFilters(def.filters, raw, reference);
  const columns = def.columns(filters);
  const rows = def.run(filters);
  const filterLine = describeFilters(def.filters, filters, reference);
  return {
    reportId: def.id,
    title: def.title?.(filters) ?? def.name,
    subtitle: filterLine,
    description: def.description,
    layout: def.layout,
    columns,
    rows,
    totals: totalsRow(columns, rows),
    summary: rows.length ? def.summary(rows, filters) : [],
    chart: def.chart?.(rows, filters) ?? null,
    filters,
    filterLine,
    source: def.source,
    generatedAt: now,
    signatures: def.signatures ?? [],
    insight: rows.length ? (def.insight?.(rows, filters) ?? null) : null,
    profile: def.profile?.(filters) ?? null,
  };
}
