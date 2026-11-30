import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { PaymentsSummaryCards } from "@/components/billing/PaymentsSummaryCards";
import { PaymentsTable, type PaymentAction } from "@/components/billing/PaymentsTable";
import { PaymentsToolbar, type PaymentsFilters } from "@/components/billing/PaymentsToolbar";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { PremiumEmptyState } from "@/components/ui/PremiumEmptyState";
import { PremiumSkeleton } from "@/components/ui/PremiumSkeleton";
import { METHOD_VALUE, PAYMENT_ORDERING, usePaymentsPage, usePaymentStats, useReversePayment } from "@/api/billing";
import { ordering, useDebounced, useListState } from "@/api/paged";
import { errorMessage } from "@/api/http";
import type { Payment } from "@/api/types/billing";
import { useAuth } from "@/lib/auth";

const PAGE_SIZE = 10;
type SortField = "paymentId" | "studentName" | "amount" | "paymentDate" | "status";
type SortDir = "asc" | "desc";

const DEFAULTS = { search: "", method: "all", status: "all", sort: "paymentDate", dir: "desc" };

export function BillingPaymentsPage() {
  const navigate = useNavigate();
  const reverse = useReversePayment();
  const { hasPermission } = useAuth();
  const [selected, setSelected] = useState<Set<string | number>>(new Set());
  // Search, filters, sort and page live in the URL; the server does the work.
  const list = useListState(DEFAULTS);
  const filters: PaymentsFilters = list.state;
  const sortField = list.state.sort as SortField;
  const sortDir = list.state.dir as SortDir;
  const search = useDebounced(filters.search);
  const stats = usePaymentStats();
  const query = usePaymentsPage({
    search: search || undefined,
    method: filters.method !== "all" ? METHOD_VALUE[filters.method as keyof typeof METHOD_VALUE] : undefined,
    is_reversed: filters.status === "all" ? undefined : filters.status === "Reversed",
    ordering: ordering(PAYMENT_ORDERING, sortField, sortDir),
  }, list.page, PAGE_SIZE);

  function updateFilters(next: Partial<PaymentsFilters>) {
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

  const hasActiveFilter = !!filters.search || filters.method !== "all" || filters.status !== "all";

  const total = query.count;
  const paginated: Payment[] = query.rows;

  function handleAction(p: Payment, action: PaymentAction) {
    switch (action) {
      case "view-receipt": navigate(`/billing/receipts/${p.id}`); break;
      case "view-invoice": navigate(`/billing/invoices/${p.invoiceId}`); break;
      case "reverse": {
        const reason = window.prompt(`Reverse ${p.paymentId}? The invoice balance goes back up. Give a reason.`);
        if (!reason?.trim()) return;
        reverse.mutate({ id: p.id, reason: reason.trim() }, {
          onSuccess: () => toast.success(`${p.paymentId} reversed.`),
          onError: (e) => toast.error(errorMessage(e)),
        });
        break;
      }
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={
          <>
            {total} payment{total !== 1 ? "s" : ""}{" "}
            {hasActiveFilter && (
              <span className="text-base font-normal text-muted-foreground">(filtered from {stats.data ? stats.data.count + stats.data.reversed : total} total)</span>
            )}
          </>
        }
        description="Track received payments, receipts, and reversals."
      />

      {query.isError && (
        <PremiumEmptyState title="Couldn't load payments" description={errorMessage(query.error)}
          action={<Button size="sm" variant="outline" onClick={() => query.refetch()}>Try again</Button>} />
      )}
      {query.isLoading && <PremiumSkeleton className="h-72 w-full rounded-2xl" />}
      {query.isSuccess && (<>

      {stats.data && <PaymentsSummaryCards stats={stats.data} />}

      <PaymentsToolbar filters={filters} onFiltersChange={updateFilters} hasActiveFilter={hasActiveFilter} onReset={resetFilters} />

      <PaymentsTable
        payments={paginated}
        onAction={handleAction}
        sortField={sortField}
        sortDir={sortDir}
        onSort={handleSort}
        selected={selected}
        onSelectionChange={setSelected}
        pagination={{ page: list.page, pageSize: PAGE_SIZE, total, onPage: (p) => { list.setPage(p); setSelected(new Set()); }, itemLabel: "payments" }}
        hasActiveFilter={hasActiveFilter}
        onResetFilters={resetFilters}
        canReverse={hasPermission("fee.refund")}
      />
      </>)}
    </div>
  );
}
