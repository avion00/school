/** Plans & Billing › Overview: revenue, subscriptions and what needs a person, across every school. */
import { useState } from "react";
import { AlertTriangle, BarChart3, CalendarClock, CalendarDays, ChevronDown, ChevronRight, Download, Hourglass, PieChart, Plus, ReceiptText, School, TrendingUp, Wallet } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { BarChart } from "@/components/charts/BarChart";
import { DonutChart } from "@/components/charts/DonutChart";
import { seriesColor } from "@/components/charts/series";
import { ChartSkeleton } from "@/components/ui/skeleton";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dropdown } from "@/components/ui/Dropdown";
import { EmptyState } from "@/components/ui/EmptyState";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ListItem, ListSkeleton } from "@/components/ui/ListItem";
import { StatusChip } from "@/components/ui/StatusChip";
import { Timeline, TimelineSkeleton } from "@/components/ui/Timeline";
import { NewInvoiceDrawer } from "@/components/platform/billing/NewInvoiceDrawer";
import { BillingPage } from "@/components/platform/billing/BillingPage";
import { Money } from "@/components/platform/billing/BillingBits";
import { ChangePlanDrawer } from "@/components/platform/billing/ChangePlanDrawer";
import { billingPaths } from "@/components/platform/billing/meta";
import { usePlatformCan } from "@/components/platform/usePlatformCan";
import { useBillingActions, useBillingOverview } from "@/hooks/useBilling";
import { useUrlState } from "@/hooks/useUrlState";
import { downloadTable } from "@/lib/exportTable";
import { formatDate, formatMoney, formatNumber, currencySymbol } from "@/lib/format";
import { platformAudit } from "@/services/platform/platformAudit";
import { getMockSession, identityById } from "@/services/platform/authSession";
import type { BillingOverview, BillingPeriod } from "@/services/platform/billingService";

const PERIOD_ITEMS: { value: BillingPeriod; label: string }[] = [
  { value: "year", label: "This Year" },
  { value: "quarter", label: "This Quarter" },
  { value: "month", label: "This Month" },
];

const compact = (paisa: number) => formatMoney(paisa, { compact: true });

export function BillingOverviewPage() {
  const [url, setUrl] = useUrlState({ period: "year" });
  const period = (PERIOD_ITEMS.some((p) => p.value === url.period) ? url.period : "year") as BillingPeriod;
  const query = useBillingOverview(period);
  const data = query.data;
  const [converting, setConverting] = useState<{ id: string; planId: string } | null>(null);
  const [creatingInvoice, setCreatingInvoice] = useState(false);
  const canInvoice = usePlatformCan("platform.invoices.manage");

  const exportOverview = () => {
    if (!data) return;
    const sym = currencySymbol();
    downloadTable(
      {
        filename: "plans-and-billing-overview",
        sheet: "Revenue",
        headers: ["Month", `Invoiced (${sym})`, `Collected (${sym})`],
        rows: data.revenue.map((r) => [r.label, r.invoiced / 100, r.collected / 100]),
      },
      "excel",
    )
      .then(() => {
        const id = getMockSession()?.identityId;
        platformAudit.record({ actor: { id: id ?? "unknown", name: identityById(id)?.name ?? "Platform", role: "platform" }, action: "billing-exported", item: `Billing overview exported (${data.periodLabel})` });
        toast.success("Overview downloaded.");
      })
      .catch(() => toast.error("Couldn't create the file."));
  };

  return (
    <BillingPage
      title="Plans & Billing"
      description="Revenue, subscriptions and payments across every school."
      actions={
        <>
          <Dropdown
            label="Period"
            value={period}
            onSelect={(v) => setUrl({ period: v === "year" ? "" : v })}
            items={PERIOD_ITEMS}
            trigger={
              <Button variant="outline" shape="pill" size="lg">
                <CalendarDays aria-hidden />
                {PERIOD_ITEMS.find((p) => p.value === period)!.label}
                <ChevronDown aria-hidden />
              </Button>
            }
          />
          <Button variant="outline" shape="pill" size="lg" onClick={exportOverview} disabled={!data}>
            <Download aria-hidden />
            Export
          </Button>
          {canInvoice && (
            <Button shape="pill" size="lg" onClick={() => setCreatingInvoice(true)}>
              <Plus aria-hidden />
              New Invoice
            </Button>
          )}
        </>
      }
    >
      <Kpis data={data} />
      <div className="grid gap-grid lg:grid-cols-[minmax(0,62fr)_minmax(0,38fr)]">
        <Card title="Revenue" icon={BarChart3} subtitle={data ? `${data.periodLabel} · collected against invoiced` : undefined}>
          <AsyncContent query={query} skeleton={<ChartSkeleton height="h-64" />}>
            {(d) =>
              d && d.revenue.length ? (
                <BarChart
                  title="Invoiced and collected by month"
                  data={d.revenue}
                  xKey="label"
                  series={[
                    { key: "invoiced", label: "Invoiced", hatched: true },
                    { key: "collected", label: "Collected" },
                  ]}
                  formatValue={(v) => formatMoney(v, { compact: true, symbol: false })}
                  height={240}
                />
              ) : (
                <EmptyState compact title="Nothing invoiced in this period" />
              )
            }
          </AsyncContent>
        </Card>
        <Card title="Schools by Plan" icon={PieChart} arrow={{ label: "Open plans", to: billingPaths.plans() }}>
          <AsyncContent query={query} skeleton={<ChartSkeleton height="h-64" />}>{(d) => d && <PlanMix data={d} />}</AsyncContent>
        </Card>
      </div>
      <div className="grid gap-grid lg:grid-cols-3">
        <Renewals query={query} />
        <Trials query={query} onConvert={(id, planId) => setConverting({ id, planId })} />
        <Attention query={query} />
      </div>
      <Card title="Recent Activity" icon={CalendarClock} arrow={{ label: "Open subscriptions", to: billingPaths.subscriptions() }}>
        <AsyncContent query={query} skeleton={<TimelineSkeleton rows={4} />}>
          {(d) =>
            d?.activity.length ? (
              <Timeline
                items={d.activity.map((a) => ({
                  id: a.id,
                  tone: a.tone,
                  title: a.title,
                  description: a.amount !== undefined ? `${a.detail} · ${formatMoney(a.amount)}` : a.detail,
                  meta: formatDate(a.at),
                }))}
              />
            ) : (
              <EmptyState compact title="No billing activity yet" />
            )
          }
        </AsyncContent>
      </Card>
      <NewInvoiceDrawer open={creatingInvoice} onOpenChange={setCreatingInvoice} />
      <ChangePlanDrawer subscriptionId={converting?.id ?? null} initialPlanId={converting?.planId} open={!!converting} onOpenChange={(o) => !o && setConverting(null)} />
    </BillingPage>
  );
}

function Kpis({ data }: { data: BillingOverview | null | undefined }) {
  if (!data) {
    return (
      <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <KpiCardSkeleton key={i} />
        ))}
      </div>
    );
  }
  const m = data.metrics;
  const growth = data.arrLastYear ? Math.round(((m.arr - data.arrLastYear) / data.arrLastYear) * 100) : 0;
  return (
    <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        highlighted
        label="ARR"
        value={m.arr}
        format={compact}
        icon={TrendingUp}
        trend={data.arrLastYear ? { value: `${Math.abs(growth)}%`, direction: growth >= 0 ? "up" : "down", suffix: "vs last year" } : undefined}
      />
      <KpiCard label="MRR" value={m.mrr} format={(n) => formatMoney(Math.round(n / 100) * 100)} icon={Wallet} sparkline={data.mrrSeries} sparklineArea />
      <KpiCard
        label="Paying Schools"
        value={m.payingSchools}
        format={formatNumber}
        icon={School}
        footer={
          <Link to={billingPaths.subscriptions("status=trial")}>
            <StatusChip tone="info">{m.trials} on trial</StatusChip>
          </Link>
        }
      />
      <KpiCard
        label="Outstanding"
        value={m.outstanding}
        format={(n) => formatMoney(Math.round(n / 100) * 100)}
        icon={ReceiptText}
        tone={m.outstanding ? "warning" : "default"}
        footer={
          <Link to={billingPaths.invoices("status=open")} className="inline-flex items-center gap-1 text-xs font-medium text-warning hover:underline">
            {m.outstandingInvoices} {m.outstandingInvoices === 1 ? "invoice" : "invoices"}
            <ChevronRight aria-hidden className="h-3.5 w-3.5" />
          </Link>
        }
      />
    </div>
  );
}

function PlanMix({ data }: { data: BillingOverview }) {
  const slices = data.byPlan.map((p) => ({ label: p.name, value: p.allSchools }));
  const total = slices.reduce((n, s) => n + s.value, 0);
  return (
    <div className="flex flex-col gap-4">
      <DonutChart bare title="Schools by plan" data={slices} height={180} center={{ value: formatNumber(total), label: "schools" }} />
      <ul className="divide-y divide-border">
        {data.byPlan.map((p, i) => (
          <li key={p.planId} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-pill" style={{ background: seriesColor(i) }} />
              <span className="truncate text-fg">{p.name}</span>
              <span className="text-xs text-fg-muted">{formatNumber(p.allSchools)}</span>
            </span>
            <span className="shrink-0 text-right">
              <Money amount={p.arr} compact className="text-fg" />
              <span className="ml-2 inline-block w-9 text-xs text-fg-muted tabular">{p.share}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

type OverviewQuery = ReturnType<typeof useBillingOverview>;

function Renewals({ query }: { query: OverviewQuery }) {
  const { sendReminder } = useBillingActions();
  const canManage = usePlatformCan("platform.subscriptions.manage");
  return (
    <Card title="Renewals in 30 Days" icon={CalendarClock} className="h-full">
      <AsyncContent query={query} skeleton={<ListSkeleton />} compact>
        {(d) =>
          d?.renewals.length ? (
            <ul>
              {d.renewals.map((r) => (
                <li key={r.subscriptionId}>
                  <ListItem
                    divided
                    title={<Link to={billingPaths.subscription(r.subscriptionId)}>{r.schoolName}</Link>}
                    subtitle={
                      <>
                        {r.planName} · <Money amount={r.amount} /> · {formatDate(r.date)}
                      </>
                    }
                    trailing={
                      canManage && (
                        <Button
                          size="xs"
                          variant="outline"
                          shape="pill"
                          loading={sendReminder.isPending && sendReminder.variables === r.subscriptionId}
                          onClick={() => sendReminder.mutate(r.subscriptionId, { onSuccess: (to) => toast.success(`Reminder sent to ${to}.`), onError: (e) => toast.error(e.message) })}
                        >
                          Send reminder
                        </Button>
                      )
                    }
                  />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState compact title="No renewals in the next 30 days" />
          )
        }
      </AsyncContent>
    </Card>
  );
}

function Trials({ query, onConvert }: { query: OverviewQuery; onConvert: (subscriptionId: string, planId: string) => void }) {
  const canManage = usePlatformCan("platform.subscriptions.manage");
  return (
    <Card title="Trials Ending Soon" icon={Hourglass} className="h-full">
      <AsyncContent query={query} skeleton={<ListSkeleton />} compact>
        {(d) =>
          d?.trials.length ? (
            <ul>
              {d.trials.map((t) => (
                <li key={t.subscriptionId}>
                  <ListItem
                    divided
                    title={<Link to={billingPaths.subscription(t.subscriptionId)}>{t.schoolName}</Link>}
                    subtitle={`${t.planName} · ${t.usage}`}
                    trailing={
                      <div className="flex items-center gap-2">
                        <StatusChip tone={t.daysLeft <= 7 ? "warning" : "info"}>{t.daysLeft < 0 ? "Ended" : `${t.daysLeft} ${t.daysLeft === 1 ? "day" : "days"} left`}</StatusChip>
                        {canManage && (
                          <Button size="xs" variant="outline-primary" shape="pill" onClick={() => onConvert(t.subscriptionId, t.planId)}>
                            Convert
                          </Button>
                        )}
                      </div>
                    }
                  />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState compact title="No schools on a trial" />
          )
        }
      </AsyncContent>
    </Card>
  );
}

function Attention({ query }: { query: OverviewQuery }) {
  return (
    <Card title="Needs Attention" icon={AlertTriangle} className="h-full">
      <AsyncContent query={query} skeleton={<ListSkeleton />} compact>
        {(d) =>
          d?.attention.length ? (
            <ul>
              {d.attention.map((a) => (
                <li key={a.key}>
                  <Link to={a.to} className="block rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                    <ListItem
                      divided
                      title={a.label}
                      trailing={
                        <span className="flex items-center gap-1.5">
                          <StatusChip tone={a.tone}>{formatNumber(a.count)}</StatusChip>
                          <ChevronRight aria-hidden className="h-4 w-4 text-fg-muted" />
                        </span>
                      }
                    />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState compact title="Nothing needs attention" />
          )
        }
      </AsyncContent>
    </Card>
  );
}
