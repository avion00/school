import { AlertCircle, CalendarDays, ChevronDown, Download, FileText, Plus, TrendingUp, Users, Wallet } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { FinancePage } from "@/components/finance/FinancePage";
import { AutomationCard, CollectionChartCard, NeedsApprovalCard, PaymentMethodsCard, QuickActions, TodayCard } from "@/components/finance/hub/HubWidgets";
import { financePaths } from "@/components/finance/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Sparkline } from "@/components/charts/Sparkline";
import { Dropdown } from "@/components/ui/Dropdown";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { useFinanceHub, useIncomeExpense } from "@/hooks/finance/useFinance";
import { useUrlState } from "@/hooks/useUrlState";
import { monthLabel } from "@/lib/finance/calendar";
import { shareOf } from "@/lib/finance/money";
import { formatMoney, currencySymbol } from "@/lib/format";
import { downloadTable } from "@/lib/exportTable";
import { useSensitiveView } from "@/hooks/audit/useSensitiveView";
import { auditService } from "@/services/auditService";

const money = (n: number) => formatMoney(Math.round(n / 100) * 100);

/** Finance › Overview: this month's money, today's counter and what needs a person. */
export function FinanceHubPage() {
  const [url, setUrl] = useUrlState({ month: "" });
  const hub = useFinanceHub();
  const history = useIncomeExpense();
  useSensitiveView(hub.data ? { key: "finance:overview", module: "fees", what: "Viewed fee amounts: finance overview" } : null);
  const current = hub.data?.month ?? "";
  const month = url.month || current;
  const isCurrent = month === current;
  const past = history.data?.months.find((m) => m.month === month);
  const previous = history.data?.months[(history.data.months.findIndex((m) => m.month === month) || 0) - 1];

  const exportMonths = () => {
    if (!history.data) return;
    downloadTable(
      {
        filename: "fees-and-finance-overview",
        sheet: "Overview",
        headers: ["Month", `Billed (${currencySymbol()})`, `Collected (${currencySymbol()})`, `Expenses (${currencySymbol()})`, `Net (${currencySymbol()})`],
        rows: history.data.months.map((m) => [monthLabel(m.month), m.billed / 100, m.collected / 100, m.expenses / 100, (m.collected - m.expenses) / 100]),
      },
      "excel",
    )
      .then(() => (auditService.logExport({ module: "fees", what: "Finance overview exported", rows: history.data?.months.length ?? 0 }), toast.success("Overview downloaded.")))
      .catch(() => toast.error("Couldn't create the file."));
  };

  return (
    <FinancePage
      crumbs={[{ label: "Overview" }]}
      title="Fees & Finance"
      description="Collections, dues and expenses — automated by your rules, verified by you."
      actions={
        <>
          <Dropdown
            label="Month"
            value={month}
            onSelect={(m) => setUrl({ month: m === current ? "" : m })}
            items={[...(history.data?.months ?? [])].reverse().map((m) => ({ value: m.month, label: monthLabel(m.month) }))}
            trigger={
              <Button variant="outline" shape="pill" size="lg">
                <CalendarDays aria-hidden />
                {isCurrent ? "This Month · " : ""}
                {month ? monthLabel(month) : "…"}
                <ChevronDown aria-hidden />
              </Button>
            }
          />
          <Button permission="fees.export" variant="outline-primary" shape="pill" size="lg" onClick={exportMonths} disabled={!history.data}>
            <Download aria-hidden />
            Export
          </Button>
          <Button asChild shape="pill" size="lg">
            <Link to={financePaths.collect()}>
              <Plus aria-hidden />
              Collect Fee
            </Link>
          </Button>
        </>
      }
    >
      <Stagger className="space-y-grid">
        <StaggerItem>
          <AsyncContent
            query={hub}
            frame={(n) => <Card className="p-card">{n}</Card>}
            skeleton={
              <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }, (_, i) => (
                  <KpiCardSkeleton key={i} />
                ))}
              </div>
            }
          >
            {(h) => {
              // Past months come from the monthly figures; this month from the records.
              const view = isCurrent || !past ? h : { ...h, billed: past.billed, collected: past.collected, collectedPct: shareOf(past.collected, past.billed), outstanding: past.billed - past.collected, expenses: past.expenses, net: past.collected - past.expenses };
              const lastNet = previous ? previous.collected - previous.expenses : null;
              const change = isCurrent ? h.netChangePct : lastNet ? Math.round(((view.net - lastNet) / Math.abs(lastNet)) * 100) : null;
              const suffix = `vs ${previous && !isCurrent ? previous.label : "Oct"}`;
              return (
                <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
                  <KpiCard
                    highlighted
                    icon={Wallet}
                    label={isCurrent ? "Collected This Month" : "Collected"}
                    value={view.collected}
                    format={money}
                    arrow={{ label: "Open payments", to: financePaths.payments() }}
                    footer={
                      <div className="space-y-2">
                        <p className="inline-block rounded-pill bg-surface/15 px-3 py-1 text-body font-medium text-primary-foreground">
                          {view.collectedPct}% of {formatMoney(view.billed)} billed
                        </p>
                        <ProgressBar value={view.collectedPct} track="inverse" label={`${view.collectedPct}% of billed fees collected`} />
                      </div>
                    }
                  />
                  <KpiCard
                    icon={AlertCircle}
                    label="Outstanding Dues"
                    value={view.outstanding}
                    format={money}
                    arrow={{ label: "Open dues", to: financePaths.dues() }}
                    footer={
                      <StatusChip tone="warning" size="md">
                        <Users className="h-3.5 w-3.5" aria-hidden />
                        {isCurrent ? `${h.dueStudents} students` : "At month end"}
                      </StatusChip>
                    }
                  />
                  <KpiCard
                    icon={FileText}
                    label={isCurrent ? "Expenses This Month" : "Expenses"}
                    value={view.expenses}
                    format={money}
                    arrow={{ label: "Open expenses", to: financePaths.expenses() }}
                    footer={<Sparkline data={h.expenseTrend} area label="Expenses by month, April to today" className="h-10 w-full" />}
                  />
                  <KpiCard
                    icon={TrendingUp}
                    label="Net Balance"
                    value={view.net}
                    format={money}
                    arrow={{ label: "Open reports", to: financePaths.reports }}
                    trend={change === null ? undefined : { value: `${Math.abs(change)}%`, direction: change >= 0 ? "up" : "down", suffix }}
                  />
                </div>
              );
            }}
          </AsyncContent>
        </StaggerItem>

        <div className="grid gap-grid xl:grid-cols-dash-3-2">
          <StaggerItem>
            <CollectionChartCard />
          </StaggerItem>
          <StaggerItem>
            <TodayCard />
          </StaggerItem>
        </div>

        <div className="grid gap-grid lg:grid-cols-2 xl:grid-cols-dash-11-10-8">
          <StaggerItem>
            <PaymentMethodsCard />
          </StaggerItem>
          <StaggerItem>
            <NeedsApprovalCard />
          </StaggerItem>
          <StaggerItem className="lg:col-span-2 xl:col-span-1">
            <AutomationCard />
          </StaggerItem>
        </div>

        <StaggerItem>
          <QuickActions />
        </StaggerItem>
      </Stagger>
    </FinancePage>
  );
}
