import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarDays, ChevronDown, History, Laptop, MonitorSmartphone, Smartphone, TrendingUp } from "lucide-react";
import { Link } from "react-router-dom";

import { useSession } from "@/components/access/useAccess";
import { KIND_ICON, KIND_TONE } from "@/components/audit/meta";
import { PageHeader } from "@/components/layout/PageHeader";
import { LollipopChart } from "@/components/charts/ColumnChart";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dropdown } from "@/components/ui/Dropdown";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { iconButtonVariants } from "@/components/ui/icon-button";
import { IconTile } from "@/components/ui/IconTile";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ListSkeleton } from "@/components/ui/ListItem";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { Timeline } from "@/components/ui/Timeline";
import { useMyActivity } from "@/hooks/audit/useAudit";
import { useFormat } from "@/hooks/useFormat";
import { useUrlState } from "@/hooks/useUrlState";
import { addDays, dayOf } from "@/lib/notifications/time";
import { cn } from "@/lib/utils";
import { accessNow } from "@/services/accessSession";
import { accountService } from "@/services/accountService";
import type { AuditRow } from "@/services/auditLogService";

const PERIODS = [
  { value: "week", label: "Last 7 days", days: 7 },
  { value: "month", label: "Last 30 days", days: 30 },
  { value: "year", label: "Last 12 months", days: 365 },
] as const;
type Period = (typeof PERIODS)[number]["value"];

const SIGN_IN = new Set(["sign-in", "sign-out", "sign-in-failed"]);
const ENTRIES = 40;

/** What you did: your own entries only, with your recent sign-ins beside them. */
export function ActivityPage() {
  const [url, setUrl] = useUrlState({ period: "week" });
  const period = PERIODS.find((p) => p.value === url.period) ?? PERIODS[0];
  const format = useFormat();
  const { user } = useSession();
  const today = dayOf(accessNow());
  const since = dayOf(addDays(today, -(period.days - 1)));
  // Twice the period, so this one can be compared with the one before.
  const query = useMyActivity(dayOf(addDays(since, -period.days)));
  const security = useQuery({ queryKey: ["settings", "security", user.id], queryFn: accountService.getSecurity });

  const all = query.data ?? [];
  const rows = all.filter((r) => r.entry.at >= since);
  const before = all.length - rows.length;
  const change = before ? Math.round(((rows.length - before) / before) * 100) : null;
  const signIns = security.data?.signIns.filter((s) => s.at >= since) ?? [];
  const exports = rows.filter((r) => r.kind === "export" || r.kind === "print").length;
  const approvals = rows.filter((r) => r.kind === "approve" || r.kind === "reject").length;

  const week = Array.from({ length: 7 }, (_, i) => dayOf(addDays(today, i - 6)));
  const chart = week.map((day) => {
    const count = rows.filter((r) => r.entry.at.slice(0, 10) === day).length;
    return { label: format.date(day, { style: "weekday" }), fullLabel: format.date(day), value: count };
  });

  const byDay = new Map<string, AuditRow[]>();
  for (const r of rows.slice(0, ENTRIES)) byDay.set(r.entry.at.slice(0, 10), [...(byDay.get(r.entry.at.slice(0, 10)) ?? []), r]);

  return (
    <div className="space-y-grid">
      <PageHeader
        size="display"
        title="My Activity"
        description="What you did, and where your account was used."
        actions={
          <Dropdown<Period>
            label="Period"
            value={period.value}
            onSelect={(p) => setUrl({ period: p })}
            items={PERIODS.map((p) => ({ value: p.value, label: p.label }))}
            trigger={
              <Button variant="outline-primary" shape="pill" size="lg">
                <CalendarDays aria-hidden />
                {period.label}
                <ChevronDown aria-hidden />
              </Button>
            }
          />
        }
      />

      <Stagger className="grid grid-cols-1 gap-grid sm:grid-cols-2 xl:grid-cols-4">
        {!query.data ? (
          Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)
        ) : (
          <>
            <StaggerItem>
              <KpiCard highlighted label={period.value === "week" ? "Actions this week" : "Actions"} value={rows.length} footer={<StatusChip tone="neutral" className="bg-surface/15 text-primary-foreground">{period.label}</StatusChip>} />
            </StaggerItem>
            <StaggerItem>
              <KpiCard label="Sign-ins" value={signIns.length} arrow={{ label: "Open Password & Security", to: "/settings/security" }} footer={<StatusChip tone={signIns.some((s) => !s.success) ? "warning" : "success"}>{signIns.some((s) => !s.success) ? "Some failed" : "All successful"}</StatusChip>} />
            </StaggerItem>
            <StaggerItem>
              <KpiCard label="Exports and printouts" value={exports} footer={<StatusChip tone="info">Recorded in the log</StatusChip>} />
            </StaggerItem>
            <StaggerItem>
              <KpiCard label="Decisions" value={approvals} footer={<StatusChip tone="neutral">Approved or refused</StatusChip>} />
            </StaggerItem>
          </>
        )}
      </Stagger>

      <div className="grid items-start gap-grid xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-grid">
          <Card title="Your week" icon={TrendingUp} subtitle="Actions per day, the last 7 days">
            {!query.data ? (
              <Skeleton className="h-52 w-full" />
            ) : !chart.some((d) => d.value) ? (
              <EmptyState icon={TrendingUp} title="Nothing in the last 7 days" description="Your approvals, changes and exports are counted here." compact />
            ) : (
              <div className="grid items-end gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
                <div>
                  <p className="text-display font-semibold tracking-tight text-fg">{change === null ? format.number(rows.length) : `${change >= 0 ? "+" : ""}${change}%`}</p>
                  <p className="mt-1 text-sm text-fg-muted">{change === null ? "actions in this period" : `${change >= 0 ? "More" : "Less"} than the period before`}</p>
                </div>
                <LollipopChart title="Actions per day" data={chart} height={170} />
              </div>
            )}
          </Card>

          <Card title="Timeline" icon={History}>
            {query.isError ? (
              <ErrorState onRetry={() => void query.refetch()} />
            ) : !query.data ? (
              <ListSkeleton rows={6} />
            ) : !rows.length ? (
              <EmptyState icon={History} title="No activity in this period" description="Your approvals, changes and exports appear here." action={period.value !== "year" ? <Button variant="outline-primary" shape="pill" onClick={() => setUrl({ period: "year" })}>Show the last 12 months</Button> : undefined} />
            ) : (
              <div className="space-y-4">
                {[...byDay.entries()].map(([day, list]) => (
                  <section key={day} aria-label={format.date(day)}>
                    <h3 className="mb-2 text-2xs font-semibold uppercase tracking-wider text-fg-muted">{day === today ? "Today" : format.date(day, { style: "weekdayDate" })}</h3>
                    <Timeline
                      items={list.map((r) => ({
                        id: r.entry.id,
                        tone: KIND_TONE[r.kind],
                        icon: SIGN_IN.has(r.kind) ? MonitorSmartphone : KIND_ICON[r.kind],
                        title: r.entry.record?.route ? (
                          <Link to={r.entry.record.route} className="hover:text-primary hover:underline">
                            {r.text}
                          </Link>
                        ) : (
                          r.text
                        ),
                        meta: format.time(r.entry.at),
                      }))}
                    />
                  </section>
                ))}
                {rows.length > ENTRIES && <p className="text-xs text-fg-muted">Showing the latest {ENTRIES} of {format.number(rows.length)}.</p>}
              </div>
            )}
          </Card>
        </div>

        <Card
          title="Sign-ins & devices"
          icon={MonitorSmartphone}
          actions={
            <Button asChild variant="link" size="xs" className="h-auto p-0">
              <Link to="/settings/security">See all</Link>
            </Button>
          }
        >
          {!security.data ? (
            <ListSkeleton rows={4} />
          ) : !security.data.signIns.length ? (
            <EmptyState icon={MonitorSmartphone} title="No sign-ins yet" compact />
          ) : (
            <ul className="space-y-2">
              {security.data.signIns.slice(0, 6).map((s) => (
                <li key={s.id} className="flex items-center gap-3 rounded-pill border border-border p-2">
                  <IconTile icon={/phone|android|iphone/i.test(s.device) ? Smartphone : Laptop} tone={s.success ? "brand" : "danger"} round />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-sm font-medium text-fg">
                      <span className="truncate">{s.device}</span>
                      {!s.success && <StatusChip tone="danger">Failed</StatusChip>}
                    </p>
                    <p className="truncate text-xs text-fg-muted">
                      {s.location} · {format.dateTime(s.at)}
                    </p>
                  </div>
                  <Link to="/settings/security" aria-label={`Check the sign-in from ${s.device}`} className={cn(iconButtonVariants({ size: "sm", variant: "outline" }), "shrink-0 rounded-pill")}>
                    <ArrowRight aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
