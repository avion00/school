import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, Check, CheckCircle2, FileSpreadsheet, IndianRupee, ListChecks, Network, Settings2, Upload, Wallet, XCircle } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { CashClosingPanel } from "@/components/finance/CashClosing";
import { FinancePage } from "@/components/finance/FinancePage";
import { AmountRow, Money, StudentCell } from "@/components/finance/FinanceBits";
import { financePaths, MATCH_REASON } from "@/components/finance/meta";
import { AssignPanel, UploadStatementDialog } from "@/components/finance/reconciliation/ReconciliationWidgets";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, TableSkeleton, type DataTableColumn } from "@/components/ui/DataTable";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { MethodChip } from "@/components/ui/MethodChip";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { useConfirmMatch, useConfirmMatches, useFinanceReference, useReconciliation, useTransactions } from "@/hooks/finance/useFinance";
import { useUrlState } from "@/hooks/useUrlState";
import { formatClock, formatDateTime, formatShortDateTime } from "@/lib/finance/calendar";
import { sumMoney } from "@/lib/finance/money";
import { formatMoney } from "@/lib/format";
import { PAYMENT_METHOD } from "@/lib/finance/paymentMethods";
import { popIn } from "@/lib/motion";
import type { MatchTab } from "@/services/financeService";
import type { TransactionRow } from "@/types/finance";

const PAGE_SIZE = 8;
const money = (n: number) => formatMoney(Math.round(n / 100) * 100);

/** Finance › Reconciliation: matching does the work; people look only at what didn't fit. */
export function ReconciliationPage() {
  const [url, setUrl] = useUrlState({ tab: "review", page: "1", upload: "" });
  const tab: MatchTab = url.tab === "matched" || url.tab === "unmatched" ? url.tab : "review";
  const page = Math.max(1, Number(url.page) || 1);
  const reference = useFinanceReference();
  const navigate = useNavigate();
  const summary = useReconciliation();
  const rows = useTransactions(tab);
  const review = useTransactions("review");
  const confirmOne = useConfirmMatch();
  const confirmMany = useConfirmMatches();
  const [open, setOpen] = useState("");
  const [done, setDone] = useState<Set<string>>(new Set());
  const [uploading, setUploading] = useState(url.upload === "1");
  const [bulk, setBulk] = useState(false);
  // Review rows with one clear suggestion can be confirmed together.
  const suggested = (review.data ?? []).filter((r) => r.candidates.length === 1);

  const settle = (txnId: string, studentId?: string) =>
    confirmOne.mutate(
      { txnId, studentId },
      {
        onSuccess: (receipt) => {
          // The row keeps a tick until the list reloads without it.
          setDone((d) => new Set(d).add(txnId));
          setOpen("");
          toast.success(`Matched · receipt ${receipt.number} for ${receipt.studentName}.`);
        },
      },
    );

  const columns: DataTableColumn<TransactionRow>[] = [
    { key: "date", header: "Date / Time", render: (r) => <span className="whitespace-nowrap text-xs">{formatShortDateTime(r.txn.at)}</span> },
    { key: "source", header: "Source", render: (r) => <MethodChip method={r.txn.method} /> },
    {
      key: "payer",
      header: "Payer / Reference",
      card: "title",
      render: (r) => (
        <span className="text-xs">
          <span className="block text-body font-medium text-fg">{r.txn.payerName}</span>
          <span className="block max-w-[10rem] truncate text-fg-muted tabular" title={r.txn.reference}>
            {r.txn.reference || "No reference"}
          </span>
        </span>
      ),
    },
    { key: "amount", header: "Amount", align: "right", render: (r) => <Money amount={r.txn.amount} className="font-semibold text-fg" /> },
    {
      key: "matched",
      header: "Matched To",
      card: "full",
      render: (r) => {
        const student = r.student ?? (r.candidates.length === 1 ? r.candidates[0].student : null);
        if (student) return <StudentCell name={student.name} detail={`(${student.label})`} />;
        return <StatusChip tone={r.candidates.length ? "info" : "danger"}>{r.candidates.length ? `${r.candidates.length} possible` : "No match"}</StatusChip>;
      },
    },
    { key: "reason", header: "Match Reason", render: (r) => <StatusChip tone={MATCH_REASON[r.match.reason].tone}>{MATCH_REASON[r.match.reason].label}</StatusChip> },
    {
      key: "actions",
      header: "Actions",
      card: "full",
      render: (r) => {
        if (done.has(r.txn.id) && tab !== "matched") {
          return (
            <motion.span variants={popIn} initial="hidden" animate="show" className="inline-flex items-center gap-1 text-body font-medium text-success" role="status">
              <CheckCircle2 className="h-5 w-5" aria-hidden />
              Matched
            </motion.span>
          );
        }
        if (tab === "matched") {
          return r.match.receiptId ? (
            <Button asChild variant="link" size="sm" className="px-0">
              <Link to={financePaths.payments("receipts", r.match.receiptId)}>Receipt</Link>
            </Button>
          ) : (
            <span className="text-xs text-fg-muted">Already recorded</span>
          );
        }
        const one = r.candidates.length === 1;
        const busy = confirmOne.isPending && confirmOne.variables?.txnId === r.txn.id;
        return (
          <span className="flex flex-wrap gap-1.5">
            {one && (
              <Button size="xs" shape="pill" loading={busy} onClick={() => settle(r.txn.id)} aria-label={`Confirm ${r.txn.reference} for ${r.candidates[0].student.name}`}>
                Confirm
              </Button>
            )}
            <Button variant="outline-primary" size="xs" shape="pill" aria-expanded={open === r.txn.id} onClick={() => setOpen(open === r.txn.id ? "" : r.txn.id)}>
              {one ? "Change" : r.candidates.length ? "Review" : "Assign"}
            </Button>
          </span>
        );
      },
    },
  ];

  return (
    <FinancePage
      crumbs={[{ label: "Reconciliation" }]}
      title="Reconciliation"
      description="Online and bank payments matched to students automatically — you review only what doesn't match."
      actions={
        <>
          <Button variant="outline-primary" size="lg" shape="pill" onClick={() => setUploading(true)}>
            <Upload aria-hidden />
            Upload Bank Statement
          </Button>
          <Button size="lg" shape="pill" onClick={() => setBulk(true)} disabled={!suggested.length}>
            <Check aria-hidden />
            Confirm Matches
          </Button>
        </>
      }
    >
      <Stagger className="space-y-grid">
        <StaggerItem>
          <AsyncContent query={summary} frame={(n) => <Card className="p-card">{n}</Card>} skeleton={<div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} tile />)}</div>}>
            {(s) => (
              <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
                <KpiCard highlighted iconStyle="tile" icon={CheckCircle2} label="Auto-matched" value={s.auto} arrow={{ label: "Show matched", onClick: () => setUrl({ tab: "matched", page: "1" }) }} footer={<span className="inline-flex items-center gap-1.5 rounded-pill bg-surface/15 px-3 py-1 text-body font-medium text-primary-foreground"><Settings2 className="h-3.5 w-3.5" aria-hidden />Auto · by reference</span>} />
                <KpiCard iconStyle="tile" icon={AlertCircle} tone="warning" label="Needs Review" value={s.review} arrow={{ label: "Show review list", onClick: () => setUrl({ tab: "review", page: "1" }) }} footer={<p className="text-xs text-fg-muted">a person decides</p>} />
                <KpiCard iconStyle="tile" icon={XCircle} tone="danger" label="Unmatched" value={s.unmatched} arrow={{ label: "Show unmatched", onClick: () => setUrl({ tab: "unmatched", page: "1" }) }} footer={<p className="text-xs text-fg-muted">no student fits yet</p>} />
                <KpiCard iconStyle="tile" icon={IndianRupee} label="Settled Today" value={s.settledToday} valueSize="lg" format={money} arrow={{ label: "Open today's receipts", onClick: () => navigate(`/finance/payments?from=${reference.data?.today}&to=${reference.data?.today}`) }} footer={<p className="text-xs text-fg-muted">through the payment gateways</p>} />
              </div>
            )}
          </AsyncContent>
        </StaggerItem>

        <StaggerItem>
          <Card title="Gateways" icon={Network}>
            <AsyncContent query={summary} skeleton={<Skeleton className="h-20 w-full rounded-tile" />}>
              {(s) => (
                <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {s.gateways.map((g) => (
                    <li key={g.id} className="flex items-center justify-between gap-3 rounded-tile border border-border p-3">
                      <div className="space-y-1.5">
                        <MethodChip method={g.id} bare className="text-sm" />
                        <StatusChip tone={g.connected ? "success" : "neutral"} className="flex w-fit">
                          {g.connected ? "Connected ✓" : "Switched off"}
                        </StatusChip>
                      </div>
                      <div className="border-l border-border pl-3 text-right">
                        <Money amount={g.today} className="text-base font-semibold text-fg" />
                        <p className="text-xs text-fg-muted">Today</p>
                        <p className="text-xs text-fg-muted">Last: {g.lastAt ? formatClock(g.lastAt) : "—"}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </AsyncContent>
          </Card>
        </StaggerItem>

        <div className="grid items-start gap-grid xl:grid-cols-dues">
          <StaggerItem>
            <Card
              title="Transactions"
              icon={ListChecks}
              wrapHeader
              actions={
                <SegmentedControl
                  variant="pills"
                  size="xs"
                  ariaLabel="Match status"
                  value={tab}
                  onChange={(v) => {
                    setUrl({ tab: v, page: "1" });
                    setOpen("");
                  }}
                  options={[
                    { value: "matched", label: "Matched", count: summary.data?.matched },
                    { value: "review", label: "Needs Review", count: summary.data?.review },
                    { value: "unmatched", label: "Unmatched", count: summary.data?.unmatched },
                  ]}
                />
              }
            >
              <AsyncContent query={rows} skeleton={<TableSkeleton rows={4} />} empty={{ title: tab === "review" ? "Nothing needs review" : tab === "unmatched" ? "Everything found its student" : "No matches yet", icon: CheckCircle2 }}>
                {(list) => (
                  <DataTable
                    empty={{ title: "Nothing in this list", description: "Upload a bank statement to match payments." }} caption={`${tab} transactions`}
                    density="tight"
                    cardsOnPhone
                    columns={columns}
                    rows={list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
                    rowKey={(r) => r.txn.id}
                    pagination={list.length > PAGE_SIZE ? { page, pageSize: PAGE_SIZE, total: list.length, onPageChange: (p) => setUrl({ page: String(p) }), itemLabel: "transactions" } : undefined}
                    expandedRow={(r) => (
                      <AnimatePresence initial={false}>
                        {open === r.txn.id && !done.has(r.txn.id) && (
                          <motion.div key="assign" variants={popIn} initial="hidden" animate="show" exit="exit">
                            <AssignPanel row={r} loading={confirmOne.isPending} onCancel={() => setOpen("")} onAssign={(studentId) => settle(r.txn.id, studentId)} />
                          </motion.div>
                        )}
                      </AnimatePresence>
                    )}
                  />
                )}
              </AsyncContent>
            </Card>
          </StaggerItem>
          <StaggerItem className="space-y-grid">
            <Card title="Bank Statement" icon={FileSpreadsheet}>
              <AsyncContent query={summary} skeleton={<Skeleton className="h-28 w-full rounded-tile" />}>
                {({ statement }) => {
                  const handled = statement.rows ? Math.round(((statement.matched + statement.review + statement.unmatched) / statement.rows) * 100) : 0;
                  return (
                    <div className="space-y-3">
                      <div className="rounded-tile border border-border p-3">
                        <p className="break-all text-sm font-medium text-fg">
                          {statement.fileName} · {statement.rows} rows
                        </p>
                        <p className="mb-2 text-xs text-fg-muted">{formatDateTime(statement.uploadedAt)}</p>
                        <ProgressBar value={handled} label={`${handled}% of rows checked`} showValue />
                      </div>
                      <p className="flex items-center justify-center gap-2 rounded-tile bg-success-soft px-3 py-2 text-sm font-medium text-success">
                        <CheckCircle2 className="h-4 w-4" aria-hidden />
                        {statement.matched} matched · {statement.review} to review{statement.unmatched ? ` · ${statement.unmatched} unmatched` : ""}
                      </p>
                    </div>
                  );
                }}
              </AsyncContent>
            </Card>
            <Card title="Daily Cash Closing" icon={Wallet}>
              <CashClosingPanel />
            </Card>
          </StaggerItem>
        </div>
      </Stagger>

      <UploadStatementDialog
        open={uploading}
        today={reference.data?.today ?? ""}
        onOpenChange={(o) => {
          setUploading(o);
          if (!o && url.upload) setUrl({ upload: "" });
        }}
      />
      <ConfirmDialog
        open={bulk}
        onOpenChange={setBulk}
        icon={ListChecks}
        title={`Confirm ${suggested.length} suggested ${suggested.length === 1 ? "match" : "matches"}?`}
        description="A receipt is issued for each. Rows with several possible students stay for you to choose."
        confirmLabel="Confirm and receipt"
        loading={confirmMany.isPending}
        onConfirm={() =>
          confirmMany.mutate(
            suggested.map((r) => r.txn.id),
            {
              onSuccess: (r) => toast.success(`${r.count} receipts issued · ${formatMoney(r.total)}`),
              onSettled: () => setBulk(false),
            },
          )
        }
      >
        <ul className="max-h-52 space-y-1 overflow-y-auto">
          {suggested.map((r) => (
            <li key={r.txn.id}>
              <AmountRow label={`${r.candidates[0].student.name} (${r.candidates[0].student.label}) · ${PAYMENT_METHOD[r.txn.method].label} · ${MATCH_REASON[r.match.reason].label}`} amount={formatMoney(r.txn.amount)} />
            </li>
          ))}
        </ul>
        <AmountRow className="mt-2 border-t border-border pt-2" strong label="Total" amount={formatMoney(sumMoney(suggested.map((r) => r.txn.amount)))} />
      </ConfirmDialog>
    </FinancePage>
  );
}
