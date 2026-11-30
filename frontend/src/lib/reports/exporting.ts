/** A report result → the shared export table (Excel and CSV). Pure. */
import type { ExportTable, TableCell } from "@/lib/exportTable";
import type { ReportCell, ReportColumn, ReportFormat, ReportResult } from "@/types/reports";
import { currencySymbol, formatDate } from "@/lib/format";

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** "mark-ledger-class-10-section-a.xlsx" */
export function fileNameOf(result: Pick<ReportResult, "title" | "filterLine">, format: ReportFormat): string {
  // Titles often repeat a choice ("… — First Terminal Exam"), so only their first part is used.
  const base = slug(`${result.title.split(" — ")[0]} ${result.filterLine}`).slice(0, 80).replace(/-$/, "");
  return `${base}.${format === "excel" ? "xlsx" : format}`;
}

/** Money is stored in paisa and exported as rupees, so spreadsheets can add it up. Dates follow the school's calendar. */
const plain = (column: ReportColumn, value: ReportCell | undefined): TableCell => {
  if (column.type === "money" && typeof value === "number") return value / 100;
  if (column.type === "date" && typeof value === "string" && value) return formatDate(value, { fallback: value });
  return value ?? "";
};

export function toExportTable(result: ReportResult): ExportTable {
  const { columns } = result;
  return {
    filename: fileNameOf(result, "csv").replace(/\.csv$/, ""),
    sheet: result.title.replace(/[\\/?*[\]:]/g, " "),
    intro: [result.title, result.filterLine, `Source: ${result.source}`].filter(Boolean),
    headers: columns.map((c) => (c.type === "money" ? `${c.label} (${currencySymbol()})` : c.label)),
    rows: result.rows.map((r) => columns.map((c) => plain(c, r.cells[c.key]))),
    totals: result.totals ? columns.map((c) => plain(c, result.totals![c.key])) : undefined,
  };
}

/** Roughly how big the downloaded file is (for the downloads list). */
export const estimateBytes = (result: ReportResult) => 2048 + result.rows.length * result.columns.length * 14;
