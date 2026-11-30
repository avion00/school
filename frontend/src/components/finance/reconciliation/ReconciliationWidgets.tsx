import { useEffect, useState } from "react";
import { CheckCircle2, FileSpreadsheet, Play, Search } from "lucide-react";
import { toast } from "sonner";

import { Money } from "@/components/finance/FinanceBits";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { SearchField } from "@/components/ui/FilterBar";
import { useStudentSearch, useUploadStatement } from "@/hooks/finance/useFinance";
import { downloadTable } from "@/lib/exportTable";
import { sumMoney } from "@/lib/finance/money";
import { formatMoney } from "@/lib/format";
import { parseStatement, type ParsedStatement } from "@/lib/finance/statement";
import { parseImportFile } from "@/lib/studentImport";
import { cn } from "@/lib/utils";
import type { TransactionRow } from "@/types/finance";

/** Upload → read in the browser → preview → matching runs → summary. */
export function UploadStatementDialog({ open, onOpenChange, today }: { open: boolean; onOpenChange: (open: boolean) => void; today: string }) {
  const upload = useUploadStatement();
  const [file, setFile] = useState("");
  const [parsed, setParsed] = useState<ParsedStatement | null>(null);
  const [reading, setReading] = useState(false);
  const resetUpload = upload.reset;
  useEffect(() => {
    if (!open) return;
    setFile("");
    setParsed(null);
    resetUpload();
  }, [open, resetUpload]);

  const read = async (chosen: File) => {
    setReading(true);
    try {
      setParsed(parseStatement(await parseImportFile(chosen)));
      setFile(chosen.name);
      resetUpload();
    } catch {
      toast.error("Couldn't read that file.");
    } finally {
      setReading(false);
    }
  };
  const result = upload.data;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle>Upload bank statement</DialogTitle>
          <DialogDescription>Columns named Date and Credit (or Amount); Reference, Description and Phone help matching.</DialogDescription>
        </DialogHeader>
        <FileDropzone accept=".csv,.xlsx,.xls" maxBytes={5 * 1024 * 1024} onFiles={([f]) => void read(f)} onError={(m) => toast.error(m)} hint="CSV or Excel · up to 5 MB · read in your browser" />
        <Button
          variant="link"
          size="sm"
          className="self-start px-0"
          onClick={() => void downloadTable({ filename: "bank-statement-sample", headers: ["Date", "Description", "Reference", "Credit", "Phone"], rows: [[today, "Fee deposit", "DEP-50001", 4500, ""]] }, "csv")}
        >
          <FileSpreadsheet aria-hidden />
          Download a sample
        </Button>
        <div aria-live="polite">
          {reading && <p className="text-sm text-fg-muted">Reading the file…</p>}
          {!reading && parsed && !result && (
            <Callout tone={parsed.problem ? "warning" : "info"} title={parsed.problem ?? `${file}: ${parsed.rows.length} payments · ${formatMoney(sumMoney(parsed.rows.map((r) => r.amount)))}`}>
              {parsed.skipped > 0 && `${parsed.skipped} rows without a date or incoming amount are skipped. `}
              {!parsed.problem && "Matched payments are receipted automatically; the rest wait for you."}
            </Callout>
          )}
          {result && (
            <Callout tone="info" icon={CheckCircle2} title="Matching finished">
              {result.matched} matched · {result.review} to review · {result.unmatched} unmatched
            </Callout>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            {result ? "Done" : "Cancel"}
          </Button>
          {!result && (
            <Button shape="pill" loading={upload.isPending} disabled={!parsed || Boolean(parsed.problem)} onClick={() => parsed && upload.mutate({ fileName: file, rows: parsed.rows })}>
              <Play aria-hidden />
              Run matching
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Under a row: pick who the money belongs to, from the suggestions or by search. */
export function AssignPanel({ row, loading, onAssign, onCancel }: { row: TransactionRow; loading: boolean; onAssign: (studentId: string) => void; onCancel: () => void }) {
  const [chosen, setChosen] = useState(row.candidates.length === 1 ? row.candidates[0].studentId : "");
  const [searching, setSearching] = useState(row.candidates.length === 0);
  const [text, setText] = useState("");
  const hits = useStudentSearch(text, 4);
  const options = searching
    ? (text.trim() ? (hits.data ?? []) : []).map((h) => ({ id: h.student.id, label: `${h.student.name} · ${h.student.label}`, detail: h.due ? `${formatMoney(h.due)} due` : "No dues" }))
    : row.candidates.map((c) => ({ id: c.studentId, label: `${c.student.name} · ${c.student.label}`, detail: `${c.invoiceNumber} · ${formatMoney(c.open)} open` }));
  return (
    <div className="space-y-2 rounded-tile border border-info/20 bg-info-soft/60 p-3">
      <p className="text-body font-semibold text-fg">
        {searching ? "Find the student" : `${row.candidates.length} possible ${row.candidates.length === 1 ? "student" : "students"}`}
      </p>
      {searching && <SearchField value={text} onChange={setText} label="Search for the student" placeholder="Name, roll, admission no. or phone" delay={200} />}
      <div role="radiogroup" aria-label="Student" className="space-y-1">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={chosen === o.id}
            onClick={() => setChosen(o.id)}
            className={cn("flex w-full items-center gap-2 rounded-control px-2 py-1.5 text-left text-body text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60", chosen === o.id ? "bg-surface shadow-card" : "hover:bg-surface/70")}
          >
            <span aria-hidden className={cn("flex h-4 w-4 items-center justify-center rounded-pill border-2", chosen === o.id ? "border-primary" : "border-fg-muted/50")}>
              {chosen === o.id && <span className="h-1.5 w-1.5 rounded-pill bg-primary" />}
            </span>
            <span className="flex-1">{o.label}</span>
            <span className="text-xs text-fg-muted">{o.detail}</span>
          </button>
        ))}
        {searching && text.trim() && !hits.isPending && options.length === 0 && (
          <p className="flex items-center gap-2 px-2 text-body text-fg-muted">
            <Search className="h-4 w-4" aria-hidden />
            No student matches.
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!searching && (
          <Button variant="ghost" size="xs" shape="pill" onClick={() => { setSearching(true); setChosen(""); }}>
            Someone else…
          </Button>
        )}
        <span className="flex-1" />
        <Button variant="outline" size="xs" shape="pill" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="xs" shape="pill" disabled={!chosen} loading={loading} onClick={() => onAssign(chosen)}>
          Assign to Selected · <Money amount={row.txn.amount} />
        </Button>
      </div>
    </div>
  );
}
