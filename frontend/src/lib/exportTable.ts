/**
 * One row model → CSV or Excel download. Excel loads SheetJS on demand (the
 * same lazy import the student import uses), so it never weighs on pages
 * that don't export. PDF goes through the print sheet (`usePrint`).
 */
import { downloadCsv } from "@/lib/csv";

export type TableCell = string | number | null | undefined;

export interface ExportTable {
  /** File name without extension. */
  filename: string;
  /** Sheet name (Excel). */
  sheet?: string;
  headers: string[];
  rows: TableCell[][];
  /** Lines above the headers (title, filters, source). */
  intro?: string[];
  /** A last row under the data. */
  totals?: TableCell[];
}

const blank = (r: TableCell[]) => r.map((c) => (c === null || c === undefined ? "" : c));

export async function downloadTable(table: ExportTable, format: "csv" | "excel"): Promise<void> {
  const body = table.totals ? [...table.rows, table.totals] : table.rows;
  if (format === "csv") {
    // CSV stays a plain table (no title lines), so it opens cleanly anywhere.
    downloadCsv(table.filename, table.headers, body);
    return;
  }
  const XLSX = await import("xlsx");
  const intro = table.intro?.length ? [...table.intro.map((line) => [line]), []] : [];
  const sheet = XLSX.utils.aoa_to_sheet([...intro, table.headers, ...body.map(blank)]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet, (table.sheet ?? "Report").slice(0, 31));
  XLSX.writeFile(wb, `${table.filename}.xlsx`);
}
