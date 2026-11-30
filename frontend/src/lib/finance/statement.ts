/**
 * A bank statement table (from CSV / Excel) → payment rows. Columns are found
 * by their header names; only money coming in is read.
 */
import { parseMoney } from "@/lib/finance/money";
import { normalizeDate } from "@/lib/studentImport";
import type { BankStatementRow } from "@/types/finance";

const COLUMNS = {
  date: ["date", "txn date", "transaction date", "value date"],
  description: ["description", "narration", "particulars", "payer", "remarks"],
  reference: ["reference", "ref", "ref no", "reference no", "cheque no", "transaction id"],
  amount: ["credit", "amount", "deposit", "cr"],
  phone: ["phone", "mobile", "contact"],
} as const;

type Column = keyof typeof COLUMNS;

const norm = (s: string) => s.trim().toLowerCase().replace(/[_.\s]+/g, " ").trim();

export interface ParsedStatement {
  rows: BankStatementRow[];
  /** Rows without a date or a positive amount. */
  skipped: number;
  problem: string | null;
}

export function parseStatement(table: string[][]): ParsedStatement {
  const header = (table[0] ?? []).map((h) => norm(String(h ?? "")));
  const at = Object.fromEntries((Object.keys(COLUMNS) as Column[]).map((key) => [key, header.findIndex((h) => (COLUMNS[key] as readonly string[]).includes(h))])) as Record<Column, number>;
  const missing = (["date", "amount"] as const).filter((k) => at[k] < 0);
  if (missing.length) return { rows: [], skipped: 0, problem: `The first row needs ${missing.map((m) => `a column named “${m}”`).join(" and ")}.` };
  const rows: BankStatementRow[] = [];
  let skipped = 0;
  table.slice(1).forEach((cells, i) => {
    const cell = (key: Column) => (at[key] >= 0 ? String(cells[at[key]] ?? "").trim() : "");
    const date = normalizeDate(cell("date"));
    // Extra decimals from spreadsheets are cut to paisa.
    const amount = parseMoney(cell("amount").replace(/(\.\d{2})\d+$/, "$1"));
    if (!date || !amount) {
      if (cells.some((c) => String(c ?? "").trim())) skipped++;
      return;
    }
    rows.push({ rowNo: i + 1, date, description: cell("description") || "Bank deposit", reference: cell("reference"), amount, phone: cell("phone") });
  });
  return { rows, skipped, problem: rows.length ? null : "No incoming payments were found." };
}
