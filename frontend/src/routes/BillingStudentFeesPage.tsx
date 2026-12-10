import { useState } from "react";
import { Pencil, Plus, Settings2, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { FeeStatement } from "@/components/billing/FeeStatement";
import { FeeStructureForm } from "@/components/billing/forms/FeeStructureForm";
import { InvoiceForm } from "@/components/billing/forms/InvoiceForm";
import { PaymentForm } from "@/components/billing/forms/PaymentForm";
import { StudentFeesSummaryCards } from "@/components/billing/StudentFeesSummaryCards";
import { StudentFeesTable, type StudentFeeAction } from "@/components/billing/StudentFeesTable";
import { StudentFeesToolbar, type StudentFeesFilters } from "@/components/billing/StudentFeesToolbar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/layout/PageHeader";
import { PremiumCard } from "@/components/ui/PremiumCard";
import { PremiumEmptyState } from "@/components/ui/PremiumEmptyState";
import { PremiumSkeleton } from "@/components/ui/PremiumSkeleton";
import {
  FEE_STATUS_VALUE, STUDENT_FEE_ORDERING, useDeleteStructure, useFeeStructures, useMoney, useStudentFeesPage,
  useStudentFeeStats,
} from "@/api/billing";
import { ordering, useDebounced, useListState } from "@/api/paged";
import { errorMessage } from "@/api/http";
import type { FeeStructure, StudentFee } from "@/api/types/billing";
import { useAuth } from "@/lib/auth";

const PAGE_SIZE = 10;
type SortField = "studentName" | "className" | "totalFee" | "paid" | "due" | "status" | "nextDueDate";
type SortDir = "asc" | "desc";

const DEFAULTS = { search: "", className: "all", section: "all", status: "all", sort: "studentName", dir: "asc" };

export function BillingStudentFeesPage() {
  const navigate = useNavigate();
  const money = useMoney();
  const { hasPermission } = useAuth();
  const structuresQuery = useFeeStructures();
  const feeStructures = structuresQuery.data ?? [];
  const deleteStructure = useDeleteStructure();
  const [structureForm, setStructureForm] = useState<{ open: boolean; structure?: FeeStructure }>({ open: false });
  const [dialog, setDialog] = useState<{ kind: "invoice" | "payment" | "statement"; row: StudentFee } | null>(null);
  const [selected, setSelected] = useState<Set<string | number>>(new Set());
  // Search, filters, sort and page live in the URL; the server does the work.
  const list = useListState(DEFAULTS);
  const filters: StudentFeesFilters = list.state;
  const sortField = list.state.sort as SortField;
  const sortDir = list.state.dir as SortDir;
  const search = useDebounced(filters.search);
  const stats = useStudentFeeStats();
  const feesQuery = useStudentFeesPage({
    search: search || undefined,
    class_name: filters.className !== "all" ? filters.className : undefined,
    section_name: filters.section !== "all" ? filters.section : undefined,
    status: filters.status !== "all" ? FEE_STATUS_VALUE[filters.status as keyof typeof FEE_STATUS_VALUE] : undefined,
    ordering: ordering(STUDENT_FEE_ORDERING, sortField, sortDir),
  }, list.page, PAGE_SIZE);
  const classes = stats.data?.classes ?? [];
  const sections = stats.data?.sections ?? [];


  function updateFilters(next: Partial<StudentFeesFilters>) {
    list.update(next);
    setSelected(new Set());
  }
  function resetFilters() {
    list.reset();
    setSelected(new Set());
  }
  function handleSort(field: string) {
    if (sortField === field) list.update({ dir: sortDir === "asc" ? "desc" : "asc" });
    else list.update({ sort: field, dir: "asc" });
  }

  const hasActiveFilter = !!filters.search || filters.className !== "all" || filters.section !== "all" || filters.status !== "all";

  const total = feesQuery.count;
  const paginated: StudentFee[] = feesQuery.rows;

  function handleAction(row: StudentFee, action: StudentFeeAction) {
    switch (action) {
      case "view": navigate(`/students/${row.studentId}`); break;
      case "generate-invoice": setDialog({ kind: "invoice", row }); break;
      case "record-payment": setDialog({ kind: "payment", row }); break;
      case "print-statement": setDialog({ kind: "statement", row }); break;
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={
          <>
            {total} student{total !== 1 ? "s" : ""}{" "}
            {hasActiveFilter && (
              <span className="text-base font-normal text-muted-foreground">(filtered from {stats.data?.students ?? total} total)</span>
            )}
          </>
        }
        description="Track student fee balances, discounts, and due dates."
      />

      {feesQuery.isError && (
        <PremiumEmptyState title="Couldn't load student fees" description={errorMessage(feesQuery.error)}
          action={<Button size="sm" variant="outline" onClick={() => feesQuery.refetch()}>Try again</Button>} />
      )}
      {feesQuery.isLoading && <PremiumSkeleton className="h-72 w-full rounded-2xl" />}

      {feesQuery.isSuccess && (<>
      {stats.data && <StudentFeesSummaryCards stats={stats.data} />}

      <PremiumCard className="p-4">
        <div className="flex flex-row items-center justify-between gap-3">
          <p className="flex items-center gap-1.5 text-[0.8125rem] font-semibold text-foreground">
            <Settings2 className="h-4 w-4 text-muted-foreground" /> Fee Structures
          </p>
          {hasPermission("fee.create") && (
          <Button size="sm" variant="outline" className="h-7 gap-1.5 text-[0.71875rem]" onClick={() => setStructureForm({ open: true })}>
            <Plus className="h-3.5 w-3.5" /> Add Fee Structure
          </Button>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {structuresQuery.isSuccess && feeStructures.length === 0 && (
            <p className="text-[0.75rem] text-muted-foreground">No fee structures yet. They are used to bill whole classes from the Invoices page.</p>
          )}
          {feeStructures.map((f) => (
            <span key={f.id} className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-[0.71875rem] text-foreground">
              {f.name} — {f.className} · {money(f.amount)} / {f.frequency}
              {hasPermission("fee.create") && (<>
                <button type="button" title="Edit" onClick={() => setStructureForm({ open: true, structure: f })}
                  className="text-muted-foreground hover:text-foreground"><Pencil className="h-3 w-3" /></button>
                <button type="button" title="Delete" className="text-muted-foreground hover:text-rose-600" onClick={() => {
                  if (!window.confirm(`Delete the fee structure "${f.name}"? Existing invoices are not affected.`)) return;
                  deleteStructure.mutate(f.id, { onError: (e) => toast.error(errorMessage(e)), onSuccess: () => toast.success("Fee structure deleted.") });
                }}><X className="h-3 w-3" /></button>
              </>)}
            </span>
          ))}
        </div>
      </PremiumCard>

      <StudentFeesToolbar filters={filters} onFiltersChange={updateFilters} hasActiveFilter={hasActiveFilter} onReset={resetFilters} sections={sections} classes={classes} />

      <StudentFeesTable
        studentFees={paginated}
        onAction={handleAction}
        sortField={sortField}
        sortDir={sortDir}
        onSort={handleSort}
        selected={selected}
        onSelectionChange={setSelected}
        pagination={{ page: list.page, pageSize: PAGE_SIZE, total, onPage: (p) => { list.setPage(p); setSelected(new Set()); }, itemLabel: "students" }}
        hasActiveFilter={hasActiveFilter}
        onResetFilters={resetFilters}
      />
      </>)}

      <Dialog open={structureForm.open} onOpenChange={(o) => !o && setStructureForm({ open: false })}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{structureForm.structure ? "Edit Fee Structure" : "Add Fee Structure"}</DialogTitle>
            <DialogDescription>A fee charged per class (or all classes) for an academic year.</DialogDescription>
          </DialogHeader>
          <FeeStructureForm key={structureForm.structure?.id ?? "new"} structure={structureForm.structure}
            onCancel={() => setStructureForm({ open: false })} onSaved={() => setStructureForm({ open: false })} />
        </DialogContent>
      </Dialog>

      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {dialog?.kind === "invoice" ? "Create Invoice" : dialog?.kind === "payment" ? "Record Payment" : "Fee Statement"}
            </DialogTitle>
            <DialogDescription>{dialog?.row.studentName} · {dialog?.row.admissionNo}</DialogDescription>
          </DialogHeader>
          {dialog?.kind === "invoice" && (
            <InvoiceForm defaultStudentId={dialog.row.studentId} onCancel={() => setDialog(null)}
              onSaved={(id) => { setDialog(null); navigate(`/billing/invoices/${id}`); }} />
          )}
          {dialog?.kind === "payment" && (
            <PaymentForm studentId={dialog.row.studentId} onCancel={() => setDialog(null)}
              onSaved={(id) => { setDialog(null); navigate(`/billing/receipts/${id}`); }} />
          )}
          {dialog?.kind === "statement" && <FeeStatement studentId={dialog.row.studentId} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
