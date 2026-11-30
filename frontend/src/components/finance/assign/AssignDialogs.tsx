import { useEffect, useMemo, useState } from "react";
import { Download, FileSpreadsheet, Play, Search } from "lucide-react";
import { toast } from "sonner";

import { AmountRow, Money, StudentCell } from "@/components/finance/FinanceBits";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { SearchField } from "@/components/ui/FilterBar";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/Pagination";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { Skeleton } from "@/components/ui/skeleton";
import { useAddRule, useApplyConcession, useConcessionPreview, useFinanceReference, useGenerateInvoices, useInvoicePreview, useOptionalFees } from "@/hooks/finance/useFinance";
import { downloadTable } from "@/lib/exportTable";
import { formatMoney, formatNumber, currencySymbol } from "@/lib/format";
import { parseImportFile } from "@/lib/studentImport";
import { financeService } from "@/services/financeService";
import type { InvoicePreviewData } from "@/types/finance";

const PER_PAGE = 12;

/** Confirms the monthly run: nothing is billed before this. */
export function GenerateInvoicesDialog({ open, preview, onOpenChange, onDone }: { open: boolean; preview: InvoicePreviewData; onOpenChange: (open: boolean) => void; onDone?: () => void }) {
  const generate = useGenerateInvoices();
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      icon={Play}
      title={`Generate invoices for ${preview.monthLabel}?`}
      description="Invoices can't be edited or deleted afterwards; corrections are adjustments."
      confirmLabel={preview.students ? `Generate ${formatNumber(preview.students)} invoices` : "Nothing to generate"}
      loading={generate.isPending}
      onConfirm={() => {
        if (!preview.students) return onOpenChange(false);
        generate.mutate(preview.month, {
          onSuccess: (t) => {
            toast.success(`${formatNumber(t.students)} invoices generated · ${formatMoney(t.net)}`);
            onOpenChange(false);
            onDone?.();
          },
        });
      }}
    >
      <div className="space-y-1">
        <AmountRow label="Students" amount={formatNumber(preview.students)} />
        <AmountRow label="Gross amount" amount={formatMoney(preview.gross)} />
        <AmountRow label="Concessions" amount={formatMoney(-preview.concessions)} tone="success" />
        <AmountRow label="Net amount" amount={formatMoney(preview.net)} strong />
        {preview.skipped > 0 && <p className="pt-1 text-xs text-fg-muted">{preview.skipped} students are already billed and are skipped.</p>}
      </div>
    </ConfirmDialog>
  );
}

/** Every invoice the run would create, before anything is written. */
export function InvoicePreviewDrawer({ open, onOpenChange, onGenerate }: { open: boolean; onOpenChange: (open: boolean) => void; onGenerate: () => void }) {
  const preview = useInvoicePreview(undefined, open);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (preview.data?.rows ?? []).filter((r) => !term || r.name.toLowerCase().includes(term) || r.classLabel.toLowerCase() === term);
  }, [preview.data, search]);
  const data = preview.data;
  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={`Invoice Preview${data ? ` — ${data.monthLabel}` : ""}`}
      description="Nothing is billed until you confirm."
      headerAction={
        data && (
          <Button
            variant="outline"
            size="sm"
            shape="pill"
            onClick={() =>
              void downloadTable(
                { filename: `invoice-preview-${data.month}`, headers: ["Student", "Class", "Items", `Gross (${currencySymbol()})`, `Concession (${currencySymbol()})`, `Net (${currencySymbol()})`], rows: data.rows.map((r) => [r.name, r.classLabel, r.items.join(", "), r.gross / 100, r.concession / 100, r.net / 100]) },
                "excel",
              )
            }
          >
            <Download aria-hidden />
            Excel
          </Button>
        )
      }
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <p className="text-sm text-fg">
            {data ? (
              <>
                <strong>{formatNumber(data.students)}</strong> invoices · <strong className="tabular">{formatMoney(data.net)}</strong>
              </>
            ) : (
              "Working out the run…"
            )}
          </p>
          <Button shape="pill" onClick={onGenerate} disabled={!data?.students}>
            <Play aria-hidden />
            Generate
          </Button>
        </div>
      }
    >
      <div className="space-y-3 p-5">
        <SearchField value={search} onChange={(v) => { setSearch(v); setPage(1); }} label="Search the preview by name or class" placeholder="Name or class (8A)…" />
        {!data ? (
          <Skeleton className="h-96 w-full rounded-tile" />
        ) : rows.length === 0 ? (
          <EmptyState compact icon={Search} title={data.students ? "No student matches" : "Everyone is already billed"} />
        ) : (
          <>
            <ul className="divide-y divide-border">
              {rows.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((r) => (
                <li key={r.studentId} className="flex items-center gap-3 py-2">
                  <div className="min-w-0 flex-1">
                    <StudentCell name={r.name} detail={`${r.classLabel} · ${r.items.join(", ")}`} />
                  </div>
                  <div className="text-right">
                    <Money amount={r.net} className="text-sm font-semibold text-fg" />
                    {r.concession > 0 && <Money amount={-r.concession} className="block text-xs text-success" />}
                  </div>
                </li>
              ))}
            </ul>
            <Pagination page={page} pageSize={PER_PAGE} total={rows.length} onPageChange={setPage} itemLabel="invoices" />
          </>
        )}
      </div>
    </Drawer>
  );
}

/** A discount for one or many students, with its effect shown first. */
export function ConcessionDialog({ studentIds, open, onOpenChange, onDone }: { studentIds: string[]; open: boolean; onOpenChange: (open: boolean) => void; onDone?: () => void }) {
  const apply = useApplyConcession();
  const [label, setLabel] = useState("Hardship");
  const [percent, setPercent] = useState("10");
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!open) return;
    setReason("");
    setTouched(false);
  }, [open]);
  const value = Number(percent);
  const valid = value > 0 && value <= 100;
  const preview = useConcessionPreview(studentIds, value, open && valid && studentIds.length > 0);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-card border-border bg-surface">
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            if (!valid || !label.trim() || !reason.trim()) return;
            apply.mutate(
              { studentIds, percent: value, label, reason },
              {
                onSuccess: (r) => {
                  const parts = [r.applied && `${r.applied} applied`, r.pending && `${r.pending} sent for approval`, r.skipped && `${r.skipped} already had one`].filter(Boolean);
                  toast.success(parts.join(" · ") || "Nothing changed.");
                  onOpenChange(false);
                  onDone?.();
                },
              },
            );
          }}
        >
          <DialogHeader>
            <DialogTitle>Apply concession</DialogTitle>
            <DialogDescription>
              To {studentIds.length} {studentIds.length === 1 ? "student" : "students"}, on tuition, from the next invoice.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-[1fr_7rem] gap-3">
            <FormField label="Name" required error={touched && !label.trim() ? "Name it." : undefined}>
              <Input value={label} onChange={(e) => setLabel(e.target.value)} />
            </FormField>
            <FormField label="Percent" required error={!valid ? "1–100" : undefined}>
              <Input type="number" min={1} max={100} value={percent} onChange={(e) => setPercent(e.target.value)} className="text-right tabular" />
            </FormField>
          </div>
          <FormField label="Reason" required error={touched && !reason.trim() ? "A reason is required." : undefined}>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is it given?" />
          </FormField>
          <div aria-live="polite">
            {valid && preview.data && (
              <Callout tone={preview.data.needApproval ? "warning" : "info"} title={`${formatMoney(preview.data.monthly)} less each month`}>
                {preview.data.students} {preview.data.students === 1 ? "student" : "students"}.{" "}
                {preview.data.needApproval ? `${preview.data.needApproval} above the limit will wait for approval.` : "Within the limit: applies straight away."}
              </Callout>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" shape="pill" loading={apply.isPending} disabled={!valid || preview.isPending}>
              Apply
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function NewRuleDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const add = useAddRule();
  const reference = useFinanceReference();
  const [name, setName] = useState("");
  const [percent, setPercent] = useState("5");
  const [classId, setClassId] = useState("c10");
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) {
      setName("");
      setTouched(false);
    }
  }, [open]);
  const value = Number(percent);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-card border-border bg-surface">
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            if (!name.trim() || !(value > 0 && value <= 100)) return;
            add.mutate(
              { name, percent: value, classId },
              {
                onSuccess: () => {
                  toast.success("Rule added. Switch it on to preview its effect.");
                  onOpenChange(false);
                },
              },
            );
          }}
        >
          <DialogHeader>
            <DialogTitle>New concession rule</DialogTitle>
            <DialogDescription>A tuition discount for a whole class. It starts switched off.</DialogDescription>
          </DialogHeader>
          <FormField label="Name" required error={touched && !name.trim() ? "Name the rule." : undefined}>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Board year support" />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Class">
              <PremiumSelect aria-label="Class" value={classId} onChange={setClassId} options={reference.data?.classes.map((c) => ({ value: c.id, label: c.name })) ?? []} />
            </FormField>
            <FormField label="Percent of tuition" required error={!(value > 0 && value <= 100) ? "1–100" : undefined}>
              <Input type="number" min={1} max={100} value={percent} onChange={(e) => setPercent(e.target.value)} className="text-right tabular" />
            </FormField>
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" shape="pill" loading={add.isPending}>
              Add rule
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface ImportMatch {
  categoryId: string;
  categoryName: string;
  studentIds: string[];
}

/** Optional fees from a spreadsheet: "Admission No., Fee". Shows what matches before applying. */
export function BulkImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const apply = useOptionalFees();
  const reference = useFinanceReference();
  const [file, setFile] = useState("");
  const [matched, setMatched] = useState<ImportMatch[]>([]);
  const [unknown, setUnknown] = useState(0);
  const [reading, setReading] = useState(false);
  useEffect(() => {
    if (open) {
      setFile("");
      setMatched([]);
      setUnknown(0);
    }
  }, [open]);
  const optional = reference.data?.categories.filter((c) => c.optional) ?? [];
  const total = matched.reduce((n, m) => n + m.studentIds.length, 0);

  const read = async (chosen: File) => {
    setReading(true);
    try {
      const table = await parseImportFile(chosen);
      const groups = new Map<string, ImportMatch>();
      let missed = 0;
      for (const [admission = "", fee = ""] of table.slice(1)) {
        const category = optional.find((c) => c.name.toLowerCase().startsWith(fee.trim().toLowerCase()) && fee.trim());
        const hits = category && admission.trim() ? await financeService.searchStudents(admission.trim(), 2) : [];
        const hit = hits.find((h) => h.student.admissionNo.toLowerCase() === admission.trim().toLowerCase());
        if (!category || !hit) {
          missed++;
          continue;
        }
        const group = groups.get(category.id) ?? { categoryId: category.id, categoryName: category.name, studentIds: [] };
        group.studentIds.push(hit.student.id);
        groups.set(category.id, group);
      }
      setFile(chosen.name);
      setMatched([...groups.values()]);
      setUnknown(missed);
    } catch {
      toast.error("Couldn't read that file.");
    } finally {
      setReading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle>Bulk import optional fees</DialogTitle>
          <DialogDescription>A sheet with the columns “Admission No.” and “Fee”.</DialogDescription>
        </DialogHeader>
        <FileDropzone accept=".csv,.xlsx,.xls" maxBytes={2 * 1024 * 1024} onFiles={([f]) => void read(f)} onError={(m) => toast.error(m)} hint="CSV or Excel · up to 2 MB" />
        <Button
          variant="link"
          size="sm"
          className="self-start px-0"
          onClick={() => void downloadTable({ filename: "optional-fees-template", headers: ["Admission No.", "Fee"], rows: [["A2025-1032", "Transport"]] }, "excel")}
        >
          <FileSpreadsheet aria-hidden />
          Download the template
        </Button>
        <div aria-live="polite">
          {reading && <p className="text-sm text-fg-muted">Reading the file…</p>}
          {file && !reading && (
            <Callout tone={unknown ? "warning" : "info"} title={`${file}: ${total} to add`}>
              {matched.map((m) => (
                <p key={m.categoryId}>
                  {m.categoryName}: {m.studentIds.length} {m.studentIds.length === 1 ? "student" : "students"}
                </p>
              ))}
              {unknown > 0 && <p>{unknown} rows didn't match a student and an optional fee.</p>}
            </Callout>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            shape="pill"
            disabled={!total}
            loading={apply.isPending}
            onClick={async () => {
              let changed = 0;
              for (const m of matched) changed += await apply.mutateAsync({ studentIds: m.studentIds, categoryId: m.categoryId, add: true });
              toast.success(`${changed} optional fees added.`);
              onOpenChange(false);
            }}
          >
            Add {total || ""} fees
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
