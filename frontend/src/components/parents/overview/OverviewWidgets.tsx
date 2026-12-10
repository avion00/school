import { ArrowRight, CalendarDays, MessageSquare } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import type { UseQueryResult } from "@tanstack/react-query";

import { AreaTrendChart } from "@/components/charts/AreaTrendChart";
import { PillBarChart } from "@/components/charts/ColumnChart";
import { DonutChart } from "@/components/charts/DonutChart";
import { RingChart } from "@/components/charts/RingChart";
import { seriesColor } from "@/components/charts/series";
import { commPaths } from "@/components/communication/meta";
import { AttentionCard } from "@/components/reports/OverviewBlocks";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InfoPopover } from "@/components/ui/InfoPopover";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ChartSkeleton, Skeleton } from "@/components/ui/skeleton";
import { StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { useFormat } from "@/hooks/useFormat";
import { ENGAGEMENT_HELP } from "@/lib/parents/engagement";
import { cn } from "@/lib/utils";
import type { AttentionBlock, ReportIcon } from "@/types/reports";
import type { FamilyTile, ParentsOverview } from "@/types/parents";

type OverviewQuery = UseQueryResult<ParentsOverview | null>;

/* ── KPIs ─────────────────────────────────────────────────────────────── */

export function ParentKpis({ query }: { query: OverviewQuery }) {
  const format = useFormat();
  const count = (n: number) => format.number(n);
  const grid = "grid gap-grid sm:grid-cols-2 xl:grid-cols-4";
  return (
    <AsyncContent
      query={query}
      skeleton={<div className={grid}>{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>}
      frame={(n) => <Card className="p-card">{n}</Card>}
      empty={{ title: "No parents yet", description: "Parents appear here as students are admitted." }}
    >
      {(o) => (
        <div className={grid}>
          <StaggerItem>
            <KpiCard
              highlighted label="Parents & Guardians" value={o.guardians} format={count}
              footer={
                <span className="inline-flex rounded-pill bg-primary-foreground/15 px-2.5 py-1 text-xs font-medium text-primary-foreground">
                  {count(o.families)} families
                </span>
              }
              arrow={{ label: "Open all parents", to: "/parents/list" }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="On the Parent App" value={o.app.pct} format={(n) => format.percent(n, 1)}
              aside={<RingChart value={o.app.pct} label={`On the parent app ${format.percent(o.app.pct, 1)}`} className="h-14 w-14" />}
              footer={<p className="text-body text-fg-muted">{count(o.app.accounts)} accounts</p>}
              arrow={{ label: "Open parents not on the app", to: "/parents/list?tab=not-on-app" }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Reachable" value={o.reachable.pct} format={(n) => format.percent(n, 1)}
              footer={
                <Link to="/parents/list?tab=missing-contact" className="text-body text-fg-muted hover:text-primary hover:underline">
                  <span className="font-semibold text-danger tabular">{count(o.reachable.unreachable)}</span> without a verified phone
                </Link>
              }
              arrow={{ label: "Open parents without a verified phone", to: "/parents/list?tab=missing-contact" }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Families with Dues" value={o.familiesWithDues} format={count}
              footer={<p className="text-body text-fg-muted">of {count(o.families)} families</p>}
              arrow={{ label: "Open parents with dues", to: "/parents/list?tab=with-dues" }}
            />
          </StaggerItem>
        </div>
      )}
    </AsyncContent>
  );
}

/* ── Engagement trend ─────────────────────────────────────────────────── */

export function EngagementCard({ query }: { query: OverviewQuery }) {
  return (
    <Card
      className="h-full"
      wrapHeader
      title={
        <span className="flex items-center gap-1.5">
          Parent Engagement
          <InfoPopover label="How engagement is measured">
            <p className="mb-2">The share of parents who used the parent app in the month, and the share of school messages they read. The dashed lines are the same months last year.</p>
            <p>{ENGAGEMENT_HELP}</p>
          </InfoPopover>
        </span>
      }
    >
      <AsyncContent query={query} compact skeleton={<ChartSkeleton height="h-64" />} isEmpty={(o) => !o || !o.engagement.length} empty={{ title: "No engagement yet" }}>
        {(o) => (
          <AreaTrendChart
            title="Parents active on the app and messages read, by month (percent)"
            data={o.engagement}
            xKey="month"
            series={[
              { key: "active", label: "Active on app" },
              { key: "read", label: "Messages read" },
              { key: "prevActive", label: "Active, last year", dashed: 0 },
              { key: "prevRead", label: "Read, last year", dashed: 1 },
            ]}
            yDomain={[0, 100]}
            yTicks={[0, 25, 50, 75, 100]}
            formatValue={(v) => `${Math.round(v)}%`}
            dots
            height={330}
          />
        )}
      </AsyncContent>
    </Card>
  );
}

/* ── Needs attention ──────────────────────────────────────────────────── */

const ATTENTION_ICON: Record<string, ReportIcon> = {
  duplicates: "people",
  "link-requests": "list",
  unreachable: "shield",
  messages: "clock",
  consents: "file",
  requests: "calendar",
};

export function ParentAttentionCard({ query }: { query: OverviewQuery }) {
  const format = useFormat();
  if (!query.data) {
    return (
      <Card title="Needs Attention" className="h-full">
        <div className="space-y-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-10 rounded-control" />)}</div>
      </Card>
    );
  }
  const block: AttentionBlock = {
    kind: "attention",
    title: "Needs Attention",
    explain: "Parent records and requests waiting for someone at school. Each row opens the list behind it.",
    items: query.data.attention
      .filter((a) => a.count > 0)
      .map((a) => ({ id: a.id, icon: ATTENTION_ICON[a.id] ?? "list", tone: a.tone, text: a.text, chip: format.number(a.count), chipTone: a.tone, to: a.to })),
  };
  return <AttentionCard block={block} />;
}

/* ── Adoption by class ────────────────────────────────────────────────── */

export function AdoptionCard({ query }: { query: OverviewQuery }) {
  const navigate = useNavigate();
  return (
    <Card title="App Adoption by Class" className="h-full" arrow={{ label: "Open parents not on the app", to: "/parents/list?tab=not-on-app" }}>
      <AsyncContent query={query} compact skeleton={<ChartSkeleton bars={10} height="h-48" />} isEmpty={(o) => !o || !o.adoptionByClass.length} empty={{ title: "No classes yet" }}>
        {(o) => {
          const rows = o.adoptionByClass;
          const low = rows.reduce((b, c, i) => (c.pct < rows[b].pct ? i : b), 0);
          return (
            <PillBarChart
              title="Parents on the app, by class (percent)"
              data={rows.map((c) => ({ label: c.label.replace("Class ", ""), value: c.pct, fullLabel: c.label }))}
              max={100} valueLabels defaultActive={-1}
              tone={(_, i) => (i === low ? "warning" : "light")}
              formatValue={(v) => `${Math.round(v)}%`} height={150}
              onSelect={(i) => navigate(`/parents/list?class=${rows[i].classId}`)}
            />
          );
        }}
      </AsyncContent>
    </Card>
  );
}

/* ── Preferred language ───────────────────────────────────────────────── */

export function LanguageCard({ query }: { query: OverviewQuery }) {
  const format = useFormat();
  return (
    <Card title="Preferred Language" className="h-full">
      <AsyncContent query={query} compact skeleton={<ChartSkeleton height="h-48" />} isEmpty={(o) => !o || o.languages.en + o.languages.ne === 0} empty={{ title: "No parents yet" }}>
        {(o) => {
          const total = o.languages.en + o.languages.ne;
          const rows = [
            { key: "ne", label: "Nepali", value: o.languages.ne },
            { key: "en", label: "English", value: o.languages.en },
          ];
          return (
            <div className="grid items-center gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
              <DonutChart
                bare title="Parents by preferred language" height={180}
                data={rows.map((r, i) => ({ label: r.label, value: r.value, color: seriesColor(i) }))}
                center={{ value: format.percent(Math.round((o.languages.ne / total) * 100)), label: "Nepali" }}
              />
              <ul className="space-y-2">
                {rows.map((r, i) => (
                  <li key={r.key}>
                    <Link
                      to={`/parents/list?language=${r.key}`}
                      className="flex items-center gap-2 rounded-control px-2 py-1.5 text-body hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                    >
                      <span aria-hidden className="h-2.5 w-2.5 rounded-pill" style={{ background: seriesColor(i) }} />
                      <span className="flex-1 text-fg">{r.label}</span>
                      <span className="font-semibold tabular text-fg">{format.number(r.value)}</span>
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

/* ── Upcoming ─────────────────────────────────────────────────────────── */

export function UpcomingCard({ query }: { query: OverviewQuery }) {
  const format = useFormat();
  return (
    <Card title="Upcoming" className="h-full">
      <AsyncContent query={query} compact skeleton={<div className="space-y-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-14 rounded-control" />)}</div>} isEmpty={(o) => !o || !o.upcoming.length} empty={{ title: "Nothing coming up", icon: CalendarDays }}>
        {(o) => (
          <ul className="space-y-1">
            {o.upcoming.map((u) => (
              <li key={u.id}>
                <Link to={u.to} className="group flex items-center gap-3 rounded-control px-2 py-2.5 hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                  <span className="flex w-12 shrink-0 flex-col items-center rounded-control bg-primary-soft py-1.5 text-primary">
                    <span className="text-2xs font-medium uppercase">{format.date(u.date, { style: "month" })}</span>
                    <span className="text-lg font-semibold leading-none tabular">{format.date(u.date, { style: "day" })}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-fg">{u.title}</span>
                    <span className="block truncate text-xs text-fg-muted">{u.detail}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-fg-muted transition-transform duration-fast group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </AsyncContent>
    </Card>
  );
}

/* ── Most / least engaged families ────────────────────────────────────── */

function FamilyRow({ f, low }: { f: FamilyTile; low?: boolean }) {
  const navigate = useNavigate();
  return (
    <li className="flex items-center gap-3 py-3">
      <PersonAvatar name={f.guardianName} src={f.photo ?? undefined} size="md" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-fg">
          {f.name} <span className="font-normal text-fg-muted">· {f.guardianName}</span>
        </p>
        <div className="mt-1 flex flex-wrap gap-1">
          {f.children.slice(0, 3).map((c) => (
            <Link key={c.id} to={`/students/${c.id}`} className="rounded-pill bg-surface-muted px-2 py-0.5 text-2xs font-medium text-fg-muted hover:bg-primary-soft hover:text-primary">
              {c.firstName} · {c.label}
            </Link>
          ))}
        </div>
      </div>
      <StatusChip tone={low ? "danger" : "success"} size="md" className="tabular">{f.score}</StatusChip>
      {low && (
        <Button
          variant="soft" size="sm" shape="pill"
          onClick={() => navigate(commPaths.compose({ type: "message", to: `people:${f.guardianIds.join(",")}`, title: `A note for the ${f.name}` }))}
        >
          <MessageSquare aria-hidden />
          Reach out
        </Button>
      )}
    </li>
  );
}

export function FamiliesCard({ query, kind }: { query: OverviewQuery; kind: "most" | "least" }) {
  const low = kind === "least";
  return (
    <Card
      className="h-full"
      title={low ? "Least Engaged Families" : "Most Engaged Families"}
    >
      <AsyncContent
        query={query} compact
        skeleton={<div className="space-y-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-14 rounded-control" />)}</div>}
        isEmpty={(o) => !o || !(low ? o.leastEngaged : o.mostEngaged).length}
        empty={{ title: "No families yet" }}
      >
        {(o) => (
          <ul className={cn("divide-y divide-border")}>
            {(low ? o.leastEngaged : o.mostEngaged).map((f) => <FamilyRow key={f.id} f={f} low={low} />)}
          </ul>
        )}
      </AsyncContent>
    </Card>
  );
}
