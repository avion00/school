import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Ban, CalendarDays, ChevronDown, Coins, Download, Eye, FileText, Filter, HandCoins, MoreVertical, Printer, ReceiptText, RefreshCw, Send, Smartphone, Undo2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { RingChart } from "@/components/charts/RingChart";
import { ApprovalList } from "@/components/finance/ApprovalList";
import { FinancePage } from "@/components/finance/FinancePage";
import { AutoChip, Money, StudentCell } from "@/components/finance/FinanceBits";
import { financePaths, INVOICE_STATUS, METHOD_IDS, RECEIPT_STATUS, REQUEST_STATUS } from "@/components/finance/meta";
import { PreviewContent, PreviewPanel, ReceiptActionDialogs, type ReceiptAction } from "@/components/finance/payments/PreviewPanel";
import { PrintTable } from "@/components/print/PrintTable";
import { PersonAvatar } from "@/components/ui/avatar";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { BulkActionBar } from "@/components/ui/BulkActionBar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, TableSkeleton, type DataTableColumn } from "@/components/ui/DataTable";
import { DateInput } from "@/components/ui/DateInput";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import { Dropdown } from "@/components/ui/Dropdown";
import { SearchField } from "@/components/ui/FilterBar";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { MethodChip } from "@/components/ui/MethodChip";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { useExportPayments, useFinanceReference, usePayments, usePaymentsStats, useSendReceipt } from "@/hooks/finance/useFinance";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { usePrint } from "@/hooks/usePrint";
import { useUrlState } from "@/hooks/useUrlState";
import { downloadTable, type TableCell } from "@/lib/exportTable";
import { formatClock, formatDate, formatDayMonth, monthLabel } from "@/lib/finance/calendar";
import { formatMoney, currencySymbol, formatDateRange, formatDateTime } from "@/lib/format";
import { PAYMENT_METHOD } from "@/lib/finance/paymentMethods";
import { panelSwap } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { InvoiceRow, PaymentsPageData, PaymentsQuery, PaymentsTab, RefundRow, ReceiptRow, VoidRow } from "@/types/finance";
import { useSensitiveView } from "@/hooks/audit/useSensitiveView";
import { auditService } from "@/services/auditService";

const TABS: { value: PaymentsTab; label: string; icon: typeof ReceiptText }[] = [
  { value: "receipts", label: "Receipts", icon: ReceiptText },
  { value: "invoices", label: "Invoices", icon: FileText },
  { value: "refunds", label: "Refunds", icon: RefreshCw },
  { value: "voided", label: "Voided", icon: Ban },
];
const PAGE_SIZE = 8;

function rangeLabel(from: string, to: string) {
  if (!from || !to) return "Dates";
  return formatDateRange(from, to, { withYear: true });
}

function DateRange({ from, to, today, onChange }: { from: string; to: string; today: string; onChange: (from: string, to: string) => void }) {
  const [custom, setCustom] = useState(false);
  const [draft, setDraft] = useState({ from, to });
  const monthStart = `${today.slice(0, 7)}-01`;
  const weekStart = today ? `${today.slice(0, 8)}${String(Math.max(1, Number(today.slice(8)) - 6)).padStart(2, "0")}` : "";
  return (
    <>
      <Dropdown
        label="Date range"
        onSelect={(v) => {
          if (v === "today") onChange(today, today);
          else if (v === "week") onChange(weekStart, today);
          else if (v === "month") onChange(monthStart, today);
          else {
            setDraft({ from, to });
            setCustom(true);
          }
        }}
        items={[
          { value: "today", label: "Today" },
          { value: "week", label: "Last 7 days" },
          { value: "month", label: "This month" },
          { value: "custom", label: "Choose dates…" },
        ]}
        trigger={
          <Button variant="outline" shape="pill" size="lg">
            <CalendarDays aria-hidden />
            {rangeLabel(from, to)}
            <ChevronDown aria-hidden />
          </Button>
        }
      />
      <Dialog open={custom} onOpenChange={setCustom}>
        <DialogContent className="max-w-sm rounded-card border-border bg-surface">
          <DialogHeader>
            <DialogTitle>Choose dates</DialogTitle>
            <DialogDescription>Individual records are kept from November 2025.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="From">
              <DateInput value={draft.from} max={draft.to} onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))} />
            </FormField>
            <FormField label="To">
              <DateInput value={draft.to} min={draft.from} max={today} onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))} />
            </FormField>
          </div>
          <DialogFooter>
            <Button
              shape="pill"
              disabled={!draft.from || !draft.to || draft.from > draft.to}
              onClick={() => {
                onChange(draft.from, draft.to);
                setCustom(false);
              }}
            >
              Apply
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** The rows of a tab as a plain table, for Excel, CSV and PDF. */
function tableOf(tab: PaymentsTab, data: PaymentsPageData): { headers: string[]; rows: TableCell[][] } {
  if (tab === "invoices") {
    return {
      headers: ["Invoice No.", "Month", "Due", "Student", "Class", `Total (${currencySymbol()})`, `Balance (${currencySymbol()})`, "Status"],
      rows: data.invoices.map((r) => [r.invoice.number, monthLabel(r.invoice.month), formatDate(r.invoice.dueDate), r.studentName, r.classLabel, r.total / 100, r.open / 100, INVOICE_STATUS[r.status].label]),
    };
  }
  if (tab === "refunds") {
    return {
      headers: ["Receipt No.", "Student", `Amount (${currencySymbol()})`, "Reason", "Asked by", "Status"],
      rows: data.refunds.map((r) => [r.receipt.number, r.receipt.studentName, r.refund.amount / 100, r.refund.reason, r.refund.requestedBy, REQUEST_STATUS[r.approval.status].label]),
    };
  }
  if (tab === "voided") {
    return {
      headers: ["Receipt No.", "Student", `Amount (${currencySymbol()})`, "Reason", "Status"],
      rows: data.voided.map((r) => [r.receipt.number, r.receipt.studentName, r.receipt.amount / 100, r.voidRecord?.reason ?? r.approval?.reason ?? "", r.voidRecord ? "Void" : "Pending approval"]),
    };
  }
  return {
    headers: ["Receipt No.", "Date", "Student", "Class", "Items", "Method", "Reference", `Amount (${currencySymbol()})`, "Status", "Cashier"],
    rows: data.receipts.map(({ receipt: r, status }) => [r.number, formatDateTime(r.paidAt), r.studentName, r.classLabel, r.items.map((i) => i.label).join(", "), PAYMENT_METHOD[r.method].label, r.reference ?? "", r.amount / 100, RECEIPT_STATUS[status].label, r.cashierName]),
  };
}

const struck = (voided: boolean) => (voided ? "text-fg-muted line-through" : "font-semibold text-fg");

function itemSummary(items: readonly { label: string }[]) {
  const names = new Map<string, number>();
  for (const i of items) {
    const name = i.label.split(" · ")[0].replace(/ Fee$/, "");
    names.set(name, (names.get(name) ?? 0) + 1);
  }
  return [...names].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(", ");
}

/** Finance › Payments & Invoices: every receipt and invoice, searchable and printable, never deleted. */
export function PaymentsPage() {
  const reference = useFinanceReference();
  const today = reference.data?.today ?? "";
  useSensitiveView({ key: "finance:payments", module: "fees", what: "Viewed fee amounts: payments and invoices" });
  const [url, setUrl] = useUrlState({ tab: "receipts", id: "", from: "", to: "", class: "all", method: "all", cashier: "all", status: "all", q: "", page: "1" });
  const tab: PaymentsTab = TABS.some((t) => t.value === url.tab) ? (url.tab as PaymentsTab) : "receipts";
  const from = url.from || (today ? `${today.slice(0, 7)}-01` : "");
  const to = url.to || today;
  const page = Math.max(1, Number(url.page) || 1);
  const query: PaymentsQuery = { tab, from, to, classId: url.class, method: url.method as PaymentsQuery["method"], cashier: url.cashier, status: url.status, search: url.q, page, pageSize: PAGE_SIZE };
  const payments = usePayments(query);
  const stats = usePaymentsStats();
  const exporter = useExportPayments();
  const send = useSendReceipt();
  const { printing, print } = usePrint();
  const [printData, setPrintData] = useState<{ headers: string[]; rows: TableCell[][] } | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [action, setAction] = useState<{ id: string; number: string; kind: ReceiptAction } | null>(null);
  // "print" keeps the side panel (and the sheet inside it) mounted while printing.
  const side = useMediaQuery("print, (min-width: 1280px)");
  const previewKind = tab === "invoices" ? "invoice" : "receipt";
  const previewing = Boolean(url.id) && side;
  const open = (id: string) => setUrl({ id });
  const filter = (patch: Partial<typeof url>) => {
    setUrl({ ...patch, page: "1" });
    setSelected([]);
  };

  const doExport = (format: "excel" | "csv" | "pdf", onlyIds?: string[]) =>
    exporter.mutate(query, {
      onSuccess: (data) => {
        const only = onlyIds?.length ? { ...data, receipts: data.receipts.filter((r) => onlyIds.includes(r.receipt.id)) } : data;
        const table = tableOf(tab, only);
        if (format === "pdf") {
          setPrintData(table);
          auditService.logExport({ module: "fees", kind: "print", what: `Payment list printed (${tab})`, rows: table.rows.length });
          print();
          return;
        }
        downloadTable({ filename: `${tab}-${from}-to-${to}`, sheet: tab, ...table }, format)
          .then(() => (auditService.logExport({ module: "fees", what: `Payment list exported (${tab})`, rows: table.rows.length }), toast.success(`${table.rows.length} rows downloaded.`)))
          .catch(() => toast.error("Couldn't create the file."));
      },
    });

  const sendMany = async () => {
    for (const id of selected) await send.mutateAsync(id);
    toast.success(`${selected.length} receipts sent to parents.`);
    setSelected([]);
  };

  const receiptColumns: DataTableColumn<ReceiptRow>[] = [
    { key: "number", header: "Receipt No.", card: "title", render: ({ receipt }) => <span className="whitespace-nowrap font-medium tabular text-fg">{receipt.number}</span> },
    { key: "date", header: "Date & Time", render: ({ receipt }) => <span className="whitespace-nowrap text-xs">{formatDayMonth(receipt.paidAt.slice(0, 10))}<span className="block text-fg-muted">{formatClock(receipt.paidAt)}</span></span> },
    { key: "student", header: "Student", card: "full", render: ({ receipt }) => <StudentCell name={receipt.studentName} detail={receipt.classLabel} /> },
    { key: "items", header: "Items", render: ({ receipt }) => <span className="line-clamp-2 max-w-[11rem] text-xs">{itemSummary(receipt.items)}</span> },
    { key: "method", header: "Method", render: ({ receipt }) => <MethodChip method={receipt.method} bare /> },
    { key: "reference", header: "Reference", render: ({ receipt }) => <span className="block max-w-[6.5rem] truncate text-xs tabular" title={receipt.reference ?? undefined}>{receipt.reference ?? "—"}</span> },
    { key: "amount", header: "Amount", align: "right", render: ({ receipt, status }) => <Money amount={receipt.amount} className={struck(status === "void")} /> },
    { key: "status", header: "Status", render: ({ status }) => <StatusChip tone={RECEIPT_STATUS[status].tone}>{RECEIPT_STATUS[status].label}</StatusChip> },
    {
      key: "cashier",
      header: "Cashier",
      render: ({ receipt }) =>
        receipt.source === "auto" ? (
          <AutoChip />
        ) : (
          <span title={receipt.cashierName} className="inline-flex">
            <PersonAvatar name={receipt.cashierName} size="sm" />
            <span className="sr-only">{receipt.cashierName}</span>
          </span>
        ),
    },
  ];
  const invoiceColumns: DataTableColumn<InvoiceRow>[] = [
    { key: "number", header: "Invoice No.", card: "title", render: (r) => <span className="whitespace-nowrap font-medium tabular text-fg">{r.invoice.number}</span> },
    { key: "student", header: "Student", card: "full", render: (r) => <StudentCell name={r.studentName} detail={r.classLabel} /> },
    { key: "month", header: "Month", render: (r) => monthLabel(r.invoice.month) },
    { key: "due", header: "Due Date", render: (r) => <span className="whitespace-nowrap">{formatDate(r.invoice.dueDate)}</span> },
    { key: "total", header: "Total", align: "right", render: (r) => <Money amount={r.total} className="text-fg" /> },
    { key: "open", header: "Balance", align: "right", render: (r) => <Money amount={r.open} className={r.open ? "font-semibold text-fg" : "text-fg-muted"} /> },
    { key: "status", header: "Status", render: (r) => <StatusChip tone={INVOICE_STATUS[r.status].tone}>{INVOICE_STATUS[r.status].label}</StatusChip> },
  ];
  const refundColumns: DataTableColumn<RefundRow>[] = [
    { key: "number", header: "Receipt No.", card: "title", render: (r) => <span className="whitespace-nowrap font-medium tabular text-fg">{r.receipt.number}</span> },
    { key: "student", header: "Student", card: "full", render: (r) => <StudentCell name={r.receipt.studentName} detail={r.receipt.classLabel} /> },
    { key: "reason", header: "Reason", render: (r) => <span className="text-xs">{r.refund.reason}</span> },
    { key: "by", header: "Asked by", render: (r) => <span className="text-xs">{r.refund.requestedBy}<span className="block text-fg-muted">{formatDate(r.refund.requestedAt.slice(0, 10))}</span></span> },
    { key: "amount", header: "Amount", align: "right", render: (r) => <Money amount={r.refund.amount} className="font-semibold text-fg" /> },
    { key: "status", header: "Status", render: (r) => <StatusChip tone={REQUEST_STATUS[r.approval.status].tone}>{REQUEST_STATUS[r.approval.status].label}</StatusChip> },
  ];
  const voidColumns: DataTableColumn<VoidRow>[] = [
    { key: "number", header: "Receipt No.", card: "title", render: (r) => <span className="whitespace-nowrap font-medium tabular text-fg">{r.receipt.number}</span> },
    { key: "student", header: "Student", card: "full", render: (r) => <StudentCell name={r.receipt.studentName} detail={r.receipt.classLabel} /> },
    { key: "reason", header: "Reason", render: (r) => <span className="text-xs">{r.voidRecord?.reason ?? r.approval?.reason}</span> },
    { key: "by", header: "Approved by", render: (r) => <span className="text-xs">{r.voidRecord ? r.voidRecord.approvedBy : "—"}</span> },
    { key: "amount", header: "Amount", align: "right", render: (r) => <Money amount={r.receipt.amount} className={struck(Boolean(r.voidRecord))} /> },
    { key: "status", header: "Status", render: (r) => <StatusChip tone={r.voidRecord ? "fin-void" : "fin-pending"}>{r.voidRecord ? "Void" : "Pending approval"}</StatusChip> },
  ];

  const selectFilter = (key: "class" | "method" | "cashier" | "status", label: string, options: { value: string; label: string }[]) => (
    <PremiumSelect key={key} size="pill" aria-label={label} value={url[key]} onChange={(v) => filter({ [key]: v })} options={[{ value: "all", label }, ...options]} className="w-auto min-w-[7.5rem]" />
  );
  const statusOptions =
    tab === "invoices"
      ? Object.entries(INVOICE_STATUS).map(([value, s]) => ({ value, label: s.label }))
      : Object.entries(RECEIPT_STATUS).map(([value, s]) => ({ value, label: s.label }));

  return (
    <FinancePage
      crumbs={[{ label: "Payments" }]}
      title="Payments & Invoices"
      description="Every receipt and invoice — searchable, printable, never deleted."
      actions={
        <>
          <DateRange from={from} to={to} today={today} onChange={(f, t) => filter({ from: f, to: t })} />
          <Dropdown
            label="Export this list"
            onSelect={(f) => doExport(f)}
            items={[
              { value: "excel", label: "Excel (.xlsx)" },
              { value: "csv", label: "CSV" },
              { value: "pdf", label: "PDF (print)" },
            ]}
            trigger={
              <Button permission="fees.export" variant="outline-primary" shape="pill" size="lg" loading={exporter.isPending}>
                <Download aria-hidden />
                Export
              </Button>
            }
          />
          <Button asChild shape="pill" size="lg">
            <Link to={financePaths.collect()}>
              <HandCoins aria-hidden />
              Collect Fee
            </Link>
          </Button>
        </>
      }
    >
      <Stagger className="space-y-grid">
        <StaggerItem>
          <AsyncContent
            query={stats}
            frame={(n) => <Card className="p-card">{n}</Card>}
            skeleton={<div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} tile />)}</div>}
          >
            {(s) => (
              <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
                <KpiCard highlighted iconStyle="tile" icon={ReceiptText} label="Receipts" value={s.receipts} sparkline={s.receiptTrend} arrow={{ label: "Show all receipts", onClick: () => filter({ tab: "receipts", status: "all", from: "", to: "" }) }} trend={{ value: `${s.receiptsChangePct >= 0 ? "+" : ""}${s.receiptsChangePct}%`, direction: s.receiptsChangePct >= 0 ? "up" : "down", suffix: "vs last month" }} />
                <KpiCard iconStyle="tile" icon={Coins} label="Collected" value={s.collected} valueSize="lg" format={(n) => formatMoney(Math.round(n / 100) * 100)} arrow={{ label: "Open reports", to: financePaths.reports }} trend={{ value: `${s.collectedChangePct >= 0 ? "+" : ""}${s.collectedChangePct}%`, direction: s.collectedChangePct >= 0 ? "up" : "down", suffix: "vs last month" }} />
                <KpiCard iconStyle="tile" icon={Smartphone} iconTone="warning" label="Online" value={`${s.onlinePct}%`} aside={<RingChart value={s.onlinePct} label={`${s.onlinePct}% of money came in online`} size="md" />} footer={<p className="text-xs text-fg-muted">of the money collected</p>} />
                <KpiCard iconStyle="tile" icon={Ban} iconTone="danger" label="Voided" value={s.voided} arrow={{ label: "Show voided receipts", onClick: () => filter({ tab: "voided", from: "", to: "" }) }} footer={<StatusChip tone="neutral" size="md">Audit logged</StatusChip>} />
              </div>
            )}
          </AsyncContent>
        </StaggerItem>

        <div className={cn("grid items-start gap-grid", url.id && side && "xl:grid-cols-table-aside")}>
          <StaggerItem className="min-w-0 space-y-grid">
            {tab === "refunds" && <ApprovalList kinds={["refund"]} title="Refund requests" />}
            {tab === "voided" && <ApprovalList kinds={["void"]} title="Void requests" />}
            <Card className="p-card">
              <div className="space-y-3">
                <SegmentedControl
                  variant="pills"
                  ariaLabel="Documents"
                  value={tab}
                  onChange={(v) => filter({ tab: v, id: "", status: "all" })}
                  options={TABS.map((t) => ({ ...t, count: payments.data?.counts[t.value] }))}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Filter className="h-4 w-4 text-fg-muted" aria-hidden />
                  {selectFilter("class", "All classes", reference.data?.classes.map((c) => ({ value: c.id, label: c.name })) ?? [])}
                  {tab !== "invoices" && selectFilter("method", "All methods", METHOD_IDS.map((m) => ({ value: m, label: PAYMENT_METHOD[m].label })))}
                  {tab !== "invoices" && selectFilter("cashier", "All cashiers", reference.data?.cashiers.map((c) => ({ value: c, label: c })) ?? [])}
                  {(tab === "receipts" || tab === "invoices") && selectFilter("status", "Any status", statusOptions)}
                  <SearchField value={url.q} onChange={(q) => q !== url.q && filter({ q })} label="Search by receipt number, student or reference" placeholder={tab === "invoices" ? "Invoice no., student…" : "Receipt no., student, reference…"} className="min-w-[13rem] flex-1" />
                </div>
                <AsyncContent query={payments} skeleton={<TableSkeleton rows={PAGE_SIZE} />} isEmpty={(d) => d.total === 0} empty={{ title: "Nothing matches", description: "Change the filters or the dates.", icon: ReceiptText }}>
                  {(data) => {
                    const pagination = { page, pageSize: PAGE_SIZE, total: data.total, onPageChange: (p: number) => setUrl({ page: String(p) }), itemLabel: tab === "invoices" ? "invoices" : tab === "refunds" ? "refunds" : "receipts" };
                    return (
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.div key={tab} variants={panelSwap} initial="hidden" animate="show" exit="exit">
                          {tab === "receipts" && (
                            <DataTable
                              empty={{ title: "No receipts match", description: "Collect a fee, or widen the date range and filters." }} caption="Receipts"
                              density={previewing ? "tight" : "compact"}
                              // The preview beside the table already shows these.
                              hiddenColumns={previewing ? ["reference", "cashier"] : []}
                              cardsOnPhone
                              columns={receiptColumns}
                              rows={data.receipts}
                              rowKey={(r) => r.receipt.id}
                              pagination={pagination}
                              selection={{ selected, onChange: setSelected }}
                              onRowClick={(r) => open(r.receipt.id)}
                              rowLabel={(r) => r.receipt.number}
                              rowActions={(r) => (
                                <Dropdown
                                  onSelect={(v) => {
                                    if (v === "view") open(r.receipt.id);
                                    else if (v === "send") send.mutate(r.receipt.id, { onSuccess: (x) => toast.success(`${r.receipt.number} sent to ${x.to}.`) });
                                    else setAction({ id: r.receipt.id, number: r.receipt.number, kind: v });
                                  }}
                                  items={[
                                    { value: "view" as const, label: "Preview & print", icon: Eye },
                                    ...(r.status === "paid" || r.status === "partial" || r.status === "refunded"
                                      ? [
                                          { value: "send" as const, label: "Send to parent", icon: Send },
                                          { value: "refund" as const, label: "Refund…", icon: Undo2, separated: true },
                                          { value: "void" as const, label: "Void…", icon: Ban, tone: "danger" as const },
                                        ]
                                      : []),
                                  ]}
                                  trigger={<IconButton icon={MoreVertical} size="xs" label={`Actions for ${r.receipt.number}`} />}
                                />
                              )}
                            />
                          )}
                          {tab === "invoices" && <DataTable empty={{ title: "No invoices match", description: "Choose another month or clear the filters." }} caption="Invoices" density="compact" cardsOnPhone columns={invoiceColumns} rows={data.invoices} rowKey={(r) => r.invoice.id} pagination={pagination} onRowClick={(r) => open(r.invoice.id)} rowLabel={(r) => `Preview ${r.invoice.number}`} />}
                          {tab === "refunds" && <DataTable empty={{ title: "No refunds", description: "Refund requests appear here." }} caption="Refunds" density="compact" cardsOnPhone columns={refundColumns} rows={data.refunds} rowKey={(r) => r.refund.id} pagination={pagination} onRowClick={(r) => open(r.receipt.id)} rowLabel={(r) => `Preview ${r.receipt.number}`} />}
                          {tab === "voided" && <DataTable empty={{ title: "No voided receipts", description: "Voided receipts are listed here and never deleted." }} caption="Voided receipts" density="compact" cardsOnPhone columns={voidColumns} rows={data.voided} rowKey={(r) => r.receipt.id} pagination={pagination} onRowClick={(r) => open(r.receipt.id)} rowLabel={(r) => `Preview ${r.receipt.number}`} />}
                        </motion.div>
                      </AnimatePresence>
                    );
                  }}
                </AsyncContent>
                <BulkActionBar
                  className="justify-center"
                  count={selected.length}
                  onClear={() => setSelected([])}
                  actions={[
                    { label: "Send to parents", permission: "fees.create", icon: Send, onClick: () => void sendMany() },
                    { label: "Export", permission: "fees.export", icon: Download, onClick: () => doExport("excel", selected) },
                    { label: "Print list", permission: "fees.export", icon: Printer, onClick: () => doExport("pdf", selected) },
                  ]}
                />
              </div>
            </Card>
          </StaggerItem>
          {url.id && side && (
            <motion.div key="preview" variants={panelSwap} initial="hidden" animate="show" className="min-w-0">
              <PreviewPanel kind={previewKind} id={url.id} onClose={() => setUrl({ id: "" })} />
            </motion.div>
          )}
        </div>
      </Stagger>

      {!side && (
        <Drawer open={Boolean(url.id)} onOpenChange={(o) => !o && setUrl({ id: "" })} title={previewKind === "receipt" ? "Receipt Preview" : "Invoice Preview"}>
          <div className="p-5">{url.id && <PreviewContent kind={previewKind} id={url.id} />}</div>
        </Drawer>
      )}
      {action && <ReceiptActionDialogs receiptId={action.id} number={action.number} action={action.kind} onClose={() => setAction(null)} />}
      {printing && printData && <PrintTable title={`${TABS.find((t) => t.value === tab)?.label} · ${rangeLabel(from, to)}`} {...printData} />}
    </FinancePage>
  );
}
