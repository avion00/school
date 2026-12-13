/** Plans & Billing › Invoices: every invoice to every school, issued automatically or by hand. */
import { useMemo, useState } from "react";
import { AlertTriangle, Ban, Download, Eye, FilePlus2, HandCoins, MoreHorizontal, Plus, ReceiptText, Send, Wallet } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { FilterBar, SearchField } from "@/components/ui/FilterBar";
import { KpiCard } from "@/components/ui/KpiCard";
import { PremiumDropdownMenu, type PremiumMenuEntry } from "@/components/ui/PremiumDropdownMenu";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { BillingPage } from "@/components/platform/billing/BillingPage";
import { InvoiceStatusChip, InvoiceTypeChip, Money } from "@/components/platform/billing/BillingBits";
import { InvoiceDialogs, type InvoiceAction } from "@/components/platform/billing/InvoiceDialogs";
import { INVOICE_STATUS, INVOICE_STATUSES, INVOICE_TYPE_LABEL, ledgerPaths } from "@/components/platform/billing/ledgerMeta";
import { NewInvoiceDrawer } from "@/components/platform/billing/NewInvoiceDrawer";
import { RecordPaymentDrawer } from "@/components/platform/billing/RecordPaymentDrawer";
import { usePlatformCan } from "@/components/platform/usePlatformCan";
import { useBillingPlans } from "@/hooks/useBilling";
import { useInvoices } from "@/hooks/useBillingLedger";
import { useInvoicePrint } from "@/hooks/useInvoicePrint";
import { useUrlState } from "@/hooks/useUrlState";
import { addDays } from "@/lib/billing/dates";
import { billingFiscalYear } from "@/lib/billing/numbering";
import { downloadTable } from "@/lib/exportTable";
import { currencySymbol, formatDate, formatMoney } from "@/lib/format";
import { today } from "@/services/platform/billingService";
import type { InvoiceRow } from "@/services/platform/billingLedger";
import type { Invoice, InvoiceType } from "@/types/billing";

const TYPES: InvoiceType[] = ["subscription", "proration", "add-on", "setup", "manual"];
const PERIODS = [
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "fy", label: "This fiscal year" },
  { value: "last-fy", label: "Last fiscal year" },
];

function inPeriod(issueDate: string, period: string) {
  if (!period) return true;
  const t = today();
  if (period === "30d") return issueDate >= addDays(t, -30);
  if (period === "90d") return issueDate >= addDays(t, -90);
  const fy = billingFiscalYear(t);
  return billingFiscalYear(issueDate) === (period === "fy" ? fy : fy - 1);
}

export function InvoicesPage() {
  const query = useInvoices();
  const plans = useBillingPlans().data ?? [];
  const navigate = useNavigate();
  const canManage = usePlatformCan("platform.invoices.manage");
  const canPay = usePlatformCan("platform.payments.manage");
  const [url, setUrl] = useUrlState({ status: "all", school: "", type: "", period: "", plan: "", q: "" });
  const [creating, setCreating] = useState(false);
  const [paying, setPaying] = useState<Invoice | null>(null);
  const [target, setTarget] = useState<{ invoice: Invoice; action: InvoiceAction } | null>(null);
  const { printInvoice, sheet } = useInvoicePrint();

  const all = useMemo(() => query.data?.rows ?? [], [query.data]);
  const k = query.data?.kpis;
  const schools = useMemo(() => [...new Map(all.map((r) => [r.invoice.schoolId, r.schoolName])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [all]);

  const filtered = all.filter(
    (r) =>
      (!url.school || r.invoice.schoolId === url.school) &&
      (!url.type || r.invoice.type === url.type) &&
      (!url.plan || r.planId === url.plan) &&
      inPeriod(r.invoice.issueDate, url.period) &&
      (!url.q || `${r.invoice.number} ${r.schoolName}`.toLowerCase().includes(url.q.toLowerCase())),
  );
  // "open" (from Outstanding links): everything still owed.
  const rows = filtered.filter((r) => url.status === "all" || r.invoice.status === url.status || (url.status === "open" && r.invoice.balance > 0));

  const exportRows = () => {
    const sym = currencySymbol();
    downloadTable(
      {
        filename: "invoices",
        sheet: "Invoices",
        headers: ["Number", "School", "Type", "Issue date", "Due date", `Subtotal (${sym})`, `Discount (${sym})`, `VAT (${sym})`, `Total (${sym})`, `Paid (${sym})`, `Balance (${sym})`, "Status"],
        rows: rows.map(({ invoice: i, schoolName }) => [i.number || "Draft", schoolName, INVOICE_TYPE_LABEL[i.type], i.issueDate, i.dueDate, i.subtotal / 100, i.discount / 100, i.vatAmount / 100, i.total / 100, (i.amountPaid + i.credited) / 100, i.balance / 100, INVOICE_STATUS[i.status].label]),
      },
      "excel",
    )
      .then(() => toast.success(`${rows.length} invoices downloaded.`))
      .catch(() => toast.error("Couldn't create the file."));
  };

  const menu = ({ invoice: i }: InvoiceRow): PremiumMenuEntry[] => {
    const live = i.status !== "draft" && i.status !== "void";
    return [
      { label: "View", icon: Eye, onClick: () => navigate(ledgerPaths.invoice(i.id)) },
      ...(canManage && live ? [{ label: "Send", icon: Send, onClick: () => setTarget({ invoice: i, action: "send" }) }] : []),
      ...(canPay && live && i.balance > 0 ? [{ label: "Record payment", icon: HandCoins, onClick: () => setPaying(i) }] : []),
      ...(canManage && live ? [{ label: "Credit note", icon: FilePlus2, onClick: () => setTarget({ invoice: i, action: "credit" }) }] : []),
      { label: "Download PDF", icon: Download, onClick: () => printInvoice(i.id) },
      ...(canManage && live && i.amountPaid === 0 ? (["separator" as const, { label: "Void", icon: Ban, danger: true, onClick: () => setTarget({ invoice: i, action: "void" }) }] as PremiumMenuEntry[]) : []),
    ];
  };

  const columns: DataTableColumn<InvoiceRow>[] = [
    { key: "number", header: "Number", sortValue: (r) => r.invoice.number, card: "title", render: (r) => <span className="font-mono text-sm text-fg">{r.invoice.number || <span className="text-fg-muted">Draft</span>}</span> },
    { key: "school", header: "School", sortValue: (r) => r.schoolName, render: (r) => <span className="font-medium text-fg">{r.schoolName}</span> },
    { key: "type", header: "Type", sortValue: (r) => r.invoice.type, render: (r) => <InvoiceTypeChip type={r.invoice.type} />, hideOnMobile: true },
    { key: "issued", header: "Issue date", sortValue: (r) => r.invoice.issueDate, render: (r) => formatDate(r.invoice.issueDate), hideOnMobile: true },
    {
      key: "due",
      header: "Due date",
      sortValue: (r) => r.invoice.dueDate,
      render: (r) => (
        <div>
          <p>{formatDate(r.invoice.dueDate)}</p>
          {r.daysOverdue > 0 && r.invoice.status !== "void" && <p className="text-xs font-medium text-danger">{r.daysOverdue} days overdue</p>}
        </div>
      ),
    },
    { key: "total", header: "Total", align: "right", sortValue: (r) => r.invoice.total, render: (r) => <Money amount={r.invoice.total} className="text-fg" /> },
    { key: "paid", header: "Paid", align: "right", sortValue: (r) => r.invoice.amountPaid + r.invoice.credited, render: (r) => <Money amount={r.invoice.amountPaid + r.invoice.credited} className="text-fg-muted" />, hideOnMobile: true },
    { key: "balance", header: "Balance", align: "right", sortValue: (r) => r.invoice.balance, render: (r) => (r.invoice.balance ? <Money amount={r.invoice.balance} className="font-medium text-fg" /> : <span className="text-fg-muted">—</span>) },
    { key: "status", header: "Status", sortValue: (r) => INVOICE_STATUSES.indexOf(r.invoice.status), render: (r) => <InvoiceStatusChip status={r.invoice.status} /> },
  ];

  return (
    <BillingPage
      title="Invoices"
      description="Every invoice to every school — issued automatically or by hand."
      actions={
        <>
          <Button variant="outline" shape="pill" size="lg" onClick={exportRows} disabled={!rows.length}>
            <Download aria-hidden />
            Export
          </Button>
          {canManage && (
            <Button shape="pill" size="lg" onClick={() => setCreating(true)}>
              <Plus aria-hidden />
              New Invoice
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard highlighted label="Invoiced this year" icon={ReceiptText} value={k ? formatMoney(k.invoicedThisYear) : "—"} footer={k && <span className="text-xs opacity-80">Fiscal year {k.fiscalYear}/{String((k.fiscalYear + 1) % 100).padStart(2, "0")}</span>} />
        <KpiCard label="Collected" icon={Wallet} value={k ? formatMoney(k.collected) : "—"} footer={<span className="text-xs text-fg-muted">This fiscal year, after refunds</span>} />
        <KpiCard label="Outstanding" icon={HandCoins} value={k ? formatMoney(k.outstanding) : "—"} link={{ to: ledgerPaths.invoices("status=open"), label: "Open invoices" }} footer={<span className="text-xs text-fg-muted">Across all open invoices</span>} />
        <KpiCard label="Overdue" icon={AlertTriangle} tone={k?.overdueCount ? "danger" : "default"} value={k ? formatMoney(k.overdue) : "—"} link={{ to: ledgerPaths.invoices("status=overdue"), label: "Overdue invoices" }} footer={<span className="text-xs font-medium text-danger">{k?.overdueCount ?? 0} invoices past due</span>} />
      </div>

      <Card>
        <div className="space-y-4 p-card">
          <div className="-mx-1 overflow-x-auto px-1">
            <SegmentedControl
              ariaLabel="Status"
              size="sm"
              value={url.status}
              onChange={(v) => setUrl({ status: v })}
              options={[{ value: "all", label: "All", count: filtered.length }, ...(url.status === "open" ? [{ value: "open", label: "Unpaid", count: filtered.filter((r) => r.invoice.balance > 0).length }] : []), ...INVOICE_STATUSES.map((s) => ({ value: s, label: INVOICE_STATUS[s].label, count: filtered.filter((r) => r.invoice.status === s).length, tone: s === "overdue" ? ("danger" as const) : undefined }))]}
            />
          </div>
          <FilterBar
            leading={<SearchField value={url.q} onChange={(q) => setUrl({ q })} label="Search invoices" placeholder="Number or school…" />}
            filters={[
              { key: "school", label: "School", value: url.school, onChange: (school) => setUrl({ school }), allLabel: "All schools", options: schools.map(([value, label]) => ({ value, label })) },
              { key: "type", label: "Type", value: url.type, onChange: (type) => setUrl({ type }), allLabel: "Any type", options: TYPES.map((t) => ({ value: t, label: INVOICE_TYPE_LABEL[t] })) },
              { key: "period", label: "Date", value: url.period, onChange: (period) => setUrl({ period }), allLabel: "Any date", options: PERIODS },
              { key: "plan", label: "Plan", value: url.plan, onChange: (plan) => setUrl({ plan }), allLabel: "All plans", options: plans.map(({ plan }) => ({ value: plan.id, label: plan.name })) },
            ]}
            onClearAll={() => setUrl({ school: "", type: "", period: "", plan: "", q: "" })}
          />
          <DataTable
            caption="Invoices"
            columns={columns}
            rows={rows}
            rowKey={(r) => r.invoice.id}
            loading={query.isPending}
            error={query.isError ? { message: query.error.message, onRetry: () => void query.refetch() } : undefined}
            onRowClick={(r) => navigate(ledgerPaths.invoice(r.invoice.id))}
            cardsOnPhone
            pageSize={15}
            empty={{ title: "No invoices match", description: "Try another status or clear the filters." }}
            rowActions={(r) => (
              <PremiumDropdownMenu
                align="end"
                width="w-48"
                items={menu(r)}
                trigger={
                  <button type="button" aria-label={`Actions for ${r.invoice.number || "draft"}`} onClick={(e) => e.stopPropagation()} className="flex h-7 w-7 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg">
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                }
              />
            )}
          />
        </div>
      </Card>

      <NewInvoiceDrawer open={creating} onOpenChange={setCreating} />
      <RecordPaymentDrawer open={!!paying} onOpenChange={(o) => !o && setPaying(null)} schoolId={paying?.schoolId} invoiceId={paying?.id} />
      <InvoiceDialogs invoice={target?.invoice ?? null} action={target?.action ?? null} onClose={() => setTarget((t) => (t ? { ...t, action: null } : t))} />
      {sheet}
    </BillingPage>
  );
}
