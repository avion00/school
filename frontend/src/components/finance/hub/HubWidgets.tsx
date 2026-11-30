import { useState } from "react";
import {
  ArrowRight,
  BarChart3,
  BellRing,
  CalendarCheck,
  CheckCircle2,
  CircleAlert,
  Clock,
  CreditCard,
  FilePlus2,
  HandCoins,
  Lock,
  Mail,
  Receipt,
  ReceiptText,
  RefreshCw,
  Settings2,
  Zap,
} from "lucide-react";
import { Link } from "react-router-dom";

import { AreaTrendChart } from "@/components/charts/AreaTrendChart";
import { DonutChart } from "@/components/charts/DonutChart";
import { CashClosingPanel } from "@/components/finance/CashClosing";
import { AutoChip, Money } from "@/components/finance/FinanceBits";
import { financePaths } from "@/components/finance/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ListSkeleton } from "@/components/ui/ListItem";
import { ModuleActionCard } from "@/components/ui/ModuleActionCard";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ChartSkeleton, Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import {
  useApprovalCounts,
  useAutomationSummary,
  useCollectionSeries,
  useFinanceReference,
  useMethodShares,
  useTodayCollection,
} from "@/hooks/finance/useFinance";
import { formatClock, formatDate, monthLabel } from "@/lib/finance/calendar";
import { formatMoney } from "@/lib/format";
import { PAYMENT_METHOD } from "@/lib/finance/paymentMethods";
import { cn } from "@/lib/utils";

const rowLink =
  "flex items-center gap-3 rounded-control px-1 py-2.5 text-sm text-fg transition-colors duration-fast hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";

type Range = "6M" | "3M" | "1M";

export function CollectionChartCard() {
  const [range, setRange] = useState<Range>("6M");
  const query = useCollectionSeries(range);
  return (
    <Card
      title="Collection vs Billing"
      icon={BarChart3}
      className="h-full"
      wrapHeader
      actions={<SegmentedControl ariaLabel="Range" size="xs" value={range} onChange={setRange} options={(["6M", "3M", "1M"] as const).map((r) => ({ value: r, label: r }))} />}
    >
      <AsyncContent query={query} skeleton={<ChartSkeleton height="h-64" />}>
        {(rows) => (
          <AreaTrendChart
            title={range === "1M" ? "Collected so far against billed, this month" : "Collected against billed by month"}
            data={rows}
            xKey="label"
            series={[
              { key: "collected", label: "Collected" },
              { key: "billed", label: "Billed" },
            ]}
            formatValue={(v) => formatMoney(v, { compact: true, symbol: false })}
            height={220}
            dots
          />
        )}
      </AsyncContent>
    </Card>
  );
}

export function TodayCard() {
  const query = useTodayCollection();
  const [closing, setClosing] = useState(false);
  return (
    <Card title="Today" icon={CalendarCheck} iconStyle="tile" className="h-full" arrow={{ label: "Open today's receipts", to: financePaths.payments() }}>
      <AsyncContent query={query} skeleton={<Skeleton className="h-56 w-full rounded-tile" />}>
        {(t) => (
          <div className="flex h-full flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <Money amount={t.total} className="text-3xl font-semibold tracking-tight text-fg" />
                <p className="text-sm text-fg-muted">Collected today</p>
              </div>
              {t.closed ? (
                <StatusChip tone="success" size="md">
                  <Lock className="h-3.5 w-3.5" aria-hidden />
                  Day closed
                </StatusChip>
              ) : (
                <Button variant="outline-primary" shape="pill" size="lg" onClick={() => setClosing(true)}>
                  <Lock aria-hidden />
                  Close Day
                </Button>
              )}
            </div>
            <dl className="divide-y divide-border border-y border-border">
              {(
                [
                  ["Cash", t.cash, "bg-pay-cash"],
                  ["Online", t.online, "bg-pay-esewa"],
                  ["Bank", t.bank, "bg-pay-bank"],
                ] as const
              ).map(([label, amount, dot]) => (
                <div key={label} className="flex items-center gap-2.5 py-2 text-sm">
                  <span aria-hidden className={cn("h-2.5 w-2.5 rounded-pill", dot)} />
                  <dt className="flex-1 text-fg">{label}</dt>
                  <dd>
                    <Money amount={amount} className="font-semibold text-fg" />
                  </dd>
                </div>
              ))}
            </dl>
            <p className="flex items-center gap-2 text-body text-fg">
              <ReceiptText className="h-4 w-4 text-primary" aria-hidden />
              {t.receipts} receipts issued
            </p>
            {t.lastClosing && (
              <p className="mt-auto flex flex-wrap items-center gap-x-1.5 text-xs text-fg-muted">
                <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />
                Last closed: {formatDate(t.lastClosing.date)} {formatClock(t.lastClosing.closedAt)}
                <span className={cn("font-medium", t.lastClosing.difference ? "text-danger" : "text-success")}>
                  · {t.lastClosing.difference ? `Difference ${formatMoney(t.lastClosing.difference)}` : "No difference"}
                </span>
              </p>
            )}
          </div>
        )}
      </AsyncContent>
      <Dialog open={closing} onOpenChange={setClosing}>
        <DialogContent className="max-w-lg rounded-card border-border bg-surface">
          <DialogHeader>
            <DialogTitle>Daily Cash Closing</DialogTitle>
            <DialogDescription>Count the drawer and compare it with today's cash receipts.</DialogDescription>
          </DialogHeader>
          <CashClosingPanel />
        </DialogContent>
      </Dialog>
    </Card>
  );
}

export function PaymentMethodsCard() {
  const query = useMethodShares();
  return (
    <Card title="Payment Methods" icon={CreditCard} className="h-full" arrow={{ label: "Open payments", to: financePaths.payments() }}>
      <AsyncContent query={query} skeleton={<ChartSkeleton height="h-48" />} empty={{ title: "No payments this month", icon: CreditCard }}>
        {(shares) => {
          const online = shares.filter((s) => ["esewa", "khalti", "fonepay", "connectips"].includes(s.method));
          const total = shares.reduce((a, s) => a + s.amount, 0);
          const onlinePct = total ? Math.round((online.reduce((a, s) => a + s.amount, 0) / total) * 100) : 0;
          return (
            <div className="flex flex-wrap items-center gap-4">
              <div className="min-w-[9rem] flex-1">
                <DonutChart
                  bare
                  height={176}
                  title="Payment methods this month"
                  data={shares.map((s) => ({ label: PAYMENT_METHOD[s.method].label, value: s.amount, color: PAYMENT_METHOD[s.method].color }))}
                  valueFormatter={(v) => formatMoney(v)}
                  center={{ value: `${onlinePct}%`, label: "Online" }}
                />
              </div>
              <ul className="min-w-[10rem] flex-1">
                {shares.map((s) => (
                  <li key={s.method}>
                    <Link to={`/finance/payments?method=${s.method}`} className={cn(rowLink, "py-1")}>
                      <span aria-hidden className={cn("h-2.5 w-2.5 rounded-pill", PAYMENT_METHOD[s.method].dot)} />
                      <span className="flex-1">{PAYMENT_METHOD[s.method].label}</span>
                      <span className="font-semibold tabular">{s.percent}%</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          );
        }}
      </AsyncContent>
    </Card>
  );
}

export function NeedsApprovalCard() {
  const query = useApprovalCounts();
  const reference = useFinanceReference();
  const limit = reference.data?.settings.approvals.find((a) => a.kind === "expense")?.threshold ?? 0;
  return (
    <Card title="Needs Approval" icon={CircleAlert} className="h-full">
      <AsyncContent query={query} compact skeleton={<ListSkeleton rows={4} />}>
        {(c) => (
          <ul className="divide-y divide-border">
            {(
              [
                ["Refund requests", c.refund, financePaths.payments("refunds")],
                ["Discounts above limit", c.discount, financePaths.assign("concessions")],
                ["Void receipts", c.void, financePaths.payments("voided")],
                [`Expenses above ${formatMoney(limit)}`, c.expense, financePaths.expenses("pending")],
              ] as const
            ).map(([label, count, to]) => (
              <li key={label}>
                <Link to={to} className={rowLink}>
                  <span className="flex-1">{label}</span>
                  <StatusChip tone={count ? "fin-pending" : "neutral"} size="md" className="min-w-10 justify-center tabular">
                    {count}
                    <span className="sr-only"> pending</span>
                  </StatusChip>
                  <ArrowRight className="h-4 w-4 text-fg-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </AsyncContent>
    </Card>
  );
}

export function AutomationCard() {
  const query = useAutomationSummary();
  return (
    <Card
      title="Automation Today"
      icon={Settings2}
      className="h-full"
      actions={
        <StatusChip tone="success" size="md">
          <Settings2 className="h-3.5 w-3.5" aria-hidden />
          Auto
        </StatusChip>
      }
    >
      <AsyncContent query={query} compact skeleton={<ListSkeleton rows={3} />}>
        {(a) => (
          <ul className="space-y-1">
            {a.invoiceRun && (
              <li className="flex flex-wrap items-center gap-3 px-1 py-2.5 text-sm text-fg">
                <FilePlus2 className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                <span className="min-w-[10rem] flex-1">Invoices for {monthLabel(a.invoiceRun, "bs")} are ready to preview</span>
                <Button asChild shape="pill" size="sm">
                  <Link to="/finance/assign?generate=1">Preview</Link>
                </Button>
              </li>
            )}
            <li>
              <Link to={financePaths.dues()} className={rowLink}>
                <Mail className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                <span>
                  <strong className="font-semibold tabular text-primary">{a.remindersSent}</strong> reminders sent this month
                  <span className="block text-xs text-fg-muted">Rule: {a.reminderRule}</span>
                </span>
              </Link>
            </li>
            <li>
              <Link to={financePaths.reconciliation("matched")} className={rowLink}>
                <Zap className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                <span>
                  <strong className="font-semibold tabular text-primary">{a.autoMatched}</strong> online payments auto-matched
                  <span className="block text-xs text-fg-muted">Rule: reference = invoice or gateway reference</span>
                </span>
              </Link>
            </li>
            <li className="flex flex-wrap items-center gap-3 px-1 py-2.5 text-sm text-fg">
              <Clock className="h-5 w-5 shrink-0 text-primary" aria-hidden />
              <span className="min-w-[10rem] flex-1">
                {a.lateFeeStudents ? `Late fee preview ready for ${a.lateFeeStudents} students` : "No late fees to review"}
                <AutoChip rule={a.lateFeeRule} className="mt-1" />
              </span>
              <Button asChild shape="pill" size="sm">
                <Link to={`${financePaths.dues()}#late-fees`}>Review</Link>
              </Button>
            </li>
          </ul>
        )}
      </AsyncContent>
    </Card>
  );
}

const QUICK = [
  { title: "Collect Fee", icon: HandCoins, to: financePaths.collect() },
  { title: "Generate Invoices", icon: FilePlus2, to: "/finance/assign?generate=1" },
  { title: "Send Reminders", icon: BellRing, to: "/finance/dues?send=1" },
  { title: "Record Expense", icon: Receipt, to: "/finance/expenses?record=1" },
  { title: "Reconcile Bank", icon: RefreshCw, to: "/finance/reconciliation?upload=1" },
  { title: "Reports", icon: BarChart3, to: financePaths.reports },
];

export function QuickActions() {
  return (
    <Card title="Quick Actions" icon={Zap}>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {QUICK.map((q) => (
          <li key={q.title}>
            <ModuleActionCard layout="tile" icon={q.icon} title={q.title} to={q.to} />
          </li>
        ))}
      </ul>
    </Card>
  );
}
