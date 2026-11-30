import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, CalendarDays, ChevronDown, CircleAlert, Clock, Download, LineChart, MoreVertical, Paperclip, Pause, Play, Plus, ReceiptText, RefreshCw, Wallet } from "lucide-react";
import { toast } from "sonner";

import { PillBarChart } from "@/components/charts/ColumnChart";
import { ApprovalButtons } from "@/components/finance/ApprovalList";
import { ExpenseDialog } from "@/components/finance/expenses/ExpenseDialog";
import { FinancePage } from "@/components/finance/FinancePage";
import { AutoChip, Money } from "@/components/finance/FinanceBits";
import { EXPENSE_CATEGORY, EXPENSE_STATUS } from "@/components/finance/meta";
import { PersonAvatar } from "@/components/ui/avatar";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, TableSkeleton, type DataTableColumn } from "@/components/ui/DataTable";
import { Dropdown } from "@/components/ui/Dropdown";
import { SearchField } from "@/components/ui/FilterBar";
import { IconButton } from "@/components/ui/icon-button";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ListSkeleton } from "@/components/ui/ListItem";
import { MethodChip } from "@/components/ui/MethodChip";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ChartSkeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { useApprovals, useExpenses, useFinanceReference, useToggleRecurring } from "@/hooks/finance/useFinance";
import { useUrlState } from "@/hooks/useUrlState";
import { downloadTable } from "@/lib/exportTable";
import { formatDate, formatDayMonth, monthLabel } from "@/lib/finance/calendar";
import { shareOf } from "@/lib/finance/money";
import { formatMoney, currencySymbol } from "@/lib/format";
import { PAYMENT_METHOD } from "@/lib/finance/paymentMethods";
import { collapseOut } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { Expense, ExpensesView } from "@/types/finance";

const PAGE_SIZE = 8;
const MAIN = ["salaries", "utilities", "maintenance"];
const money = (n: number) => formatMoney(Math.round(n / 100) * 100);

function BudgetCard({ query }: { query: ReturnType<typeof useExpenses> }) {
  return (
    <Card title="Budget vs Actual" icon={BarChart3} className="h-full">
      <AsyncContent query={query} skeleton={<ListSkeleton rows={6} />} isEmpty={(v) => !v || v.budgets.length === 0} empty={{ title: "No category detail for this month", description: "Individual records start in November 2025.", icon: BarChart3 }}>
        {(view) => (
          <ul className="space-y-3">
            {view?.budgets.map((b) => {
              const over = b.percent > 100;
              const label = EXPENSE_CATEGORY[b.categoryId].label;
              return (
                <li key={b.categoryId} className="grid grid-cols-[6.5rem_1fr_3rem] items-center gap-x-3">
                  <span className="truncate text-sm text-fg">{label}</span>
                  <ProgressBar value={b.spent} max={b.budget} tone={over ? "danger" : "brand"} size="md" label={`${label}: ${b.percent}% of budget${over ? ", over budget" : ""}`} />
                  <span className={cn("text-right text-sm font-semibold tabular", over ? "text-danger" : "text-fg")}>{b.percent}%</span>
                  <span className="col-start-2 col-end-4 text-xs text-fg-muted tabular">
                    {formatMoney(b.spent)} of {formatMoney(b.budget)}
                    {over && <span className="ml-1 inline-flex items-center gap-1 font-medium text-danger"><CircleAlert className="h-3 w-3" aria-hidden />Over by {formatMoney(b.spent - b.budget)}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </AsyncContent>
    </Card>
  );
}

function RecurringCard({ query, onReview }: { query: ReturnType<typeof useExpenses>; onReview: (draftId: string) => void }) {
  const toggle = useToggleRecurring();
  return (
    <Card title="Recurring Expenses" icon={RefreshCw} className="h-full" actions={<AutoChip />}>
      <AsyncContent query={query} skeleton={<ListSkeleton rows={5} />} isEmpty={(v) => !v || v.recurring.length === 0} empty={{ title: "Nothing repeats", icon: RefreshCw }}>
        {(view) => (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[30rem] text-body">
                <caption className="sr-only">Recurring expenses</caption>
                <thead className="bg-surface-muted text-left text-xs text-fg-muted">
                  <tr>
                    <th scope="col" className="px-2 py-1.5">Expense</th>
                    <th scope="col" className="px-2 py-1.5">Next Date</th>
                    <th scope="col" className="px-2 py-1.5 text-right">Amount</th>
                    <th scope="col" className="px-2 py-1.5">Status</th>
                    <th scope="col" className="px-2 py-1.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {view?.recurring.map((r) => {
                    const Icon = EXPENSE_CATEGORY[r.categoryId].icon;
                    return (
                      <tr key={r.id} className="border-b border-border last:border-b-0">
                        <td className="px-2 py-1.5">
                          <span className="flex items-center gap-2 text-fg">
                            <Icon className="h-4 w-4 text-fg-muted" aria-hidden />
                            {r.name}
                          </span>
                          <span className="pl-6 text-2xs text-fg-muted">Monthly</span>
                        </td>
                        <td className="whitespace-nowrap px-2 py-1.5">{formatDate(r.nextDate)}</td>
                        <td className="px-2 py-1.5 text-right">
                          <Money amount={r.amount} />
                        </td>
                        <td className="px-2 py-1.5">
                          <StatusChip tone={r.draftId ? "fin-pending" : r.active ? "fin-paid" : "fin-void"}>{r.draftId ? "Draft Ready" : r.active ? "Active" : "Paused"}</StatusChip>
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          <span className="inline-flex items-center gap-1">
                            {r.draftId && (
                              <Button variant="link" size="sm" className="h-auto px-1" onClick={() => onReview(r.draftId!)}>
                                Review draft
                              </Button>
                            )}
                            <IconButton
                              icon={r.active ? Pause : Play}
                              size="xs"
                              label={`${r.active ? "Pause" : "Resume"} ${r.name}`}
                              disabled={toggle.isPending}
                              onClick={() => toggle.mutate(r.id, { onSuccess: (active) => toast.success(`${r.name} ${active ? "resumed" : "paused"}.`) })}
                            />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <AutoChip rule="a draft is prepared 5 days before the date" className="mt-2" />
          </>
        )}
      </AsyncContent>
    </Card>
  );
}

function TrendCard({ query, month }: { query: ReturnType<typeof useExpenses>; month: string }) {
  return (
    <Card title="Expense Trend" icon={LineChart} className="h-full">
      <AsyncContent query={query} skeleton={<ChartSkeleton height="h-52" />}>
        {(view: ExpensesView | null) => {
          if (!view) return null;
          const index = Math.max(0, view.trend.findIndex((t) => t.month === month));
          const compact = (v: number) => formatMoney(v, { compact: true });
          return (
            <PillBarChart
              title="Expenses by month"
              data={view.trend.map((t) => ({ label: t.label, value: t.amount, fullLabel: monthLabel(t.month) }))}
              formatTick={(v) => formatMoney(v, { compact: true, symbol: false })}
              formatValue={compact}
              badge={{ index, label: compact(view.trend[index]?.amount ?? 0) }}
              defaultActive={index}
              height={220}
            />
          );
        }}
      </AsyncContent>
    </Card>
  );
}

/** Finance › Expenses: record, approve and track spending against the budget. */
export function ExpensesPage() {
  const reference = useFinanceReference();
  const today = reference.data?.today ?? "";
  const [url, setUrl] = useUrlState({ month: "", category: "all", status: "", q: "", page: "1", record: "" });
  const month = url.month || reference.data?.month || "";
  const query = useExpenses(month || "2025-11");
  const approvals = useApprovals(["expense"]);
  const [recording, setRecording] = useState(url.record === "1");
  const [draftId, setDraftId] = useState("");
  const view = query.data;
  const draft = view?.rows.find((e) => e.id === draftId) ?? null;
  const page = Math.max(1, Number(url.page) || 1);
  const term = url.q.trim().toLowerCase();
  const filter = (patch: Partial<typeof url>) => setUrl({ ...patch, page: "1" });

  const matching = (rows: Expense[]) =>
    rows.filter(
      (e) =>
        (url.category === "all" || (url.category === "others" ? !MAIN.includes(e.categoryId) : e.categoryId === url.category)) &&
        (!url.status || e.status === url.status) &&
        e.status !== "rejected" &&
        (!term || [e.description, e.vendor, EXPENSE_CATEGORY[e.categoryId].label].some((v) => v.toLowerCase().includes(term))),
    );

  const exportRows = (format: "excel" | "csv") => {
    if (!view) return;
    const rows = matching(view.rows);
    downloadTable(
      {
        filename: `expenses-${month}`,
        sheet: "Expenses",
        headers: ["Date", "Category", "Description", "Vendor", `Amount (${currencySymbol()})`, "Paid via", "Attachment", "Status", "Created by"],
        rows: rows.map((e) => [formatDate(e.date), EXPENSE_CATEGORY[e.categoryId].label, e.description, e.vendor, e.amount / 100, PAYMENT_METHOD[e.method].label, e.attachment?.name ?? "", EXPENSE_STATUS[e.status].label, e.createdBy.name]),
      },
      format,
    )
      .then(() => toast.success(`${rows.length} expenses downloaded.`))
      .catch(() => toast.error("Couldn't create the file."));
  };

  const columns: DataTableColumn<Expense>[] = [
    { key: "date", header: "Date", sortValue: (e) => e.date, render: (e) => <span className="whitespace-nowrap text-xs">{formatDayMonth(e.date)}</span> },
    {
      key: "category",
      header: "Category",
      render: (e) => {
        const c = EXPENSE_CATEGORY[e.categoryId];
        return (
          <StatusChip tone={c.tone}>
            <c.icon className="h-3 w-3" aria-hidden />
            {c.label}
          </StatusChip>
        );
      },
    },
    {
      key: "description",
      header: "Description · Vendor",
      card: "title",
      render: (e) => (
        <span className="block max-w-[11rem] text-xs">
          <span className="line-clamp-2 text-body text-fg">{e.description}</span>
          <span className="block truncate text-fg-muted">{e.vendor}</span>
        </span>
      ),
    },
    { key: "amount", header: "Amount", align: "right", sortValue: (e) => e.amount, render: (e) => <Money amount={e.amount} className="font-semibold text-fg" /> },
    { key: "method", header: "Paid Via", render: (e) => <MethodChip method={e.method} bare /> },
    {
      key: "attachment",
      header: "Bill",
      align: "center",
      render: (e) =>
        e.attachment ? (
          e.attachment.url ? (
            <a href={e.attachment.url} target="_blank" rel="noreferrer" aria-label={`Open ${e.attachment.name}`} className="inline-flex text-primary">
              <Paperclip className="h-4 w-4" aria-hidden />
            </a>
          ) : (
            <span title={e.attachment.name} className="inline-flex text-fg">
              <Paperclip className="h-4 w-4" aria-hidden />
              <span className="sr-only">{e.attachment.name}</span>
            </span>
          )
        ) : (
          <span className="text-fg-muted">—</span>
        ),
    },
    { key: "status", header: "Status", render: (e) => <StatusChip tone={EXPENSE_STATUS[e.status].tone}>{EXPENSE_STATUS[e.status].label}</StatusChip> },
    {
      key: "by",
      header: "Created By",
      render: (e) => (
        <span title={e.createdBy.name} className="inline-flex">
          <PersonAvatar name={e.createdBy.name} size="sm" />
          <span className="sr-only">{e.createdBy.name}</span>
        </span>
      ),
    },
  ];

  const months = view?.trend ?? [];

  return (
    <FinancePage
      crumbs={[{ label: "Expenses" }]}
      title="Expenses"
      description="Record, approve and track spending against your budget."
      actions={
        <>
          <Dropdown
            label="Month"
            value={month}
            onSelect={(m) => filter({ month: m === reference.data?.month ? "" : m })}
            items={[...months].reverse().map((m) => ({ value: m.month, label: monthLabel(m.month) }))}
            trigger={
              <Button variant="outline" shape="pill" size="lg">
                <CalendarDays aria-hidden />
                {month ? monthLabel(month) : "…"}
                <ChevronDown aria-hidden />
              </Button>
            }
          />
          <Dropdown
            label="Export this month"
            onSelect={exportRows}
            items={[
              { value: "excel" as const, label: "Excel (.xlsx)" },
              { value: "csv" as const, label: "CSV" },
            ]}
            trigger={
              <Button permission="fees.export" variant="outline-primary" shape="pill" size="lg" disabled={!view}>
                <Download aria-hidden />
                Export
              </Button>
            }
          />
          <Button permission="fees.create" size="lg" shape="pill" onClick={() => setRecording(true)}>
            <Plus aria-hidden />
            Record Expense
          </Button>
        </>
      }
    >
      <Stagger className="space-y-grid">
        <StaggerItem>
          <AsyncContent query={query} frame={(n) => <Card className="p-card">{n}</Card>} skeleton={<div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} tile />)}</div>}>
            {(v: ExpensesView | null) => {
              if (!v) return null;
              const used = shareOf(v.spent, v.budget);
              return (
                <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
                  <KpiCard
                    highlighted
                    iconStyle="tile"
                    icon={Wallet}
                    label={month === reference.data?.month ? "Spent This Month" : "Spent"}
                    value={v.spent}
                    valueSize="lg"
                    format={money}
                    arrow={{ label: "Open reports", to: "/finance/reports" }}
                    footer={
                      <div className="space-y-1.5">
                        <p className="text-body font-medium text-primary-foreground">{used}% of budget</p>
                        <ProgressBar value={used} track="inverse" label={`${used}% of the monthly budget spent`} />
                      </div>
                    }
                  />
                  <KpiCard iconStyle="tile" icon={Clock} tone="warning" label="Pending Approval" value={v.pendingCount} arrow={{ label: "Show pending expenses", onClick: () => filter({ status: "pending", category: "all", month: "" }) }} footer={<p className="text-sm font-medium tabular text-fg">{formatMoney(v.pendingAmount)}</p>} />
                  <KpiCard iconStyle="tile" icon={RefreshCw} iconTone="info" label="Recurring (Auto drafts)" wrapLabel value={v.recurringCount} footer={<AutoChip rule={`${v.drafts} draft ready`} />} arrow={{ label: "Show drafts", onClick: () => filter({ status: "draft", category: "all", month: "" }) }} />
                  <KpiCard
                    iconStyle="tile"
                    icon={BarChart3}
                    label="Largest Category"
                    valueSize="xl"
                    value={v.largest ? EXPENSE_CATEGORY[v.largest.categoryId].label : "—"}
                    footer={<p className="text-2xl font-semibold tabular text-fg">{v.largest ? `${v.largest.percent}%` : ""}</p>}
                  />
                </div>
              );
            }}
          </AsyncContent>
        </StaggerItem>

        <div className="grid items-start gap-grid xl:grid-cols-dues">
          <StaggerItem>
            <Card title="Expenses" icon={ReceiptText} wrapHeader actions={<SearchField value={url.q} onChange={(q) => q !== url.q && filter({ q })} label="Search expenses, category or vendor" placeholder="Search…" className="w-48" />}>
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <SegmentedControl
                    variant="pills"
                    size="xs"
                    ariaLabel="Category"
                    value={url.category}
                    onChange={(category) => filter({ category })}
                    options={[{ value: "all", label: "All" }, ...MAIN.map((id) => ({ value: id, label: EXPENSE_CATEGORY[id as keyof typeof EXPENSE_CATEGORY].label })), { value: "others", label: "Others" }]}
                  />
                  {url.status && (
                    <Button variant="soft" size="xs" shape="pill" onClick={() => filter({ status: "" })} aria-label="Clear the status filter">
                      {EXPENSE_STATUS[url.status as keyof typeof EXPENSE_STATUS]?.label ?? url.status} only ✕
                    </Button>
                  )}
                </div>
                <AsyncContent query={query} skeleton={<TableSkeleton rows={PAGE_SIZE} />} isEmpty={(v) => !v || matching(v.rows).length === 0} empty={{ title: month && month !== reference.data?.month ? "No individual records for this month" : "No expenses match", icon: ReceiptText }}>
                  {(v: ExpensesView | null) => {
                    const rows = matching(v?.rows ?? []);
                    return (
                      <DataTable
                        empty={{ title: "No expenses match", description: "Record an expense, or choose another month." }} caption="Expenses"
                        density="tight"
                        cardsOnPhone
                        columns={columns}
                        rows={rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
                        rowKey={(e) => e.id}
                        pagination={{ page, pageSize: PAGE_SIZE, total: rows.length, onPageChange: (p) => setUrl({ page: String(p) }), itemLabel: "expenses" }}
                        rowActions={(e) => (
                          <Dropdown
                            onSelect={() => setDraftId(e.id)}
                            items={e.status === "draft" ? [{ value: "review", label: "Review draft", icon: ReceiptText }] : [{ value: "none", label: "On record: can't be edited" }]}
                            trigger={<IconButton icon={MoreVertical} size="xs" label={`Actions for ${e.description}`} />}
                          />
                        )}
                        expandedRow={(e) => {
                          const waiting = approvals.data?.find((a) => a.request.id === e.approvalId);
                          return (
                            <AnimatePresence initial={false}>
                              {e.status === "pending" && waiting && (
                                <motion.div key="approve" variants={collapseOut} initial={false} animate="show" exit="exit" className="flex flex-wrap items-center gap-3 rounded-tile bg-warning-soft px-3 py-2">
                                  <CircleAlert className="h-4 w-4 shrink-0 text-warning" aria-hidden />
                                  <p className="min-w-[12rem] flex-1 text-body text-fg">
                                    {v && e.amount > v.threshold ? `Above ${formatMoney(v.threshold)} — needs approval` : `${waiting.request.reason} — needs approval`}
                                  </p>
                                  <ApprovalButtons view={waiting} />
                                </motion.div>
                              )}
                            </AnimatePresence>
                          );
                        }}
                      />
                    );
                  }}
                </AsyncContent>
              </div>
            </Card>
          </StaggerItem>
          <StaggerItem>
            <BudgetCard query={query} />
          </StaggerItem>
        </div>

        <div className="grid gap-grid xl:grid-cols-2">
          <StaggerItem>
            <TrendCard query={query} month={month} />
          </StaggerItem>
          <StaggerItem>
            <RecurringCard query={query} onReview={setDraftId} />
          </StaggerItem>
        </div>
      </Stagger>

      <ExpenseDialog
        open={recording || Boolean(draft)}
        draft={draft}
        today={today}
        threshold={view?.threshold ?? 0}
        onOpenChange={(o) => {
          if (o) return;
          setRecording(false);
          setDraftId("");
          if (url.record) setUrl({ record: "" });
        }}
      />
    </FinancePage>
  );
}
