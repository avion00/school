import { useMemo } from "react";
import {
  AlarmClock,
  BarChart3,
  Bell,
  CalendarClock,
  CalendarOff,
  Check,
  ChevronRight,
  CircleAlert,
  Clock,
  GraduationCap,
  Grid3x3,
  MonitorSmartphone,
  MoreHorizontal,
  Radio,
  ScanFace,
  UsersRound,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { AIInsightCard } from "@/components/ai/AIInsightCard";
import { AI_ICON } from "@/components/ai/aiIcons";
import { formatDayLong, formatPct, METHOD_LABEL, registerPath, REGISTER_STATE, RESULT_META } from "@/components/attendance/meta";
import { AreaTrendChart } from "@/components/charts/AreaTrendChart";
import { ClassHeatmapGrid } from "@/components/charts/ClassHeatmapGrid";
import { DonutChart } from "@/components/charts/DonutChart";
import { RingChart } from "@/components/charts/RingChart";
import { seriesColor } from "@/components/charts/series";
import { LiveBadge, LiveDot } from "@/components/live/Live";
import { LiveTicker, type TickerItem } from "@/components/live/LiveTicker";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { iconButtonVariants } from "@/components/ui/icon-button";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ListSkeleton } from "@/components/ui/ListItem";
import { ModuleActionCard } from "@/components/ui/ModuleActionCard";
import { ChartSkeleton, Skeleton } from "@/components/ui/skeleton";
import { StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import {
  useAttendanceOverview,
  useAttendanceRules,
  useClassHeatmap,
  useHourlyCheckins,
  useLiveFeed,
  useMethodBreakdown,
  useNeedsAttention,
  useNotifyParents,
  useNotifyTeachersFor,
} from "@/hooks/attendance/useAttendance";
import { useAttendanceInsights } from "@/hooks/attendance/useAttendanceAi";
import { formatTime } from "@/lib/attendance";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AIInsight } from "@/types/ai";
import type { CheckInMethod } from "@/types/attendance";

const KPI_GRID = "grid gap-grid sm:grid-cols-2 xl:grid-cols-4";

/* ── Live ticker ──────────────────────────────────────────────────────── */

/** Recent check-ins scrolling under the header (today only). */
export function HubTicker() {
  const feed = useLiveFeed();
  const items: TickerItem[] = (feed.data ?? [])
    .filter((e) => e.result !== "unknown")
    .slice(0, 10)
    .map((e) => {
      const meta = RESULT_META[e.result];
      const time = formatTime(e.time.slice(0, 5));
      return {
        id: e.id,
        text: `${e.studentName}, ${e.classLabel}, ${METHOD_LABEL[e.method]}, ${time}, ${meta.label}`,
        node: (
          <span className="flex items-center gap-1.5">
            <span className="font-medium">{e.studentName}</span>
            <span className="text-fg-muted">• {e.classLabel} • {METHOD_LABEL[e.method]} •</span>
            {e.result === "late" ? (
              <span className="flex items-center gap-1 font-medium text-attendance-late">
                Late {time}
                <AlarmClock className="h-3.5 w-3.5" aria-hidden />
              </span>
            ) : (
              <span className="flex items-center gap-1 font-medium text-attendance-present">
                {time}
                <Check className="h-3.5 w-3.5" aria-hidden />
              </span>
            )}
          </span>
        ),
      };
    });
  if (feed.isPending) return <Skeleton className="h-11 w-full rounded-pill" />;
  return (
    <LiveTicker
      items={items}
      label="Latest check-ins"
      action={
        <Link to="/attendance/live" aria-label="Open the live monitor" className={iconButtonVariants({ size: "sm" })}>
          <MoreHorizontal aria-hidden />
        </Link>
      }
    />
  );
}

/* ── KPIs ─────────────────────────────────────────────────────────────── */

/** Students present (highlighted, live ring) · Teachers present · Late · Absent. */
export function HubKpis({ date, isToday }: { date: string; isToday: boolean }) {
  const query = useAttendanceOverview(date);
  return (
    <AsyncContent
      query={query}
      skeleton={<div className={KPI_GRID}>{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>}
      isEmpty={(o) => o.students.enrolled === 0}
      frame={(n) => <Card className="p-card">{n}</Card>}
      empty={{ title: "No attendance for this date", description: "Registers appear here as soon as check-ins arrive.", icon: CalendarOff }}
    >
      {(o) => (
        <div className={KPI_GRID}>
          <StaggerItem>
            <KpiCard
              highlighted
              label="Students Present"
              headerAside={isToday ? <LiveBadge /> : undefined}
              value={`${formatCount(o.students.present + o.students.late)} / ${formatCount(o.students.enrolled)}`}
              valueSize="md"
              aside={<RingChart value={o.students.pct} showValue size="lg" tone="inverse" thickness={7} format={(v) => formatPct(v)} className="text-base" label={`${formatPct(o.students.pct)} of students present`} />}
              trend={{ value: `${Math.abs(o.students.deltaPct)}%`, direction: o.students.deltaPct >= 0 ? "up" : "down", suffix: "vs last week" }}
              arrow={{ label: "Open student attendance", to: `/attendance/students?date=${date}` }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Teachers Present"
              icon={UsersRound}
              value={`${o.teachers.present} / ${o.teachers.total}`}
              aside={<RingChart value={o.teachers.pct} showValue size="lg" tone="present" thickness={7} className="text-lg" label={`${o.teachers.pct}% of teachers present`} />}
              trend={{ value: `${Math.abs(o.teachers.deltaPct)}%`, direction: o.teachers.deltaPct >= 0 ? "up" : "down", suffix: "vs last week" }}
              arrow={{ label: "Open teacher attendance", to: "/attendance/teachers" }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Late Today"
              icon={Clock}
              value={o.late.value}
              sparkline={o.late.trend}
              sparklineArea
              sparklineTone="late"
              trend={{ value: Math.abs(o.late.delta), direction: o.late.delta >= 0 ? "up" : "down", suffix: "vs yesterday", positive: "down" }}
              arrow={{ label: "Open late arrivals", to: `/attendance/students?date=${date}` }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Absent"
              icon={CircleAlert}
              value={o.absent.value}
              sparkline={o.absent.trend}
              sparklineArea
              sparklineTone="absent"
              footer={
                <StatusChip tone="absent" className="gap-1.5">
                  <UsersRound className="h-3.5 w-3.5" aria-hidden />
                  {o.absent.parentsNotified ? "Parents notified" : "No parents notified yet"}
                  {o.absent.parentsNotified > 0 && <Check className="h-3 w-3" aria-hidden />}
                </StatusChip>
              }
              arrow={{ label: "Open alerts and follow-ups", to: "/attendance/alerts" }}
            />
          </StaggerItem>
        </div>
      )}
    </AsyncContent>
  );
}

/* ── Today by hour ────────────────────────────────────────────────────── */

export function TodayByHourCard({ date }: { date: string }) {
  const hourly = useHourlyCheckins(date);
  const rules = useAttendanceRules();
  const start = rules.data?.hours.schoolStart ?? "09:00";
  const data = useMemo(
    () => (hourly.data ?? []).map((p) => ({ label: formatTime(p.time), checkIns: p.future ? null : p.cumulative })),
    [hourly.data],
  );
  const hours = data.filter((p) => p.label.includes(":00 ")).map((p) => p.label);
  return (
    <Card
      title="Today by Hour"
      icon={BarChart3}
      className="h-full"
      actions={
        <Button asChild variant="link" size="sm" className="gap-1 px-0">
          <Link to={`/attendance/students?date=${date}`}>
            View Details
            <ChevronRight className="h-4 w-4" aria-hidden />
          </Link>
        </Button>
      }
    >
      <AsyncContent query={hourly} skeleton={<ChartSkeleton height="h-64" />} isEmpty={(d) => d.every((p) => p.cumulative === 0)} empty={{ title: "No check-ins yet", icon: Clock }}>
        {() => (
          <AreaTrendChart
            title="Students checked in by time of day"
            data={data}
            xKey="label"
            series={[{ key: "checkIns", label: "Check-ins" }]}
            reference={{ x: formatTime(start), label: `School starts ${formatTime(start).replace(" AM", "")}` }}
            xTicks={hours}
            formatValue={(v) => formatCount(v)}
            height={250}
          />
        )}
      </AsyncContent>
    </Card>
  );
}

/* ── Check-in methods ─────────────────────────────────────────────────── */

const METHOD_ORDER: CheckInMethod[] = ["face", "rfid", "qr", "manual"];

export function CheckInMethodsCard({ date }: { date: string }) {
  const methods = useMethodBreakdown(date);
  const overview = useAttendanceOverview(date);
  return (
    <Card title="Check-in Methods" icon={ScanFace} className="h-full" arrow={{ label: "Open the live monitor", to: "/attendance/live" }}>
      <AsyncContent query={methods} skeleton={<ChartSkeleton height="h-56" />} isEmpty={(m) => m.every((x) => x.count === 0)} empty={{ title: "No check-ins yet", icon: ScanFace }}>
        {(m) => {
          const rows = METHOD_ORDER.map((method) => m.find((x) => x.method === method) ?? { method, count: 0, pct: 0 });
          return (
            <div className="space-y-4">
              <div className="grid items-center gap-4 sm:grid-cols-2">
                <DonutChart
                  bare
                  title="Check-ins by method"
                  data={rows.map((r, i) => ({ label: METHOD_LABEL[r.method], value: r.count, color: seriesColor(i) }))}
                  center={overview.data ? { value: formatPct(overview.data.students.pct), label: "Overall" } : undefined}
                  height={190}
                />
                <ul className="space-y-3">
                  {rows.map((r, i) => (
                    <li key={r.method} className="flex items-center gap-2 text-body">
                      <span aria-hidden className="h-2.5 w-2.5 rounded-pill" style={{ background: seriesColor(i) }} />
                      <span className="flex-1 text-fg">{METHOD_LABEL[r.method]}</span>
                      <span className="font-semibold tabular text-fg">{r.pct}%</span>
                    </li>
                  ))}
                </ul>
              </div>
              {overview.data && (
                <Link
                  to="/attendance/live"
                  className="flex items-center gap-2 rounded-pill bg-attendance-present-soft px-3 py-1.5 text-xs font-medium text-attendance-present hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                >
                  <LiveDot size="xs" tone={overview.data.devices.online < overview.data.devices.total ? "warning" : "success"} />
                  {overview.data.devices.online}/{overview.data.devices.total} devices online
                </Link>
              )}
            </div>
          );
        }}
      </AsyncContent>
    </Card>
  );
}

/* ── Class heatmap ────────────────────────────────────────────────────── */

export function ClassHeatmapCard({ date }: { date: string }) {
  const heat = useClassHeatmap(date);
  return (
    <Card title="Class Heatmap" icon={Grid3x3} className="h-full" arrow={{ label: "Open all classes", to: `/attendance/students?date=${date}` }}>
      <AsyncContent
        query={heat}
        skeleton={<div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{Array.from({ length: 18 }, (_, i) => <Skeleton key={i} className="h-14 rounded-tile" />)}</div>}
        empty={{ title: "No classes to show", icon: Grid3x3 }}
      >
        {(classes) => (
          <ClassHeatmapGrid
            title="Attendance by class today"
            gridClassName="grid-cols-4 sm:grid-cols-6"
            tiles={classes.map((c) => ({
              id: c.sectionId,
              label: c.label,
              name: `${c.className} · Section ${c.section}`,
              pct: c.state === "not-marked" && c.present + c.late === 0 ? null : c.pct,
              to: registerPath(c.classId, c.section, date),
              hint: (
                <span className="block space-y-0.5">
                  <span className="block font-semibold">
                    {c.className} · {c.section} — {formatPct(c.pct)}
                  </span>
                  <span className="block">{c.teacher?.name ?? "No class teacher"}</span>
                  <span className="block">
                    {c.present + c.late}/{c.enrolled} present · {REGISTER_STATE[c.state].label}
                  </span>
                </span>
              ),
            }))}
          />
        )}
      </AsyncContent>
    </Card>
  );
}

/* ── AI insights ──────────────────────────────────────────────────────── */

export function HubInsightsCard({ date }: { date: string }) {
  const navigate = useNavigate();
  const insights = useAttendanceInsights(date);
  const notifyTeachers = useNotifyTeachersFor();
  const notifyParents = useNotifyParents();

  const run = async (i: AIInsight) => {
    const a = i.action;
    if (!a) return;
    const ids = (a.payload?.studentIds ?? "").split(",").filter(Boolean);
    if (a.kind === "notify-teachers") {
      const r = await notifyTeachers.mutateAsync({ studentIds: ids, note: "Students absent 3+ days this week" });
      toast.success(`${r.teachers} class ${r.teachers === 1 ? "teacher" : "teachers"} notified.`, { description: "Follow-ups were added to Alerts." });
      return;
    }
    if (a.kind === "notify-parents") {
      const r = await notifyParents.mutateAsync({ studentIds: ids, reason: a.payload?.reason });
      toast.success(`Note sent to ${r.sent} ${r.sent === 1 ? "parent" : "parents"}.`);
      return;
    }
    if (a.payload?.to) navigate(a.payload.to);
  };

  return (
    <AIInsightCard
      title="AI Insights"
      className="h-full"
      loading={insights.isPending}
      error={insights.isError ? { onRetry: () => void insights.refetch() } : undefined}
      generatedAt={insights.dataUpdatedAt ? new Date(insights.dataUpdatedAt).toISOString() : null}
      items={(insights.data ?? []).map((i) => ({
        id: i.id,
        icon: AI_ICON[i.icon],
        text: i.text,
        actionLabel: i.action?.label,
        doneLabel: i.action?.kind === "navigate" ? undefined : "Sent",
        onAction: i.action
          ? () =>
              run(i).catch((e: unknown) => {
                toast.error(e instanceof Error ? e.message : "Couldn't do that. Please try again.");
                throw e;
              })
          : undefined,
      }))}
    />
  );
}

/* ── Needs attention ──────────────────────────────────────────────────── */

interface AttentionRow {
  key: "unmarkedClasses" | "pendingLeave" | "atRisk" | "offlineDevices";
  label: string;
  icon: LucideIcon;
  tone: string;
  to: (deviceId: string | null) => string;
}

const ATTENTION: AttentionRow[] = [
  { key: "unmarkedClasses", label: "Unmarked Classes", icon: CircleAlert, tone: "text-attendance-absent", to: () => "/attendance/students?state=not-marked" },
  { key: "pendingLeave", label: "Pending Leave Requests", icon: CalendarClock, tone: "text-attendance-late", to: () => "/attendance/leave?status=pending" },
  { key: "atRisk", label: "At-risk Students", icon: UsersRound, tone: "text-attendance-excused", to: () => "/attendance/alerts?tab=at-risk" },
  { key: "offlineDevices", label: "Offline Devices", icon: MonitorSmartphone, tone: "text-fg-muted", to: (id) => (id ? `/attendance/live?device=${id}` : "/attendance/live") },
];

export function NeedsAttentionCard({ date }: { date: string }) {
  const needs = useNeedsAttention(date);
  return (
    <Card title="Needs Attention" icon={Bell} className="h-full" arrow={{ label: "Open alerts", to: "/attendance/alerts" }}>
      <AsyncContent query={needs} skeleton={<ListSkeleton rows={4} />} empty={{ title: "Nothing needs attention", icon: Check }}>
        {(n) => (
          <ul className="divide-y divide-border">
            {ATTENTION.map((row) => (
              <li key={row.key}>
                <Link
                  to={row.to(n.offlineDeviceId)}
                  className="group flex items-center gap-3 rounded-control px-1 py-3 hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                >
                  <row.icon className={cn("h-5 w-5 shrink-0", row.tone)} aria-hidden />
                  <span className="flex-1 text-sm text-fg">{row.label}</span>
                  <span className={cn("text-sm font-semibold tabular", n[row.key] > 0 ? "text-attendance-absent" : "text-fg-muted")}>{n[row.key]}</span>
                  <ChevronRight className="h-4 w-4 text-fg-muted transition-transform duration-fast group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </AsyncContent>
    </Card>
  );
}

/* ── Holiday ──────────────────────────────────────────────────────────── */

export function HolidayNotice({ date, name, onLastSchoolDay }: { date: string; name: string; onLastSchoolDay: () => void }) {
  return (
    <Card className="p-card">
      <EmptyState
        icon={CalendarOff}
        title={`${formatDayLong(date)} is a holiday`}
        description={`${name} — no attendance is taken on this day.`}
        action={
          <Button shape="pill" variant="outline-primary" onClick={onLastSchoolDay}>
            Go to today
          </Button>
        }
      />
    </Card>
  );
}

/* ── Quick actions ────────────────────────────────────────────────────── */

const QUICK: { to: string; icon: LucideIcon; title: string }[] = [
  { to: "/attendance/students", icon: GraduationCap, title: "Student Attendance" },
  { to: "/attendance/teachers", icon: UsersRound, title: "Teacher Attendance" },
  { to: "/attendance/live", icon: Radio, title: "Live Monitor" },
  { to: "/attendance/alerts", icon: Bell, title: "Alerts" },
  { to: "/attendance/leave", icon: CalendarClock, title: "Leave Requests" },
  { to: "/attendance/reports", icon: BarChart3, title: "Reports" },
];

export function QuickActionsCard() {
  return (
    <Card title="Quick Actions" icon={Zap}>
      <nav aria-label="Attendance quick actions" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {QUICK.map((q) => (
          <ModuleActionCard key={q.to} layout="tile" {...q} />
        ))}
      </nav>
    </Card>
  );
}
