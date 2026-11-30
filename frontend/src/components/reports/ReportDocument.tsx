/**
 * A report as A4 pages: letterhead, summary, table (totals on the last page),
 * signature lines and the trust line. The preview and the printout use it, so
 * what is seen is what prints.
 */
import { memo, type KeyboardEvent } from "react";

import { PrintSheet } from "@/components/print/PrintSheet";
import { StatusChip } from "@/components/ui/StatusChip";
import { pagesOf } from "@/lib/reports/runner";
import { cn } from "@/lib/utils";
import type { ReportColumn, ReportResult, ReportRow, SchoolDocumentProfile } from "@/types/reports";

import { Letterhead } from "./Letterhead";
import { formatCell, formatStamp, isNumericColumn } from "./meta";

const CHIP_COLUMNS = new Set(["result", "status", "decision", "group"]);
/** Day-by-day registers have a column per school day; they are set tighter. */
const isDense = (columns: ReportColumn[]) => columns.length > 16;

export function ReportTable({
  result,
  rows,
  totals,
  onRowClick,
}: {
  result: ReportResult;
  rows: ReportRow[];
  /** Show the totals row (the last page). */
  totals: boolean;
  onRowClick?: (row: ReportRow) => void;
}) {
  const { columns } = result;
  const dense = isDense(columns);
  // The first label column stays in view when the table scrolls sideways.
  const sticky = Math.max(0, columns.findIndex((c) => c.total === "label"));
  const cellClass = (i: number, c: ReportColumn) =>
    cn(
      "border-b border-r border-border/70 last:border-r-0",
      // Tighter on paper, so a page of rows stays on one sheet.
      dense ? "px-1 py-1 print:py-0" : "px-2 py-1.5 print:px-1.5 print:py-0",
      isNumericColumn(c.type) || c.type === "status" || c.type === "text" && i !== sticky ? "text-center" : "text-left",
      i === sticky && "sticky left-0 z-[1] bg-surface text-left print:static",
    );
  const onKey = (row: ReportRow) => (e: KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    onRowClick?.(row);
  };
  return (
    <table className={cn("w-full border-separate border-spacing-0 rounded-control border border-border tabular text-fg print:text-2xs", dense ? "text-2xs" : "text-xs")}>
      <caption className="sr-only">
        {result.title}. {result.filterLine}
      </caption>
      <thead>
        <tr>
          {columns.map((c, i) => (
            <th key={c.key} scope="col" className={cn(cellClass(i, c), "bg-primary-soft font-semibold", i === sticky && "bg-primary-soft", !dense && "whitespace-nowrap")}>
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr
            key={row.id}
            className={cn("break-inside-avoid", onRowClick && row.to && "group cursor-pointer focus-visible:outline-none")}
            tabIndex={onRowClick && row.to ? 0 : undefined}
            onClick={onRowClick && row.to ? () => onRowClick(row) : undefined}
            onKeyDown={onRowClick && row.to ? onKey(row) : undefined}
          >
            {columns.map((c, i) => {
              const tone = row.tones?.[c.key];
              const text = formatCell(row.cells[c.key], c.type);
              return (
                <td key={c.key} className={cn(cellClass(i, c), "group-hover:bg-surface-muted group-focus-visible:bg-primary-soft")}>
                  {tone && CHIP_COLUMNS.has(c.key) ? (
                    <StatusChip tone={tone} className="print:h-auto print:py-0">
                      {text}
                    </StatusChip>
                  ) : tone ? (
                    // The marker keeps a flagged figure readable without colour.
                    <span className={cn("inline-block rounded-control px-1.5 font-semibold", TONE_CELL[tone])}>
                      {text}
                      {!dense && tone === "danger" && <span className="sr-only"> (needs attention)</span>}
                      {!dense && tone === "danger" && <span aria-hidden>*</span>}
                    </span>
                  ) : (
                    text
                  )}
                </td>
              );
            })}
          </tr>
        ))}
        {totals && result.totals && (
          <tr className="font-semibold">
            {columns.map((c, i) => (
              <td key={c.key} className={cn(cellClass(i, c), "border-b-0")}>
                {result.totals![c.key] === null || result.totals![c.key] === undefined ? (c.total === "label" ? "" : "–") : formatCell(result.totals![c.key], c.type)}
              </td>
            ))}
          </tr>
        )}
      </tbody>
    </table>
  );
}

const TONE_CELL = {
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  neutral: "bg-surface-muted text-fg-muted",
  brand: "bg-primary-soft text-primary",
  violet: "bg-accent-violet-soft text-accent-violet",
  orange: "bg-accent-orange-soft text-accent-orange",
} as const;

export const ReportPageSheet = memo(function ReportPageSheet({
  result,
  profile,
  page,
  pages,
  onRowClick,
}: {
  result: ReportResult;
  profile: SchoolDocumentProfile;
  page: number;
  pages: ReportRow[][];
  onRowClick?: (row: ReportRow) => void;
}) {
  const last = page === pages.length - 1;
  return (
    <div className="space-y-3 print:space-y-2">
      <Letterhead profile={profile} title={result.title} subtitle={result.subtitle} />
      {result.rows.length ? (
        <ReportTable result={result} rows={pages[page] ?? []} totals={last} onRowClick={onRowClick} />
      ) : (
        <p className="py-10 text-center text-sm text-fg-muted">No records for these choices.</p>
      )}
      {last && result.signatures.length > 0 && (
        <div className="flex break-inside-avoid flex-wrap items-end justify-between gap-x-8 gap-y-6 pt-8 text-xs text-fg print:pt-6">
          {result.signatures.map((role) => {
            const name = profile.signatures.find((s) => s.role === role)?.name;
            return (
              <div key={role} className="min-w-32 border-t border-fg/40 pt-1 text-center">
                <p>{role}</p>
                {name && <p className="text-fg-muted">{name}</p>}
              </div>
            );
          })}
          <p>Date: ________</p>
        </div>
      )}
      <p className="flex flex-wrap justify-between gap-2 pt-2 text-2xs text-fg-muted">
        <span>
          Generated {formatStamp(result.generatedAt)}
          {result.filterLine && ` · ${result.filterLine}`} · From: {result.source}
        </span>
        <span>
          Page {page + 1} of {pages.length}
        </span>
      </p>
    </div>
  );
});

/** Everything on paper: each report starts on its own page. Mount while `usePrint` is printing. */
export function ReportPrintSheet({ results, profile }: { results: ReportResult[]; profile: SchoolDocumentProfile }) {
  return (
    <PrintSheet title={results[0]?.title}>
      {results.map((result, r) => {
        const pages = pagesOf(result);
        return (
          <div key={`${result.reportId}-${r}`} className={cn(result.layout === "landscape" && "print-landscape", r > 0 && "break-before-page")}>
            {pages.map((_, i) => (
              <div key={i} className={cn(i > 0 && "break-before-page")}>
                <ReportPageSheet result={result} profile={profile} page={i} pages={pages} />
              </div>
            ))}
          </div>
        );
      })}
    </PrintSheet>
  );
}
