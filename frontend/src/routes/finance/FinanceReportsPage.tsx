import { useState } from "react";
import { motion } from "framer-motion";
import { BarChart3, BookOpen, CalendarClock, ChartPie, CheckCircle2, Coins, Eye, Gift, Info, LayoutGrid, Play, Star, TrendingUp, Users, Wallet } from "lucide-react";
import { toast } from "sonner";

import { AIInsightCard } from "@/components/ai/AIInsightCard";
import { BarChart } from "@/components/charts/BarChart";
import { FinancePage } from "@/components/finance/FinancePage";
import { Money } from "@/components/finance/FinanceBits";
import { METHOD_IDS } from "@/components/finance/meta";
import { PrintTable } from "@/components/print/PrintTable";
import { ReportBuilder } from "@/components/reports/ReportBuilder";
import { ScheduledReportRow } from "@/components/reports/ScheduledReportRow";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { ListSkeleton } from "@/components/ui/ListItem";
import { ModuleActionCard } from "@/components/ui/ModuleActionCard";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { ChartSkeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import {
  useDeleteFinanceReport,
  useFinanceInsights,
  useFinanceReference,
  useFinanceScheduledReports,
  useGenerateFinanceReport,
  useIncomeExpense,
  useReport,
  useRunFinanceReport,
  useSaveFinanceReport,
  useToggleFinanceReport,
} from "@/hooks/finance/useFinance";
import { usePrint } from "@/hooks/usePrint";
import { useUrlState } from "@/hooks/useUrlState";
import { downloadTable } from "@/lib/exportTable";
import { monthLabel } from "@/lib/finance/calendar";
import { formatMoney, currencySymbol } from "@/lib/format";
import { PAYMENT_METHOD } from "@/lib/finance/paymentMethods";
import { fadeIn } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { REPORT_TITLES } from "@/services/financeService";
import type { FinanceReportConfig, FinanceReportData, FinanceReportType, FinanceScheduledReport, IncomeExpense } from "@/types/finance";
import { Link } from "react-router-dom";
import { auditService } from "@/services/auditService";

const SCHEDULED_ID = "finance-scheduled";
const TYPES: { value: FinanceReportType; label: string }[] = (["collection", "dues-aging", "class-wise", "income-expense", "cashier", "concessions", "day-book"] as const).map((value) => ({ value, label: REPORT_TITLES[value] }));
const PAGE_SIZE = 10;

const POPULAR: { type: FinanceReportType; title: string; description: string; icon: typeof BookOpen; tone: "brand" | "info" | "warning" | "success" | "violet" }[] = [
  { type: "day-book", title: "Day Book", description: "Daily transactions summary", icon: BookOpen, tone: "brand" },
  { type: "cashier", title: "Cashier Closing", description: "End-of-day cash report", icon: Wallet, tone: "info" },
  { type: "dues-aging", title: "Fee Defaulters", description: "Students with dues", icon: Users, tone: "warning" },
  { type: "concessions", title: "Concessions Given", description: "Discounts & scholarships", icon: Gift, tone: "success" },
  { type: "class-wise", title: "Class-wise Collection", description: "Performance by class", icon: LayoutGrid, tone: "violet" },
  { type: "expense-category", title: "Expense by Category", description: "Spending breakdown", icon: ChartPie, tone: "info" },
];

const plain = (d: FinanceReportData, format: "file" | "print") =>
  d.rows.map((row) => row.map((cell, i) => (d.moneyColumns.includes(i) && typeof cell === "number" ? (format === "file" ? cell / 100 : formatMoney(cell)) : cell)));
const fileName = (d: FinanceReportData) => `${d.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${d.config.from}-to-${d.config.to}`;

function IncomeOverview({ data }: { data: IncomeExpense }) {
  const compact = (v: number) => formatMoney(v, { compact: true, symbol: false });
  const stats = [
    { label: "Income", value: formatMoney(data.income), icon: Coins },
    { label: "Expenses", value: formatMoney(data.expenses), icon: Wallet },
    { label: "Net", value: formatMoney(data.net), icon: TrendingUp },
    { label: "Collection Rate", value: `${data.collectionRate}%`, icon: CheckCircle2 },
  ];
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:divide-x lg:divide-border">
        {stats.map((s) => (
          <div key={s.label} className="flex items-center gap-2.5 lg:px-3 lg:first:pl-0">
            <s.icon className="h-5 w-5 shrink-0 text-primary" aria-hidden />
            <div>
              <dt className="text-xs text-fg-muted">{s.label}</dt>
              <dd className="text-lg font-semibold tabular text-fg">{s.value}</dd>
            </div>
          </div>
        ))}
      </dl>
      <BarChart
        title="Income and expenses by month"
        data={data.months.map((m) => ({ month: m.label, income: m.collected, expenses: m.expenses }))}
        xKey="month"
        series={[
          { key: "income", label: "Income" },
          { key: "expenses", label: "Expense" },
        ]}
        formatValue={compact}
      />
      <DataTable
        empty={{ title: "No figures for these dates", description: "Choose a wider date range." }} caption="Monthly figures"
        density="tight"
        ruled
        maxHeight="max-h-72"
        stickyHeader
        rows={[...data.months]}
        rowKey={(m) => m.month}
        columns={[
          { key: "month", header: "Month", render: (m) => monthLabel(m.month) },
          { key: "billed", header: "Billed", align: "right", render: (m) => <Money amount={m.billed} /> },
          { key: "collected", header: "Collected", align: "right", render: (m) => <Money amount={m.collected} /> },
          { key: "expenses", header: "Expenses", align: "right", render: (m) => <Money amount={m.expenses} /> },
          { key: "net", header: "Net", align: "right", render: (m) => <Money amount={m.collected - m.expenses} className="font-semibold text-fg" /> },
        ]}
      />
    </div>
  );
}

function ReportTable({ data }: { data: FinanceReportData }) {
  const [page, setPage] = useState(1);
  type Row = { id: number; cells: (string | number)[] };
  const columns: DataTableColumn<Row>[] = data.headers.map((header, i) => ({
    key: header,
    header,
    align: data.moneyColumns.includes(i) ? "right" : "left",
    render: (r) => {
      const cell = r.cells[i];
      return data.moneyColumns.includes(i) && typeof cell === "number" ? <Money amount={cell} /> : <span className={cn(i === 0 && "font-medium text-fg")}>{cell}</span>;
    },
  }));
  const rows = data.rows.map((cells, id) => ({ id, cells }));
  return (
    <div className="space-y-4">
      <dl className="flex flex-wrap gap-x-8 gap-y-2">
        {data.summary.map((s) => (
          <div key={s.label}>
            <dt className="text-xs text-fg-muted">{s.label}</dt>
            <dd className="text-lg font-semibold tabular text-fg">{s.value}</dd>
          </div>
        ))}
        <div>
          <dt className="text-xs text-fg-muted">Rows</dt>
          <dd className="text-lg font-semibold tabular text-fg">{data.rows.length}</dd>
        </div>
      </dl>
      <DataTable empty={{ title: "No rows for these dates", description: "Choose a wider date range or another class." }} caption={data.title} density="tight" ruled columns={columns} rows={rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)} rowKey={(r) => r.id} pagination={rows.length > PAGE_SIZE ? { page, pageSize: PAGE_SIZE, total: rows.length, onPageChange: setPage, itemLabel: "rows" } : undefined} />
    </div>
  );
}

const SCHEDULES = ["every day 5 PM", "every Monday", "every Friday", "1st of month"];

function ScheduleDialog({ report, open, type, onOpenChange }: { report: FinanceScheduledReport | null; open: boolean; type: FinanceReportType; onOpenChange: (open: boolean) => void }) {
  const save = useSaveFinanceReport();
  const [name, setName] = useState<string | null>(null);
  const [recipient, setRecipient] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<string | null>(null);
  // Fields start from the report being edited until typed over.
  const values = { name: name ?? report?.name ?? REPORT_TITLES[type], recipient: recipient ?? report?.recipient ?? "Principal", schedule: schedule ?? report?.scheduleLabel ?? SCHEDULES[0] };
  const close = () => {
    setName(null);
    setRecipient(null);
    setSchedule(null);
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-md rounded-card border-border bg-surface">
        <form
          className="space-y-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(
              { id: report?.id, name: values.name, recipient: values.recipient, scheduleLabel: values.schedule, type: report?.type ?? type, enabled: report?.enabled ?? true },
              {
                onSuccess: (r) => {
                  toast.success(`${r.name} will send ${r.scheduleLabel}.`);
                  close();
                },
              },
            );
          }}
        >
          <DialogHeader>
            <DialogTitle>{report ? "Edit schedule" : "Schedule this report"}</DialogTitle>
            <DialogDescription>{REPORT_TITLES[report?.type ?? type]}</DialogDescription>
          </DialogHeader>
          <FormField label="Name" required>
            <Input value={values.name} onChange={(e) => setName(e.target.value)} />
          </FormField>
          <FormField label="To" required>
            <Input value={values.recipient} onChange={(e) => setRecipient(e.target.value)} />
          </FormField>
          <FormField label="When">
            <PremiumSelect aria-label="When" value={values.schedule} onChange={setSchedule} options={[...new Set([...SCHEDULES, values.schedule])].map((s) => ({ value: s, label: s }))} />
          </FormField>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" shape="pill" onClick={close}>
              Cancel
            </Button>
            <Button permission="fees.export" type="submit" shape="pill" loading={save.isPending} disabled={!values.name.trim() || !values.recipient.trim()}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Finance › Reports: build, preview, export and schedule. */
export function FinanceReportsPage() {
  const reference = useFinanceReference();
  const today = reference.data?.today ?? "2025-11-26";
  const [url] = useUrlState({ type: "" });
  const initial: FinanceReportConfig = {
    type: TYPES.some((t) => t.value === url.type) ? (url.type as FinanceReportType) : "collection",
    from: `${today.slice(0, 7)}-01`,
    to: today,
    classId: "all",
    method: "all",
    format: "pdf",
  };
  const [config, setConfig] = useState<FinanceReportConfig>(initial);
  const [previewed, setPreviewed] = useState<FinanceReportConfig | null>(url.type ? initial : null);
  const preview = useReport(previewed ?? config);
  const overview = useIncomeExpense();
  const insights = useFinanceInsights();
  const scheduled = useFinanceScheduledReports();
  const generate = useGenerateFinanceReport();
  const toggle = useToggleFinanceReport();
  const run = useRunFinanceReport();
  const remove = useDeleteFinanceReport();
  const { printing, print } = usePrint();
  const [printData, setPrintData] = useState<FinanceReportData | null>(null);
  const [editing, setEditing] = useState<FinanceScheduledReport | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<FinanceScheduledReport | null>(null);
  const [highlight, setHighlight] = useState(false);
  // The overview is the income report; other types show their own table.
  const showOverview = !previewed || previewed.type === "income-expense";

  const doGenerate = (c: FinanceReportConfig) =>
    generate.mutate(c, {
      onSuccess: (data) => {
        if (c.format === "pdf") {
          setPrintData(data);
          auditService.logExport({ module: "fees", kind: "print", what: `${data.title} printed`, rows: data.rows.length });
          print();
          return;
        }
        downloadTable({ filename: fileName(data), sheet: data.title, headers: data.headers.map((h, i) => (data.moneyColumns.includes(i) ? `${h} (${currencySymbol()})` : h)), rows: plain(data, "file") }, c.format)
          .then(() => auditService.logExport({ module: "fees", what: `${data.title} exported`, rows: data.rows.length }))
          .then(() => toast.success(`${data.title} downloaded.`, { description: `${data.rows.length} rows · ${c.format === "excel" ? "Excel" : "CSV"}` }))
          .catch(() => toast.error("Couldn't create the file."));
      },
    });

  const showScheduled = () => {
    document.getElementById(SCHEDULED_ID)?.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlight(true);
    window.setTimeout(() => setHighlight(false), 2500);
  };

  return (
    <FinancePage
      crumbs={[{ label: "Reports" }]}
      title="Finance Reports"
      description="Accurate, exportable reports — scheduled to send themselves."
      actions={
        <>
          <Button asChild variant="ghost" size="lg" shape="pill">
            <Link to="/reports/library?area=fees&occasion=monthly">All fee reports</Link>
          </Button>
          <Button variant="outline-primary" size="lg" shape="pill" onClick={showScheduled}>
            <CalendarClock aria-hidden />
            Scheduled{scheduled.data ? ` (${scheduled.data.length})` : ""}
          </Button>
          <Button permission="fees.export" size="lg" shape="pill" onClick={() => doGenerate(config)} loading={generate.isPending}>
            <Play aria-hidden />
            Generate Report
          </Button>
        </>
      }
    >
      <Stagger className="space-y-grid">
        <StaggerItem className="relative z-10">
          <ReportBuilder
            value={config}
            onChange={setConfig}
            types={TYPES}
            showSection={false}
            onPreview={() => setPreviewed({ ...config })}
            onGenerate={() => doGenerate(config)}
            generating={generate.isPending}
            extra={
              <div className="w-44 space-y-1.5">
                <p className="text-sm font-medium text-fg">Method</p>
                <PremiumSelect aria-label="Payment method" value={config.method} onChange={(method) => setConfig((c) => ({ ...c, method: method as FinanceReportConfig["method"] }))} options={[{ value: "all", label: "All methods" }, ...METHOD_IDS.map((m) => ({ value: m, label: PAYMENT_METHOD[m].label }))]} />
              </div>
            }
          />
        </StaggerItem>

        <div className="grid items-start gap-grid xl:grid-cols-form-aside">
          <StaggerItem>
            <Card
              title={showOverview ? `Income vs Expense — ${reference.data?.academicYear ?? ""} (to date)` : `${REPORT_TITLES[previewed.type]} — preview`}
              icon={showOverview ? BarChart3 : Eye}
              actions={
                !showOverview && (
                  <Button variant="ghost" size="sm" shape="pill" onClick={() => setPreviewed(null)}>
                    Back to overview
                  </Button>
                )
              }
            >
              <motion.div key={showOverview ? "overview" : JSON.stringify(previewed)} variants={fadeIn} initial="hidden" animate="show">
                {showOverview ? (
                  <AsyncContent query={overview} skeleton={<ChartSkeleton height="h-96" />}>
                    {(data) => (data ? <IncomeOverview data={data} /> : null)}
                  </AsyncContent>
                ) : (
                  <AsyncContent query={preview} skeleton={<ChartSkeleton height="h-80" />} isEmpty={(d) => !d || d.rows.length === 0} empty={{ title: "No records for these choices", description: "Individual records start in November 2025.", icon: Eye }}>
                    {(data) => (data ? <ReportTable key={JSON.stringify(data.config)} data={data} /> : null)}
                  </AsyncContent>
                )}
              </motion.div>
            </Card>
          </StaggerItem>
          <StaggerItem className="space-y-grid">
            <Card
              id={SCHEDULED_ID}
              title="Saved & Scheduled"
              icon={CalendarClock}
              className={cn("scroll-mt-6 transition-shadow", highlight && "ring-2 ring-primary/50")}
              actions={
                <Button permission="fees.export" variant="ghost" size="xs" shape="pill" onClick={() => setAdding(true)}>
                  + Schedule
                </Button>
              }
            >
              <AsyncContent query={scheduled} compact skeleton={<ListSkeleton rows={3} />} empty={{ title: "Nothing scheduled", icon: CalendarClock }}>
                {(list) => (
                  <div>
                    {list.map((r) => (
                      <ScheduledReportRow
                        key={r.id}
                        name={r.name}
                        recipient={r.recipient}
                        scheduleLabel={r.scheduleLabel}
                        icon={r.type === "income-expense" ? "chart" : r.type === "dues-aging" ? "users" : "file"}
                        enabled={r.enabled}
                        onToggle={() => toggle.mutate(r.id, { onSuccess: (x) => toast.success(`${r.name} ${x.enabled ? "will send automatically" : "paused"}.`) })}
                        onEdit={() => setEditing(r)}
                        onRun={() => run.mutate(r.id, { onSuccess: () => toast.success(`${r.name} sent to ${r.recipient}.`) })}
                        onDelete={() => setDeleting(r)}
                      />
                    ))}
                  </div>
                )}
              </AsyncContent>
            </Card>
            <AIInsightCard
              title="Insights"
              headerAction={<StatusChip tone="ai">Read-only</StatusChip>}
              loading={insights.isPending}
              error={insights.isError ? { onRetry: () => void insights.refetch() } : undefined}
              items={(insights.data ?? []).map((i) => ({ id: i.id, text: i.text }))}
            >
              <p className="flex items-center gap-1.5 text-xs text-fg-muted">
                <Info className="h-3.5 w-3.5" aria-hidden />
                Explains your data — does not change any record
              </p>
            </AIInsightCard>
          </StaggerItem>
        </div>

        <StaggerItem>
          <Card title="Popular Reports" icon={Star}>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {POPULAR.map((p) => (
                <li key={p.title}>
                  <ModuleActionCard
                    icon={p.icon}
                    tone={p.tone}
                    title={p.title}
                    description={p.description}
                    onClick={() => {
                      const next = { ...config, type: p.type };
                      setConfig(next);
                      setPreviewed(next);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                      toast.info(`${p.title} loaded in the builder.`);
                    }}
                  />
                </li>
              ))}
            </ul>
          </Card>
        </StaggerItem>
      </Stagger>

      <ScheduleDialog report={editing} open={adding || Boolean(editing)} type={config.type} onOpenChange={() => { setAdding(false); setEditing(null); }} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        variant="danger"
        title={`Delete “${deleting?.name ?? ""}”?`}
        description="It stops sending. You can schedule it again from the builder."
        confirmLabel="Delete"
        loading={remove.isPending}
        onConfirm={() => {
          const r = deleting;
          if (r) remove.mutate(r.id, { onSuccess: () => toast.success(`${r.name} deleted.`), onSettled: () => setDeleting(null) });
        }}
      />
      {printing && printData && <PrintTable title={printData.title} subtitle={`${printData.config.from} to ${printData.config.to}`} summary={printData.summary} headers={printData.headers} rows={plain(printData, "print")} />}
    </FinancePage>
  );
}
