import { useEffect, useState } from "react";
import { formatNumber } from "@/lib/format";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, BarChart3, CalendarClock, Copy, CreditCard, Megaphone, Pencil, Plus, RefreshCw, Send, ShieldCheck, Sparkles, TriangleAlert, XCircle } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { ChannelIcons, DeliveryFunnel, MessageStatusChip } from "@/components/communication/CommBits";
import { CommPage } from "@/components/communication/CommPage";
import { CHANNEL, FAILURE_LABEL, KIND_LABEL, clock, commPaths, fmtCount, shortDate } from "@/components/communication/meta";
import { RingChart } from "@/components/charts/RingChart";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card, CardMenu, type CardMenuItem } from "@/components/ui/card";
import { DataTable, TableSkeleton, type DataTableColumn } from "@/components/ui/DataTable";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SearchField } from "@/components/ui/FilterBar";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ListSkeleton } from "@/components/ui/ListItem";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip, TrendChip } from "@/components/ui/StatusChip";
import { useBestTime, useBuyCredits, useCampaignReport, useCampaigns, useCancelMessage, useCommOverview, useDuplicateMessage, useRetryFailed } from "@/hooks/communication/useCommunication";
import { useUrlState } from "@/hooks/useUrlState";
import { cn } from "@/lib/utils";
import { aiService } from "@/services/aiService";
import type { CampaignRow } from "@/services/messagingService";
import { formatRupees } from "@/lib/format";

/** Communication › Campaigns: bulk sends with delivery tracking, reports and the best time to send. */
export function CampaignsPage() {
  const navigate = useNavigate();
  const [url, setUrl] = useUrlState({ id: "", tab: "all", q: "", buy: "" });
  const campaigns = useCampaigns({ tab: url.tab as "all", search: url.q });
  const firstSent = campaigns.data?.find((r) => r.status === "sent" || r.status === "sending")?.id ?? null;
  const reportId = url.id || firstSent;
  const [buying, setBuying] = useState(!!url.buy);
  const cancel = useCancelMessage();
  const duplicate = useDuplicateMessage();

  useEffect(() => {
    if (url.buy) setUrl({ buy: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const menu = (r: CampaignRow): CardMenuItem[] => [
    ...(r.status === "sent" || r.status === "sending" ? [{ label: "View report", icon: BarChart3, onSelect: () => setUrl({ id: r.id }) }] : []),
    ...(r.status === "draft" ? [{ label: "Edit", permission: "communication.create" as const, icon: Pencil, onSelect: () => navigate(commPaths.compose({ draft: r.noticeId ?? r.id, type: r.kind === "notice" ? "notice" : "message" })) }] : []),
    { label: "Duplicate", icon: Copy, onSelect: () => duplicate.mutate(r.id, { onSuccess: (id) => navigate(commPaths.compose({ draft: id, type: r.kind === "notice" ? "notice" : "message" })) }) },
    ...(r.status === "scheduled" ? [{ label: "Cancel", permission: "communication.create" as const, icon: XCircle, tone: "danger" as const, onSelect: () => cancel.mutate(r.id, { onSuccess: () => toast.success("Scheduled send cancelled.") }) }] : []),
  ];

  const columns: DataTableColumn<CampaignRow>[] = [
    { key: "name", header: "Name", card: "title", render: (r) => <span className="font-medium">{r.name}</span> },
    { key: "type", header: "Type", render: (r) => <StatusChip tone={r.kind === "reminder" ? "info" : r.kind === "alert" ? "danger" : "violet"}>{KIND_LABEL[r.kind]}</StatusChip> },
    { key: "channel", header: "Channel", render: (r) => <ChannelIcons channels={r.channels} /> },
    { key: "audience", header: "Audience", hideOnMobile: true, render: (r) => <span className="line-clamp-2 text-fg">{r.audience}</span> },
    { key: "status", header: "Status", render: (r) => <MessageStatusChip status={r.status} progress={r.progress} /> },
    { key: "date", header: "Sent Date", sortValue: (r) => r.at ?? "", render: (r) => (r.at ? <span className="tabular">{shortDate(r.at)}<span className="block text-xs text-fg-muted">{clock(r.at)}</span></span> : "—") },
    { key: "delivered", header: "Delivered", align: "right", render: (r) => (r.deliveredPct === null ? "—" : <span className="tabular">{r.deliveredPct}%</span>) },
    { key: "read", header: "Read", align: "right", render: (r) => (r.readPct === null ? "—" : <span className="tabular">{r.readPct}%</span>) },
  ];

  return (
    <CommPage
      crumbs={[{ label: "Campaigns" }]}
      title="Campaigns & Delivery"
      description="Bulk SMS, email and app messages — with delivery tracking you can trust."
      actions={
        <>
          <Button permission="communication.approve" variant="outline-primary" shape="pill" size="lg" onClick={() => setBuying(true)}>
            <CreditCard aria-hidden />
            Buy SMS Credits
          </Button>
          <Button asChild shape="pill" size="lg">
            <Link to={commPaths.compose({ type: "message" })}>
              <Plus aria-hidden />
              New Campaign
            </Link>
          </Button>
        </>
      }
    >
      <Stagger className="space-y-grid">
        <StaggerItem>
          <CampaignKpis />
        </StaggerItem>
        <StaggerItem>
          <Card
            title="Campaigns"
            icon={Megaphone}
            wrapHeader
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <SegmentedControl ariaLabel="Campaign status" size="sm" value={url.tab} onChange={(v) => setUrl({ tab: v })} options={[{ value: "all", label: "All" }, { value: "sent", label: "Sent" }, { value: "scheduled", label: "Scheduled" }, { value: "draft", label: "Draft" }]} />
                <SearchField value={url.q} onChange={(q) => setUrl({ q })} label="Search campaigns" placeholder="Search campaigns…" className="w-full sm:w-60" />
              </div>
            }
          >
            <AsyncContent query={campaigns} compact skeleton={<TableSkeleton rows={5} columns={7} />} empty={{ title: "No campaigns here", icon: Megaphone }}>
              {(rows) => (
                <DataTable
                  empty={{ title: "No campaigns match", description: "Try another filter, or compose a new message." }} caption="Campaigns"
                  columns={columns}
                  rows={rows}
                  rowKey={(r) => r.id}
                  pageSize={8}
                  cardsOnPhone
                  onRowClick={(r) => (r.status === "sent" || r.status === "sending" ? setUrl({ id: r.id }) : undefined)}
                  rowActions={(r) => <CardMenu items={menu(r)} label={`Actions for ${r.name}`} />}
                />
              )}
            </AsyncContent>
          </Card>
        </StaggerItem>
        <div className="grid gap-grid xl:grid-cols-dash-3-2">
          <StaggerItem>
            <ReportCard id={reportId} />
          </StaggerItem>
          <StaggerItem>
            <BestTimeCard />
          </StaggerItem>
        </div>
      </Stagger>
      <BuyCreditsDialog open={buying} onOpenChange={setBuying} />
    </CommPage>
  );
}

/* ── KPIs ─────────────────────────────────────────────────────────────── */

function CampaignKpis() {
  const query = useCommOverview();
  const retry = useRetryFailed();
  return (
    <AsyncContent query={query} skeleton={<div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>}>
      {(o) => (
        <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            highlighted
            icon={Send}
            label="Sent This Month"
            value={o.messages.value}
            format={fmtCount}
            trend={{ value: `${Math.abs(o.messages.deltaPct)}%`, direction: o.messages.deltaPct >= 0 ? "up" : "down", suffix: "vs last month" }}
          />
          <KpiCard
            icon={ShieldCheck}
            label="Delivery Rate"
            body={
              <div className="mt-card-body flex flex-wrap items-center gap-4">
                <RingChart value={o.deliveryRate.value} label={`Delivery rate ${o.deliveryRate.value}%`} size="lg" thickness={8} showValue format={(v) => `${v.toFixed(1)}%`} />
                <TrendChip value={`${Math.abs(o.deliveryRate.delta)}%`} direction={o.deliveryRate.delta >= 0 ? "up" : "down"} suffix="vs last month" />
              </div>
            }
          />
          <KpiCard
            icon={TriangleAlert}
            iconTone="danger"
            label="Failed"
            value={o.failed}
            format={fmtCount}
            aside={
              <Button permission="communication.create"
                variant="soft"
                shape="pill"
                className="bg-danger-soft text-danger hover:bg-danger-soft/80"
                loading={retry.isPending}
                onClick={() => retry.mutate(undefined, { onSuccess: (r) => toast.success(`Retrying ${fmtCount(r.recipients)} people by SMS and app.`, { description: "Invalid numbers are skipped: fix them first." }) })}
              >
                <RefreshCw aria-hidden />
                Retry
              </Button>
            }
            footer={<p className="text-xs text-fg-muted">This month · invalid numbers need fixing</p>}
          />
          <KpiCard
            icon={CreditCard}
            label="SMS Credits"
            value={o.credits.balance}
            format={fmtCount}
            footer={
              <div className="space-y-1.5">
                <ProgressBar value={Math.min(100, Math.round((o.credits.balance / (o.credits.balance + o.credits.usedThisMonth)) * 100))} label="Credits left" />
                <p className="text-xs text-fg-muted">≈ {Math.max(1, Math.round(o.credits.runwayDays / 7))} weeks at current use</p>
                <p className="text-xs text-fg-muted">
                  Rs {(o.credits.pricePaisa / 100).toFixed(2)} per SMS · Rs {formatNumber(Math.round(o.credits.spentThisMonthPaisa / 100))} this month
                </p>
              </div>
            }
          />
        </div>
      )}
    </AsyncContent>
  );
}

/* ── Report ───────────────────────────────────────────────────────────── */

function ReportCard({ id }: { id: string | null }) {
  const query = useCampaignReport(id);
  return (
    <Card title={query.data ? `Campaign Report — ${query.data.title}` : "Campaign Report"} icon={BarChart3} className="h-full">
      {!id ? (
        <p className="py-10 text-center text-sm text-fg-muted">Pick a sent campaign to see its report.</p>
      ) : (
        <AsyncContent query={query} compact skeleton={<ListSkeleton rows={4} />}>
          {(r) => (
            <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,5fr)]">
              <DeliveryFunnel steps={r.funnel} />
              <section aria-label="Channel split">
                <h3 className="mb-3 text-sm font-semibold text-fg">Channel Split</h3>
                <ul className="space-y-3">
                  {r.channelSplit.map((c) => (
                    <li key={c.channel} className="grid grid-cols-[3.5rem_minmax(0,1fr)_2.5rem] items-center gap-2 text-sm">
                      <span>{CHANNEL[c.channel].label === "Voice call" ? "Voice" : CHANNEL[c.channel].label}</span>
                      <ProgressBar value={c.pct} label={`${CHANNEL[c.channel].label} ${c.pct}%`} tone={c.channel === "app" ? "brand" : "brand-light"} />
                      <span className="text-right tabular">{c.pct}%</span>
                    </li>
                  ))}
                </ul>
              </section>
              <section aria-label="Failed numbers">
                <h3 className="mb-3 text-sm font-semibold text-fg">Failed Numbers (Top Reasons)</h3>
                {r.failed.length ? (
                  <>
                    <ul className="divide-y divide-border">
                      {r.failed.slice(0, 4).map((f) => (
                        <li key={`${f.contactId}-${f.reason}`} className="flex items-center gap-2 py-2 text-sm">
                          <span className="min-w-0 flex-1 truncate tabular">{f.phone ? `+977-${f.phone}` : f.name}</span>
                          <StatusChip tone={f.reason === "invalid-number" ? "danger" : f.reason === "dnd" ? "violet" : "warning"}>{FAILURE_LABEL[f.reason]}</StatusChip>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 text-xs text-fg-muted">{r.failedByReason.map((x) => `${FAILURE_LABEL[x.reason]} ${x.count}`).join(" · ")}</p>
                    <Link to={r.failed[0].studentIds[0] ? `/students/${r.failed[0].studentIds[0]}` : "/parents"} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                      Fix contacts <ArrowRight className="h-4 w-4" aria-hidden />
                    </Link>
                  </>
                ) : (
                  <p className="text-sm text-fg-muted">Nothing failed.</p>
                )}
              </section>
            </div>
          )}
        </AsyncContent>
      )}
    </Card>
  );
}

/* ── Best time ────────────────────────────────────────────────────────── */

const SHADE = ["bg-primary/10", "bg-primary/25", "bg-primary/40", "bg-primary/60", "bg-primary/80", "bg-primary"];

function BestTimeCard() {
  const query = useBestTime();
  const suggestion = useQuery({ queryKey: ["comm", "best-time-ai", !!query.data], queryFn: () => aiService.suggestBestTime(query.data!), enabled: !!query.data, staleTime: Infinity });
  return (
    <Card
      title="Best Time to Send"
      icon={CalendarClock}
      className="h-full"
      actions={
        suggestion.data && (
          <StatusChip tone="ai" size="md">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            Highest: {suggestion.data.label}
          </StatusChip>
        )
      }
    >
      <AsyncContent query={query} compact skeleton={<Skeleton className="h-56 w-full rounded-tile" />}>
        {(h) => {
          const values = h.cells.flat().filter((v) => v > 0);
          const min = Math.min(...values);
          const max = Math.max(...values);
          const shade = (v: number) => (v ? SHADE[Math.min(SHADE.length - 1, Math.floor(((v - min) / Math.max(1, max - min)) * SHADE.length))] : "bg-surface-muted");
          return (
            <table className="w-full border-separate border-spacing-1 text-xs">
              <caption className="sr-only">Read rate by day and time</caption>
              <thead>
                <tr>
                  <th scope="col" className="w-16" />
                  {h.days.map((d) => (
                    <th key={d} scope="col" className="font-medium text-fg-muted">
                      {d}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {h.bands.map((b, bi) => (
                  <tr key={b}>
                    <th scope="row" className="whitespace-nowrap pr-1 text-left font-medium text-fg-muted">
                      {b}
                    </th>
                    {h.days.map((d, di) => {
                      const v = h.cells[di][bi];
                      return (
                        <td key={d} title={`${d} ${b}: ${v}% read`} className={cn("h-7 rounded-control", shade(v), h.best.day === di && h.best.band === bi && "ring-2 ring-ai")}>
                          <span className="sr-only">{v}% read</span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          );
        }}
      </AsyncContent>
    </Card>
  );
}

/* ── Buy credits (placeholder) ────────────────────────────────────────── */

const PACKS = [
  { credits: 5_000, price: 2_500 },
  { credits: 10_000, price: 4_600 },
  { credits: 25_000, price: 10_500 },
];

function BuyCreditsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [pack, setPack] = useState(1);
  const buy = useBuyCredits();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Buy SMS credits</DialogTitle>
          <DialogDescription>Payment isn't connected yet: this tops up the demo balance only.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2" role="radiogroup" aria-label="Credit packs">
          {PACKS.map((p, i) => (
            <button
              key={p.credits}
              type="button"
              role="radio"
              aria-checked={pack === i}
              onClick={() => setPack(i)}
              className={cn("flex items-center justify-between rounded-tile border p-3 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60", pack === i ? "border-primary bg-primary-soft" : "border-border hover:bg-surface-muted")}
            >
              <span className="font-semibold text-fg">{fmtCount(p.credits)} credits</span>
              <span className="text-fg-muted">{formatRupees(p.price)}</span>
            </button>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button permission="communication.approve"
            shape="pill"
            loading={buy.isPending}
            onClick={() =>
              buy.mutate(PACKS[pack].credits, {
                onSuccess: (balance) => {
                  toast.success(`${fmtCount(PACKS[pack].credits)} credits added. Balance: ${fmtCount(balance)}.`);
                  onOpenChange(false);
                },
              })
            }
          >
            Add credits
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
