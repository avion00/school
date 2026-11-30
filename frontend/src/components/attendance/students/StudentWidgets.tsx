import { useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, CircleAlert, Clock, LineChart, TriangleAlert, UsersRound } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import type { UseQueryResult } from "@tanstack/react-query";

import { ClassAttendanceCard, ClassAttendanceCardSkeleton, RegisterStateChip } from "@/components/attendance/ClassAttendanceCard";
import { classTitle, formatMonth, formatPct, pctTone, registerPath } from "@/components/attendance/meta";
import { AreaTrendChart } from "@/components/charts/AreaTrendChart";
import { RingChart } from "@/components/charts/RingChart";
import { LiveBadge } from "@/components/live/Live";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { IconButton } from "@/components/ui/icon-button";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ListSkeleton } from "@/components/ui/ListItem";
import { MonthCalendar, type DayTone } from "@/components/ui/MonthCalendar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ChartSkeleton, Skeleton } from "@/components/ui/skeleton";
import { StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { useAttendanceCalendar, useAttendanceTrend, useLowestClasses, useNotifyTeacher } from "@/hooks/attendance/useAttendance";
import { isoDay, parseIsoDay } from "@/lib/dates";
import { formatCount } from "@/lib/format";
import type { ClassAttendanceSummary, StudentAttendanceSummary, TrendRange } from "@/types/attendance";

type SummaryQuery = UseQueryResult<StudentAttendanceSummary | null>;

const KPI_GRID = "grid gap-grid sm:grid-cols-2 xl:grid-cols-4";

/* ── KPIs ─────────────────────────────────────────────────────────────── */

export function StudentKpis({ query, isToday }: { query: SummaryQuery; isToday: boolean }) {
  return (
    <AsyncContent
      query={query}
      skeleton={<div className={KPI_GRID}>{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>}
      isEmpty={(s) => !s || s.classes.length + Object.values(s.stateCounts).reduce((a, b) => a + b, 0) === 0}
      frame={(n) => <Card className="p-card">{n}</Card>}
      empty={{ title: "No attendance to show", description: "Try another date or clear the filters.", icon: UsersRound }}
    >
      {(s) =>
        s && (
          <div className={KPI_GRID}>
            <StaggerItem>
              <KpiCard
                highlighted
                label="Overall"
                headerAside={isToday ? <LiveBadge /> : undefined}
                value={formatPct(s.overall.pct)}
                aside={<RingChart value={s.overall.pct} tone="inverse" thickness={9} className="h-20 w-20" label={`${formatPct(s.overall.pct)} overall attendance`} />}
                trend={{ value: `${Math.abs(s.overall.deltaPct)}%`, direction: s.overall.deltaPct >= 0 ? "up" : "down", suffix: "vs last week" }}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="Present"
                icon={UsersRound}
                value={s.present.value}
                format={formatCount}
                sparkline={s.present.trend}
                sparklineArea
                sparklineTone="present"
                trend={{ value: Math.abs(s.present.delta), direction: s.present.delta >= 0 ? "up" : "down", suffix: "vs yesterday" }}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="Late"
                icon={Clock}
                value={s.late.value}
                sparkline={s.late.trend}
                sparklineArea
                sparklineTone="late"
                trend={{ value: Math.abs(s.late.delta), direction: s.late.delta >= 0 ? "up" : "down", suffix: "vs yesterday", positive: "down" }}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="Absent"
                icon={CircleAlert}
                value={s.absent.value}
                sparkline={s.absent.trend}
                sparklineArea
                sparklineTone="absent"
                footer={
                  <StatusChip tone="absent" className="gap-1.5">
                    <UsersRound className="h-3.5 w-3.5" aria-hidden />
                    Excused {s.absent.excused}
                  </StatusChip>
                }
                arrow={{ label: "Open alerts and follow-ups", to: "/attendance/alerts" }}
              />
            </StaggerItem>
          </div>
        )
      }
    </AsyncContent>
  );
}

/* ── Classes: grid / table / calendar ─────────────────────────────────── */

const GRID = "grid gap-grid sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4";
const FIRST_PAGE = 12;

export function ClassGrid({ classes, date, loading }: { classes: ClassAttendanceSummary[]; date: string; loading: boolean }) {
  const [all, setAll] = useState(false);
  if (loading) return <div className={GRID}>{Array.from({ length: 8 }, (_, i) => <ClassAttendanceCardSkeleton key={i} />)}</div>;
  const shown = all ? classes : classes.slice(0, FIRST_PAGE);
  return (
    <div className="space-y-4">
      <ul className={GRID}>
        {shown.map((c) => (
          <li key={c.sectionId}>
            <ClassAttendanceCard title={classTitle(c)} teacher={c.teacher} pct={c.pct} state={c.state} to={registerPath(c.classId, c.section, date)} />
          </li>
        ))}
      </ul>
      {classes.length > FIRST_PAGE && (
        <div className="flex justify-center">
          <Button variant="outline-primary" shape="pill" onClick={() => setAll((v) => !v)}>
            {all ? "Show fewer" : `Show all ${classes.length} classes`}
          </Button>
        </div>
      )}
    </div>
  );
}

export function ClassTable({ classes, date, loading }: { classes: ClassAttendanceSummary[]; date: string; loading: boolean }) {
  const navigate = useNavigate();
  const columns: DataTableColumn<ClassAttendanceSummary>[] = [
    { key: "class", header: "Class", sortValue: (c) => c.grade * 10 + c.section.charCodeAt(0), render: (c) => <span className="font-medium text-fg">{classTitle(c)}</span> },
    {
      key: "teacher",
      header: "Class teacher",
      hideOnMobile: true,
      render: (c) => (
        <span className="flex items-center gap-2">
          <PersonAvatar name={c.teacher?.name ?? "—"} src={c.teacher?.photoUrl} size="sm" />
          <span className="truncate">{c.teacher?.name ?? "—"}</span>
        </span>
      ),
    },
    { key: "enrolled", header: "Students", align: "right", sortValue: (c) => c.enrolled, render: (c) => <span className="tabular">{c.enrolled}</span> },
    { key: "present", header: "Present", align: "right", sortValue: (c) => c.present + c.late, render: (c) => <span className="tabular">{c.present + c.late}</span> },
    { key: "late", header: "Late", align: "right", hideOnMobile: true, sortValue: (c) => c.late, render: (c) => <span className="tabular">{c.late}</span> },
    { key: "absent", header: "Absent", align: "right", hideOnMobile: true, sortValue: (c) => c.absent + c.excused, render: (c) => <span className="tabular">{c.absent + c.excused}</span> },
    {
      key: "pct",
      header: "Attendance",
      align: "right",
      sortValue: (c) => c.pct,
      render: (c) => <StatusChip tone={pctTone(c.pct)}>{formatPct(c.pct)}</StatusChip>,
    },
    { key: "state", header: "Register", render: (c) => <RegisterStateChip state={c.state} /> },
  ];
  return (
    <DataTable
      columns={columns}
      rows={classes}
      rowKey={(c) => c.sectionId}
      loading={loading}
      skeletonRows={8}
      onRowClick={(c) => navigate(registerPath(c.classId, c.section, date))}
      rowLabel={(c) => `Open the register of ${classTitle(c)}`}
      pageSize={15}
      minWidth="min-w-[40rem]"
      empty={{ title: "No classes match these filters" }}
      caption="Classes today"
    />
  );
}

const CAL_TONE: Record<"present" | "late" | "absent", DayTone> = { present: "present", late: "late", absent: "absent" };

/** Month heatmap of attendance % for the filtered classes. */
export function ClassCalendar({ date, classId, section }: { date: string; classId: string; section: string }) {
  const [month, setMonth] = useState(date.slice(0, 7));
  const cal = useAttendanceCalendar({ month, classId: classId || undefined, sectionId: section || undefined });
  const today = isoDay(new Date());
  const shiftMonth = (n: number) => {
    const d = parseIsoDay(`${month}-01`);
    setMonth(isoDay(new Date(d.getFullYear(), d.getMonth() + n, 1)).slice(0, 7));
  };
  const days = useMemo(
    () =>
      Object.fromEntries(
        (cal.data ?? []).flatMap((d) =>
          d.holiday
            ? [[d.date, { tone: "holiday" as DayTone, label: d.holiday }]]
            : d.pct === null
              ? []
              : [[d.date, { tone: CAL_TONE[pctTone(d.pct)], label: `${formatPct(d.pct)} present` }]],
        ),
      ),
    [cal.data],
  );
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <IconButton icon={ChevronLeft} label="Previous month" variant="outline" size="sm" onClick={() => shiftMonth(-1)} />
        <p className="text-sm font-semibold text-fg" aria-live="polite">
          {formatMonth(`${month}-01`)}
        </p>
        <IconButton icon={ChevronRight} label="Next month" variant="outline" size="sm" onClick={() => shiftMonth(1)} disabled={month >= today.slice(0, 7)} />
      </div>
      {cal.isPending ? (
        <Skeleton className="h-80 w-full" />
      ) : (
        <MonthCalendar
          month={parseIsoDay(`${month}-01`)}
          days={days}
          today={today}
          weekStartsOn={1}
          legend={[
            { tone: "present", label: "≥ 95%" },
            { tone: "late", label: "90–94%" },
            { tone: "absent", label: "< 90%" },
            { tone: "holiday", label: "Holiday / day off" },
          ]}
        />
      )}
    </div>
  );
}

/* ── Trend ────────────────────────────────────────────────────────────── */

const RANGES: { value: TrendRange; label: string }[] = [
  { value: "7d", label: "7D" },
  { value: "30d", label: "30D" },
  { value: "term", label: "Term" },
];

export function TrendCard({ range, onRange, classId, section, fallback }: { range: TrendRange; onRange: (r: TrendRange) => void; classId: string; section: string; fallback: ClassAttendanceSummary | null }) {
  // Compare with the filtered class, or with today's lowest class when no class is chosen.
  const cls = classId || fallback?.classId || "";
  const sec = classId ? section : (fallback?.section ?? "");
  const trend = useAttendanceTrend({ range, classId: cls || undefined, sectionId: sec || undefined });
  const selectedLabel = classId ? `Class ${classId.slice(1)}${section ? section : ""}` : fallback ? `Class ${fallback.label}` : "Selected class";
  const data = useMemo(() => (trend.data ?? []).map((p) => ({ label: p.label, overall: p.overall, selected: p.selected, off: p.off })), [trend.data]);
  return (
    <Card
      title="Attendance Trend"
      icon={LineChart}
      className="h-full"
      actions={<SegmentedControl options={RANGES} value={range} onChange={onRange} ariaLabel="Trend range" size="sm" variant="pills" />}
    >
      <AsyncContent query={trend} skeleton={<ChartSkeleton height="h-64" />} empty={{ title: "No trend yet", icon: LineChart }}>
        {() => (
          <AreaTrendChart
            title={`Attendance over time: overall and ${selectedLabel}`}
            data={data}
            xKey="label"
            series={[
              { key: "overall", label: "Overall" },
              { key: "selected", label: selectedLabel },
            ]}
            bandKey="off"
            yDomain={[0, 100]}
            yTicks={[0, 25, 50, 75, 100]}
            formatValue={(v) => `${Math.round(v)}%`}
            dots={range !== "term"}
            fill={false}
            height={250}
          />
        )}
      </AsyncContent>
    </Card>
  );
}

/* ── Lowest today ─────────────────────────────────────────────────────── */

export function LowestCard({ date }: { date: string }) {
  const lowest = useLowestClasses(date);
  const notify = useNotifyTeacher();
  const [sent, setSent] = useState<Set<string>>(new Set());
  const send = (c: ClassAttendanceSummary) =>
    notify.mutate(
      { sectionId: c.sectionId, note: `Class ${c.label} at ${formatPct(c.pct)} today` },
      {
        onSuccess: (r) => {
          setSent((s) => new Set(s).add(c.sectionId));
          toast.success(`${r?.teacher ?? "The class teacher"} was notified.`, { description: "The follow-up is in Alerts." });
        },
        onError: () => toast.error("Couldn't notify the teacher."),
      },
    );
  return (
    <Card title="Lowest Attendance Today" icon={TriangleAlert} className="h-full" arrow={{ label: "Open alerts", to: "/attendance/alerts" }}>
      <AsyncContent query={lowest} skeleton={<ListSkeleton rows={5} />} empty={{ title: "Every class is marked and on track", icon: Check }}>
        {(rows) => (
          <ol className="space-y-1">
            {rows.map((c, i) => {
              const done = sent.has(c.sectionId);
              return (
                <li key={c.sectionId} className="flex items-center gap-3 py-1.5">
                  <span className="w-5 text-body tabular text-fg-muted">{i + 1}.</span>
                  <PersonAvatar name={c.teacher?.name ?? c.label} src={c.teacher?.photoUrl} size="sm" />
                  <span className="flex-1 truncate text-sm text-fg">{classTitle(c)}</span>
                  <StatusChip tone={pctTone(c.pct)} className="w-16 justify-center">
                    {formatPct(c.pct, 0)}
                  </StatusChip>
                  <Button permission="attendance.create"
                    variant="outline"
                    size="xs"
                    shape="pill"
                    disabled={done}
                    loading={notify.isPending && notify.variables?.sectionId === c.sectionId}
                    onClick={() => send(c)}
                    aria-label={done ? `${classTitle(c)} teacher notified` : `Notify the ${classTitle(c)} teacher`}
                  >
                    {done ? (
                      <>
                        <Check aria-hidden />
                        Notified
                      </>
                    ) : (
                      "Notify teacher"
                    )}
                  </Button>
                </li>
              );
            })}
          </ol>
        )}
      </AsyncContent>
    </Card>
  );
}

