/** Plans & Billing › Payments: money received from schools, online and by bank. */
import { useMemo, useState } from "react";
import { AlertTriangle, ArrowLeftRight, Download, Eye, Hourglass, MoreHorizontal, Plus, Undo2, Wallet } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { RingChart } from "@/components/charts/RingChart";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { FilterBar, SearchField } from "@/components/ui/FilterBar";
import { KpiCard } from "@/components/ui/KpiCard";
import { PremiumDropdownMenu, type PremiumMenuEntry } from "@/components/ui/PremiumDropdownMenu";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { BillingPage } from "@/components/platform/billing/BillingPage";
import { BillingMethodChip, Money, PaymentStatusChip } from "@/components/platform/billing/BillingBits";
import { METHOD_LABEL, PAYMENT_STATUS, ledgerPaths } from "@/components/platform/billing/ledgerMeta";
import { ReallocateDialog, RefundDialog, VerifyQueue } from "@/components/platform/billing/PaymentPanels";
import { RecordPaymentDrawer } from "@/components/platform/billing/RecordPaymentDrawer";
import { usePlatformCan } from "@/components/platform/usePlatformCan";
import { usePayments } from "@/hooks/useBillingLedger";
import { useUrlState } from "@/hooks/useUrlState";
import { downloadTable } from "@/lib/exportTable";
import { currencySymbol, formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { GATEWAYS } from "@/services/payments";
import type { PaymentRow } from "@/services/platform/billingLedger";
import type { Payment } from "@/types/billing";

const TABS = [
  { value: "all", label: "All" },
  { value: "verify", label: "To verify" },
  { value: "succeeded", label: "Succeeded" },
  { value: "failed", label: "Failed" },
  { value: "refunded", label: "Refunded" },
] as const;

const inTab = (p: Payment, tab: string) =>
  tab === "all" || (tab === "verify" ? p.status === "verifying" : tab === "refunded" ? p.status === "refunded" || p.status === "partially-refunded" : p.status === tab);

export function PaymentsPage() {
  const query = usePayments();
  const canManage = usePlatformCan("platform.payments.manage");
  const [url, setUrl] = useUrlState({ tab: "all", method: "", q: "" });
  const [recording, setRecording] = useState(false);
  const [refunding, setRefunding] = useState<Payment | null>(null);
  const [moving, setMoving] = useState<Payment | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  const all = useMemo(() => query.data?.rows ?? [], [query.data]);
  const k = query.data?.kpis;
  const filtered = all.filter((r) => (!url.method || r.payment.method === url.method) && (!url.q || `${r.schoolName} ${r.payment.reference} ${r.payment.gatewayTxnId ?? ""} ${r.invoiceNumbers.map((n) => n.number).join(" ")}`.toLowerCase().includes(url.q.toLowerCase())));
  const rows = filtered.filter((r) => inTab(r.payment, url.tab));

  const exportRows = () => {
    const sym = currencySymbol();
    downloadTable(
      {
        filename: "payments",
        sheet: "Payments",
        headers: ["Date", "School", "Method", "Reference", "Gateway txn", `Amount (${sym})`, `Refunded (${sym})`, "Allocated to", "Status"],
        rows: rows.map(({ payment: p, schoolName, invoiceNumbers }) => [p.receivedAt.slice(0, 10), schoolName, METHOD_LABEL[p.method], p.reference, p.gatewayTxnId ?? "", p.amount / 100, p.refunded / 100, invoiceNumbers.map((n) => n.number).join(", "), PAYMENT_STATUS[p.status].label]),
      },
      "excel",
    )
      .then(() => toast.success(`${rows.length} payments downloaded.`))
      .catch(() => toast.error("Couldn't create the file."));
  };

  const menu = ({ payment: p }: PaymentRow): PremiumMenuEntry[] => [
    { label: viewing === p.id ? "Hide details" : "View", icon: Eye, onClick: () => setViewing((v) => (v === p.id ? null : p.id)) },
    ...(canManage && p.status === "verifying" ? [{ label: "Verify", icon: Hourglass, onClick: () => setUrl({ tab: "verify" }) }] : []),
    ...(canManage && p.status === "succeeded" ? [{ label: "Reallocate", icon: ArrowLeftRight, onClick: () => setMoving(p) }] : []),
    ...(canManage && (p.status === "succeeded" || p.status === "partially-refunded") ? (["separator" as const, { label: "Refund", icon: Undo2, danger: true, onClick: () => setRefunding(p) }] as PremiumMenuEntry[]) : []),
  ];

  const columns: DataTableColumn<PaymentRow>[] = [
    { key: "date", header: "Date", sortValue: (r) => r.payment.receivedAt, render: (r) => formatDate(r.payment.receivedAt.slice(0, 10)) },
    { key: "school", header: "School", sortValue: (r) => r.schoolName, card: "title", render: (r) => <span className="font-medium text-fg">{r.schoolName}</span> },
    { key: "method", header: "Method", sortValue: (r) => r.payment.method, render: (r) => <BillingMethodChip method={r.payment.method} /> },
    {
      key: "ref",
      header: "Reference",
      sortValue: (r) => r.payment.reference,
      hideOnMobile: true,
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate font-mono text-xs text-fg">{r.payment.reference || "—"}</p>
          {(viewing === r.payment.id || r.payment.failureReason) && <p className={cn("text-xs", r.payment.failureReason ? "text-danger" : "text-fg-muted")}>{r.payment.failureReason ?? (r.payment.gatewayTxnId ? `Txn ${r.payment.gatewayTxnId}` : `By ${r.payment.verifiedBy ?? r.payment.source}`)}</p>}
        </div>
      ),
    },
    { key: "amount", header: "Amount", align: "right", sortValue: (r) => r.payment.amount, render: (r) => (<div className="text-right"><Money amount={r.payment.amount} className="text-fg" />{r.payment.refunded > 0 && <p className="text-xs text-fg-muted">−{formatMoney(r.payment.refunded)} refunded</p>}</div>) },
    {
      key: "alloc",
      header: "Allocated to",
      hideOnMobile: true,
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          {r.invoiceNumbers.map((n) => (
            <Link key={n.id} to={ledgerPaths.invoice(n.id)} onClick={(e) => e.stopPropagation()}>
              <StatusChip tone="neutral" className="font-mono hover:bg-surface-muted">
                {n.number}
              </StatusChip>
            </Link>
          ))}
          {r.payment.unallocated > 0 && <StatusChip tone="success">Credit {formatMoney(r.payment.unallocated)}</StatusChip>}
        </div>
      ),
    },
    { key: "status", header: "Status", sortValue: (r) => r.payment.status, render: (r) => <PaymentStatusChip status={r.payment.status} /> },
  ];

  return (
    <BillingPage
      title="Payments"
      description="Money received from schools — online and by bank."
      actions={
        <>
          <Button variant="outline" shape="pill" size="lg" onClick={exportRows} disabled={!rows.length}>
            <Download aria-hidden />
            Export
          </Button>
          {canManage && (
            <Button shape="pill" size="lg" onClick={() => setRecording(true)}>
              <Plus aria-hidden />
              Record Payment
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard highlighted label="Received this month" icon={Wallet} value={k ? formatMoney(k.receivedThisMonth) : "—"} footer={<span className="text-xs opacity-80">After refunds</span>} />
        <KpiCard label="Online share" value={k ? `${k.onlineShare}%` : "—"} aside={<RingChart value={k?.onlineShare ?? 0} label="Paid online this year" className="h-14 w-14" />} footer={<span className="text-xs text-fg-muted">Of this year's money, paid online</span>} />
        <KpiCard label="To verify" icon={Hourglass} tone={k?.toVerify ? "warning" : "default"} value={k?.toVerify ?? 0} link={{ to: ledgerPaths.payments("tab=verify"), label: "Bank slips to verify" }} footer={<span className="text-xs text-fg-muted">Bank slips waiting</span>} />
        <KpiCard label="Failed" icon={AlertTriangle} tone={k?.failed ? "danger" : "default"} value={k?.failed ?? 0} link={{ to: ledgerPaths.payments("tab=failed"), label: "Failed payments" }} footer={<span className="text-xs text-fg-muted">Schools can retry</span>} />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5" aria-label="Gateways">
        {Object.values(GATEWAYS).map((g) => (
          <div key={g.id} className={cn("rounded-tile border border-border bg-surface px-4 py-3", !g.enabled && "opacity-60")}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-fg">{g.label}</span>
              <StatusChip tone={g.enabled ? "warning" : "neutral"} size="sm">
                {g.enabled ? "Test mode" : "Not set up"}
              </StatusChip>
            </div>
            <p className="mt-1 text-xs text-fg-muted">
              Today <Money amount={k?.today[g.id] ?? 0} className="font-medium text-fg" />
            </p>
          </div>
        ))}
      </div>

      <Card>
        <div className="space-y-4 p-card">
          <div className="-mx-1 overflow-x-auto px-1">
            <SegmentedControl
              ariaLabel="Payments"
              size="sm"
              value={url.tab}
              onChange={(v) => setUrl({ tab: v })}
              options={TABS.map((t) => ({ value: t.value, label: t.label, count: filtered.filter((r) => inTab(r.payment, t.value)).length, tone: t.value === "failed" ? ("danger" as const) : undefined }))}
            />
          </div>
          {url.tab === "verify" ? (
            <VerifyQueue rows={rows} canManage={canManage} />
          ) : (
            <>
              <FilterBar
                leading={<SearchField value={url.q} onChange={(q) => setUrl({ q })} label="Search payments" placeholder="School, reference or invoice…" />}
                filters={[{ key: "method", label: "Method", value: url.method, onChange: (method) => setUrl({ method }), allLabel: "Any method", options: Object.entries(METHOD_LABEL).map(([value, label]) => ({ value, label })) }]}
                onClearAll={() => setUrl({ method: "", q: "" })}
              />
              <DataTable
                caption="Payments"
                columns={columns}
                rows={rows}
                rowKey={(r) => r.payment.id}
                loading={query.isPending}
                error={query.isError ? { message: query.error.message, onRetry: () => void query.refetch() } : undefined}
                cardsOnPhone
                pageSize={15}
                empty={{ title: "No payments match", description: "Try another tab or clear the filters." }}
                rowActions={(r) => (
                  <PremiumDropdownMenu
                    align="end"
                    width="w-44"
                    items={menu(r)}
                    trigger={
                      <button type="button" aria-label={`Actions for payment ${r.payment.reference || r.payment.id}`} className="flex h-7 w-7 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg">
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    }
                  />
                )}
              />
            </>
          )}
        </div>
      </Card>

      <RecordPaymentDrawer open={recording} onOpenChange={setRecording} />
      <RefundDialog payment={refunding} onClose={() => setRefunding(null)} />
      <ReallocateDialog payment={moving} onClose={() => setMoving(null)} />
    </BillingPage>
  );
}
