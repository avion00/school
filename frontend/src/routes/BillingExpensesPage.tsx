import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import { ExpenseForm } from "@/components/billing/forms/ExpenseForm";
import { ExpensesSummaryCards } from "@/components/billing/ExpensesSummaryCards";
import { ExpensesTable, type ExpenseAction } from "@/components/billing/ExpensesTable";
import { ExpensesToolbar, type ExpensesFilters } from "@/components/billing/ExpensesToolbar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/layout/PageHeader";
import { PremiumEmptyState } from "@/components/ui/PremiumEmptyState";
import { PremiumSkeleton } from "@/components/ui/PremiumSkeleton";
import {
  EXPENSE_CATEGORY_VALUE, EXPENSE_ORDERING, METHOD_LABEL, METHOD_VALUE, useDeleteExpense, useExpenseAction,
  useExpensesPage, useExpenseStats,
} from "@/api/billing";
import { ordering, useDebounced, useListState } from "@/api/paged";
import { downloadFile } from "@/api/files";
import { errorMessage } from "@/api/http";
import type { Expense } from "@/api/types/billing";
import { useAuth } from "@/lib/auth";

const PAGE_SIZE = 10;
type SortField = "expenseId" | "category" | "vendor" | "amount" | "date" | "status";
type SortDir = "asc" | "desc";

const DEFAULTS = { search: "", category: "all", method: "all", status: "all", sort: "date", dir: "desc" };

export function BillingExpensesPage() {
  const act = useExpenseAction();
  const remove = useDeleteExpense();
  const { hasPermission } = useAuth();
  const can = { manage: hasPermission("finance.expense.manage"), approve: hasPermission("finance.expense.approve") };
  const [editing, setEditing] = useState<Expense | null>(null);
  const [selected, setSelected] = useState<Set<string | number>>(new Set());
  // Search, filters, sort and page live in the URL; the server does the work.
  const list = useListState(DEFAULTS);
  const filters: ExpensesFilters = list.state;
  const sortField = list.state.sort as SortField;
  const sortDir = list.state.dir as SortDir;
  const search = useDebounced(filters.search);
  const stats = useExpenseStats();
  const query = useExpensesPage({
    search: search || undefined,
    category: filters.category !== "all" ? EXPENSE_CATEGORY_VALUE[filters.category as keyof typeof EXPENSE_CATEGORY_VALUE] : undefined,
    payment_method: filters.method !== "all" ? METHOD_VALUE[filters.method as keyof typeof METHOD_VALUE] : undefined,
    status: filters.status !== "all" ? filters.status.toLowerCase() : undefined,
    ordering: ordering(EXPENSE_ORDERING, sortField, sortDir),
  }, list.page, PAGE_SIZE);
  const [addOpen, setAddOpen] = useState(false);

  function updateFilters(next: Partial<ExpensesFilters>) {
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

  const hasActiveFilter = !!filters.search || filters.category !== "all" || filters.method !== "all" || filters.status !== "all";

  const total = query.count;
  const paginated: Expense[] = query.rows;

  function handleAction(e: Expense, action: ExpenseAction) {
    const fail = (err: unknown) => toast.error(errorMessage(err));
    switch (action) {
      case "edit": setEditing(e); break;
      case "receipt":
        if (e.attachment) downloadFile(e.attachment as Parameters<typeof downloadFile>[0]).catch(fail);
        break;
      case "approve":
      case "reject": {
        const remarks = window.prompt(`${action === "approve" ? "Approve" : "Reject"} ${e.expenseId}? Optional remarks:`);
        if (remarks === null) return;
        act.mutate({ id: e.id, action, remarks }, { onSuccess: () => toast.success(`${e.expenseId} ${action === "approve" ? "approved" : "rejected"}.`), onError: fail });
        break;
      }
      case "pay": {
        const options = Object.entries(METHOD_LABEL).map(([v, l]) => `${v} (${l})`).join(", ");
        const method = window.prompt(`Mark ${e.expenseId} as paid. Payment method — one of: ${options}`, "bank");
        if (!method || !METHOD_LABEL[method.trim()]) { if (method) toast.error("Unknown payment method."); return; }
        act.mutate({ id: e.id, action: "pay", paymentMethod: method.trim() }, { onSuccess: () => toast.success(`${e.expenseId} marked as paid.`), onError: fail });
        break;
      }
      case "delete":
        if (!window.confirm(`Delete ${e.expenseId}?`)) return;
        remove.mutate(e.id, { onSuccess: () => toast.success(`${e.expenseId} deleted.`), onError: fail });
        break;
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={
          <>
            {total} expense{total !== 1 ? "s" : ""}{" "}
            {hasActiveFilter && (
              <span className="text-base font-normal text-muted-foreground">(filtered from {stats.data?.count ?? total} total)</span>
            )}
          </>
        }
        description="Track and approve outgoing school expenses."
        actions={can.manage ? (
          <Button size="sm" className="h-9 gap-1.5 rounded-xl" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" /> Add Expense
          </Button>
        ) : undefined}
      />

      {query.isError && (
        <PremiumEmptyState title="Couldn't load expenses" description={errorMessage(query.error)}
          action={<Button size="sm" variant="outline" onClick={() => query.refetch()}>Try again</Button>} />
      )}
      {query.isLoading && <PremiumSkeleton className="h-72 w-full rounded-2xl" />}
      {query.isSuccess && (<>

      {stats.data && <ExpensesSummaryCards stats={stats.data} />}

      <ExpensesToolbar filters={filters} onFiltersChange={updateFilters} hasActiveFilter={hasActiveFilter} onReset={resetFilters} />

      <ExpensesTable
        expenses={paginated}
        onAction={handleAction}
        sortField={sortField}
        sortDir={sortDir}
        onSort={handleSort}
        selected={selected}
        onSelectionChange={setSelected}
        pagination={{ page: list.page, pageSize: PAGE_SIZE, total, onPage: (p) => { list.setPage(p); setSelected(new Set()); }, itemLabel: "expenses" }}
        hasActiveFilter={hasActiveFilter}
        onResetFilters={resetFilters}
        can={can}
      />
      </>)}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Expense</DialogTitle>
            <DialogDescription>Log a new outgoing school expense. It needs approval before it's paid.</DialogDescription>
          </DialogHeader>
          <ExpenseForm onCancel={() => setAddOpen(false)} onSaved={() => setAddOpen(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Expense</DialogTitle>
            <DialogDescription>{editing?.expenseId}</DialogDescription>
          </DialogHeader>
          {editing && <ExpenseForm key={editing.id} expense={editing} onCancel={() => setEditing(null)} onSaved={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
