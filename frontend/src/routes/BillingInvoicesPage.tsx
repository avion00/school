import { useState } from "react";
import { Layers, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { GenerateInvoicesForm } from "@/components/billing/forms/GenerateInvoicesForm";
import { InvoiceForm } from "@/components/billing/forms/InvoiceForm";
import { PaymentForm } from "@/components/billing/forms/PaymentForm";
import { InvoicesSummaryCards } from "@/components/billing/InvoicesSummaryCards";
import { InvoicesTable, type InvoiceAction } from "@/components/billing/InvoicesTable";
import { InvoicesToolbar, type InvoicesFilters } from "@/components/billing/InvoicesToolbar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/layout/PageHeader";
import { PremiumEmptyState } from "@/components/ui/PremiumEmptyState";
import { PremiumSkeleton } from "@/components/ui/PremiumSkeleton";
import type { Invoice } from "@/api/types/billing";
import { INVOICE_ORDERING, INVOICE_STATUS_VALUE, useCancelInvoice, useInvoicesPage, useInvoiceStats, useMoney } from "@/api/billing";
import { ordering, useDebounced, useListState } from "@/api/paged";
import { errorMessage } from "@/api/http";
import { useAuth } from "@/lib/auth";

const PAGE_SIZE = 10;
type SortField = "invoiceNo" | "studentName" | "issueDate" | "dueDate" | "amount" | "balance" | "status";
type SortDir = "asc" | "desc";

const DEFAULTS = { search: "", status: "all", className: "all", sort: "issueDate", dir: "desc" };

export function BillingInvoicesPage() {
  const money = useMoney();
  const navigate = useNavigate();
  const cancel = useCancelInvoice();
  const { hasPermission } = useAuth();
  const [generateOpen, setGenerateOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string | number>>(new Set());
  // Search, filters, sort and page live in the URL; the server does the work.
  const list = useListState(DEFAULTS);
  const filters: InvoicesFilters = list.state;
  const sortField = list.state.sort as SortField;
  const sortDir = list.state.dir as SortDir;
  const search = useDebounced(filters.search);
  const stats = useInvoiceStats();
  const query = useInvoicesPage({
    search: search || undefined,
    status: filters.status !== "all" ? INVOICE_STATUS_VALUE[filters.status as keyof typeof INVOICE_STATUS_VALUE] : undefined,
    student__class_level__name: filters.className !== "all" ? filters.className : undefined,
    ordering: ordering(INVOICE_ORDERING, sortField, sortDir),
  }, list.page, PAGE_SIZE);
  const classes = stats.data?.classes ?? [];
  const [createOpen, setCreateOpen] = useState(false);
  const [paymentInvoice, setPaymentInvoice] = useState<Invoice | null>(null);

  function updateFilters(next: Partial<InvoicesFilters>) {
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

  const hasActiveFilter = !!filters.search || filters.status !== "all" || filters.className !== "all";

  const total = query.count;
  const paginated: Invoice[] = query.rows;

  function handleAction(inv: Invoice, action: InvoiceAction) {
    switch (action) {
      case "view": case "print": navigate(`/billing/invoices/${inv.id}`); break;
      case "record-payment": setPaymentInvoice(inv); break;
      case "cancel": {
        const reason = window.prompt(`Cancel ${inv.invoiceNo}? Give a reason (invoices with payments must have them reversed first).`);
        if (!reason?.trim()) return;
        cancel.mutate({ id: inv.id, reason: reason.trim() }, {
          onSuccess: () => toast.success(`${inv.invoiceNo} cancelled.`),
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
            {total} invoice{total !== 1 ? "s" : ""}{" "}
            {hasActiveFilter && (
              <span className="text-base font-normal text-muted-foreground">(filtered from {stats.data?.count ?? total} total)</span>
            )}
          </>
        }
        description="Manage fee invoices, payments, and balances."
        actions={
          hasPermission("fee.create") ? (<>
            <Button size="sm" variant="outline" className="h-9 gap-1.5 rounded-xl" onClick={() => setGenerateOpen(true)}>
              <Layers className="h-4 w-4" /> Bill a Class
            </Button>
            <Button size="sm" className="h-9 gap-1.5 rounded-xl" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Create Invoice
            </Button>
          </>) : undefined
        }
      />

      {query.isError && (
        <PremiumEmptyState title="Couldn't load invoices" description={errorMessage(query.error)}
          action={<Button size="sm" variant="outline" onClick={() => query.refetch()}>Try again</Button>} />
      )}
      {query.isLoading && <PremiumSkeleton className="h-72 w-full rounded-2xl" />}
      {query.isSuccess && (<>
      {stats.data && <InvoicesSummaryCards stats={stats.data} />}

      <InvoicesToolbar filters={filters} onFiltersChange={updateFilters} hasActiveFilter={hasActiveFilter} onReset={resetFilters} classes={classes} />

      <InvoicesTable
        invoices={paginated}
        onAction={handleAction}
        sortField={sortField}
        sortDir={sortDir}
        onSort={handleSort}
        selected={selected}
        onSelectionChange={setSelected}
        pagination={{ page: list.page, pageSize: PAGE_SIZE, total, onPage: (p) => { list.setPage(p); setSelected(new Set()); }, itemLabel: "invoices" }}
        hasActiveFilter={hasActiveFilter}
        onResetFilters={resetFilters}
        canCollect={hasPermission("fee.collect")}
        canCancel={hasPermission("fee.create")}
      />
      </>)}

      <Dialog open={generateOpen} onOpenChange={setGenerateOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Bill a Class</DialogTitle>
            <DialogDescription>Create invoices for every active student from the fee structures.</DialogDescription>
          </DialogHeader>
          <GenerateInvoicesForm onCancel={() => setGenerateOpen(false)} onSaved={() => setGenerateOpen(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create Invoice</DialogTitle>
            <DialogDescription>A one-off invoice for a single student.</DialogDescription>
          </DialogHeader>
          <InvoiceForm onCancel={() => setCreateOpen(false)} onSaved={(id) => { setCreateOpen(false); navigate(`/billing/invoices/${id}`); }} />
        </DialogContent>
      </Dialog>

      <Dialog open={!!paymentInvoice} onOpenChange={(o) => !o && setPaymentInvoice(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Record Payment</DialogTitle>
            <DialogDescription>{paymentInvoice && `${paymentInvoice.invoiceNo} — balance ${money(paymentInvoice.balance)}`}</DialogDescription>
          </DialogHeader>
          {paymentInvoice && (
            <PaymentForm defaultInvoiceId={paymentInvoice.id} onCancel={() => setPaymentInvoice(null)}
              onSaved={(id) => { setPaymentInvoice(null); navigate(`/billing/receipts/${id}`); }} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
