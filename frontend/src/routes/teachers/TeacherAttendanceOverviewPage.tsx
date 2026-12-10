import { useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Activity, BellRing, CalendarDays, Download, PenLine, PieChart } from "lucide-react";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";

import { AIInsightCard } from "@/components/ai/AIInsightCard";
import { AI_ICON } from "@/components/ai/aiIcons";
import { DonutChart } from "@/components/charts/DonutChart";
import { heatSummary } from "@/components/charts/heat";
import { HeatmapGrid } from "@/components/charts/HeatmapGrid";
import { RingChart } from "@/components/charts/RingChart";
import { seriesColor } from "@/components/charts/series";
import { PageHeader } from "@/components/layout/PageHeader";
import { CountdownRing } from "@/components/live/CountdownRing";
import { LiveBadge } from "@/components/live/Live";
import { MarkManuallyDialog } from "@/components/teachers/attendance/MarkManuallyDialog";
import { ATTENDANCE_META, formatDayMonth, METHOD_LABEL } from "@/components/teachers/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { DatePicker } from "@/components/ui/DateInput";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { MethodChip } from "@/components/ui/MethodChip";
import { ChartSkeleton, Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { useAiInsights } from "@/hooks/teachers/useTeacherAi";
import { useLiveCheckins, useSendAttendanceReminder, useTeacherAttendance } from "@/hooks/teachers/useTeachers";
import { useNow } from "@/hooks/useNow";
import { useUrlState } from "@/hooks/useUrlState";
import { downloadCsv } from "@/lib/csv";
import { isoDay } from "@/lib/dates";
import { formatClock } from "@/lib/teachers";
import type { LiveCheckin } from "@/types/teacher";
import { schoolSlug } from "@/services/branding";
import { formatCount, formatDate } from "@/lib/format";

const QR_CYCLE_S = 30;
const HEAT_ROWS = 8;

const pct = (n: number, total: number) => `${Math.round((n / Math.max(1, total)) * 100)}% of staff`;
const caption = (text: string, tone?: string) => <span className={tone ?? "text-body text-fg-muted"}>{text}</span>;

const COLUMNS: DataTableColumn<LiveCheckin>[] = [
  {
    key: "teacher", header: "Teacher",
    render: (r) => (
      <span className="flex items-center gap-3">
        <PersonAvatar name={r.name} src={r.photoUrl} size="sm" />
        <span className="font-medium text-fg">{r.name}</span>
      </span>
    ),
  },
  { key: "in", header: "Check-in Time", render: (r) => <span className="tabular">{formatClock(r.checkIn)}</span> },
  { key: "method", header: "Method", showFrom: 520, render: (r) => <MethodChip method={r.method} /> },
  {
    key: "status", header: "Status",
    render: (r) => (r.status === "late" ? <StatusChip tone="warning" dot>Late +{r.lateMinutes} min</StatusChip> : <StatusChip tone="success" dot>On Time</StatusChip>),
  },
  { key: "out", header: "Check-out", hideOnMobile: true, showFrom: 720, render: (r) => (r.checkOut ? <span className="tabular">{formatClock(r.checkOut)}</span> : <span className="text-fg-muted">—</span>) },
  { key: "hours", header: "Hours", hideOnMobile: true, showFrom: 640, render: (r) => (r.hours === null ? <span className="text-fg-muted">—</span> : <span className="tabular">{r.hours}h</span>) },
];

/** Today's rotating check-in QR: a new code every 30 seconds. */
function CheckinQr({ date }: { date: string }) {
  const now = useNow(1000);
  const cycle = Math.floor(now.getTime() / (QR_CYCLE_S * 1000));
  const left = QR_CYCLE_S - ((now.getTime() / 1000) % QR_CYCLE_S);
  return (
    <div className="flex items-center gap-4 rounded-tile bg-primary-soft p-4">
      <div className="rounded-control bg-surface p-2">
        <QRCodeSVG value={`${schoolSlug()}:checkin:${date}:${cycle}`} size={76} bgColor="transparent" fgColor="currentColor" className="text-fg" title="Today's check-in QR code" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-fg">Today's check-in QR</p>
        <p className="text-xs text-fg-muted">Auto-refreshes every {QR_CYCLE_S}s</p>
      </div>
      <CountdownRing secondsLeft={left} total={QR_CYCLE_S} cycleKey={cycle} label="New code in" />
    </div>
  );
}

/**
 * Teachers › Attendance (design image 7). Also opened from Attendance ›
 * Teachers (same page); the breadcrumbs follow the section it was opened from.
 */
export function TeacherAttendanceOverviewPage() {
  const { pathname } = useLocation();
  const fromAttendance = pathname.startsWith("/attendance");
  const today = isoDay(new Date());
  const [state, update] = useUrlState({ date: today });
  const date = /^\d{4}-\d{2}-\d{2}$/.test(state.date) && state.date <= today ? state.date : today;
  const isToday = date === today;
  const attendance = useTeacherAttendance({ date, month: date.slice(0, 7) }, { live: isToday });
  const checkins = useLiveCheckins(date, { live: isToday });
  const insights = useAiInsights({ kind: "attendance" });
  const remind = useSendAttendanceReminder();
  const [marking, setMarking] = useState<{ teacherId?: string } | null>(null);
  const [allRows, setAllRows] = useState(false);

  const summary = attendance.data?.summary;
  const heat = useMemo(() => attendance.data?.heatmap ?? [], [attendance.data]);
  const teachersForDialog = useMemo(() => heat.map((r) => ({ id: r.teacherId, name: r.name })).sort((a, b) => a.name.localeCompare(b.name)), [heat]);
  const [y, m] = date.split("-").map(Number);
  const days = new Date(y, m, 0).getDate();

  const sendReminders = () => {
    const ids = (summary?.pending ?? []).filter((p) => !p.reminded).map((p) => p.id);
    if (!ids.length) {
      toast.info("Everyone waiting has already been reminded.");
      return;
    }
    remind.mutate(
      { teacherIds: ids, date },
      { onSuccess: (n) => toast.success(`Reminder sent to ${n} ${n === 1 ? "teacher" : "teachers"}.`), onError: () => toast.error("Couldn't send reminders.") },
    );
  };

  const exportCsv = () => {
    const rows = checkins.data ?? [];
    downloadCsv(`teacher-attendance-${date}`, ["Teacher", "Check-in", "Method", "Status", "Late (min)", "Check-out", "Hours"], rows.map((r) => [r.name, r.checkIn, METHOD_LABEL[r.method], r.status === "late" ? "Late" : "On time", r.lateMinutes || "", r.checkOut ?? "", r.hours ?? ""]));
    toast.success(`${rows.length} check-ins exported.`);
  };

  const methods = (summary?.methods ?? []).filter((x) => x.count > 0);
  const methodTotal = methods.reduce((n, x) => n + x.count, 0);
  const topMethod = [...methods].sort((a, b) => b.count - a.count)[0];

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={fromAttendance ? [{ label: "Attendance", to: "/attendance" }, { label: "Teachers" }] : [{ label: "Teachers", to: "/teachers" }, { label: "Attendance" }]}
        title="Teacher Attendance"
        description="Recorded automatically by QR, biometric and app check-in."
        actions={
          <>
            <DatePicker label="Attendance date" value={date} max={today} onChange={(d) => update({ date: d })} className="w-52" />
            <Button permission="teachers.export" variant="outline" size="lg" shape="pill" onClick={exportCsv}>
              <Download aria-hidden />
              Export
            </Button>
            <Button permission="teachers.edit" size="lg" shape="pill" onClick={() => setMarking({})}>
              <PenLine aria-hidden />
              Mark Manually
            </Button>
          </>
        }
      />

      <Stagger className="space-y-grid">
        <AsyncContent
          query={attendance}
          skeleton={<div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>}
          isEmpty={(a) => a.summary.total === 0}
          frame={(n) => <Card className="p-card">{n}</Card>}
          empty={{ title: "No attendance for this day", icon: CalendarDays }}
        >
          {(a) => (
            <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
              <StaggerItem>
                <KpiCard
                  highlighted
                  label="Present"
                  value={a.summary.present}
                  format={formatCount}
                  unit={`/ ${formatCount(a.summary.total)}`}
                  aside={<RingChart value={(a.summary.present / Math.max(1, a.summary.total)) * 100} tone="inverse" label={`${a.summary.present} of ${a.summary.total} present`} className="h-14 w-14" />}
                  headerAside={isToday ? <LiveBadge /> : undefined}
                  footer={caption(pct(a.summary.present, a.summary.total), "text-body text-primary-foreground/80")}
                />
              </StaggerItem>
              <StaggerItem>
                <KpiCard
                  label="Late"
                  value={a.summary.late}
                  format={formatCount}
                  footer={caption(a.summary.late ? `${pct(a.summary.late, a.summary.total)} · after the bell` : "Everyone on time", a.summary.late ? "text-body text-warning" : undefined)}
                />
              </StaggerItem>
              <StaggerItem>
                <KpiCard
                  label="On Leave"
                  value={a.summary.onLeave}
                  format={formatCount}
                  footer={caption(a.summary.onLeave ? pct(a.summary.onLeave, a.summary.total) : "No one on leave")}
                  arrow={{ label: "Open leave and substitution", to: "/teachers/leave" }}
                />
              </StaggerItem>
              <StaggerItem>
                <KpiCard
                  label="Not Checked-in"
                  value={a.summary.notCheckedIn}
                  format={formatCount}
                  footer={
                    <div className="flex items-center justify-between gap-3">
                      {caption(a.summary.notCheckedIn ? pct(a.summary.notCheckedIn, a.summary.total) : "Everyone has checked in", a.summary.notCheckedIn ? "text-body text-danger" : undefined)}
                      {isToday && a.summary.notCheckedIn > 0 && (
                        <Button permission="teachers.edit" variant="outline" size="xs" shape="pill" loading={remind.isPending} onClick={sendReminders} disabled={a.summary.pending.every((p) => p.reminded)}>
                          <BellRing aria-hidden />
                          {a.summary.pending.every((p) => p.reminded) ? "Reminded" : "Remind"}
                        </Button>
                      )}
                    </div>
                  }
                />
              </StaggerItem>
            </div>
          )}
        </AsyncContent>

        <div className="grid gap-grid xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
          <StaggerItem className="min-w-0">
            <Card title="Live Check-ins" icon={Activity} className="h-full" actions={isToday ? <LiveBadge /> : <StatusChip>{formatDayMonth(date)}</StatusChip>}>
              <div aria-live="polite">
                <DataTable
                  caption={`Check-ins on ${formatDayMonth(date)}`}
                  columns={COLUMNS}
                  rows={checkins.data ?? []}
                  rowKey={(r) => r.id}
                  loading={checkins.isPending}
                  error={checkins.isError && !checkins.data ? { onRetry: () => void checkins.refetch() } : undefined}
                  pageSize={6}
                  empty={{ title: "No check-ins yet", description: "They appear here the moment a teacher scans in.", icon: Activity }}
                />
              </div>
            </Card>
          </StaggerItem>

          <StaggerItem className="min-w-0">
            <Card title="Check-in Methods" icon={PieChart} className="h-full">
              <AsyncContent query={attendance} skeleton={<ChartSkeleton height="h-48" />} isEmpty={() => methodTotal === 0} empty={{ title: "No check-ins yet", icon: PieChart }}>
                {() => (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center gap-4">
                      <div className="w-40 shrink-0">
                        <DonutChart
                          bare
                          height={160}
                          title="Check-in methods"
                          data={methods.map((x, i) => ({ label: METHOD_LABEL[x.method], value: x.count, color: seriesColor(i) }))}
                          center={topMethod ? { value: `${Math.round((topMethod.count / methodTotal) * 100)}%`, label: METHOD_LABEL[topMethod.method] } : undefined}
                        />
                      </div>
                      <ul className="min-w-0 flex-1 space-y-2">
                        {methods.map((x, i) => (
                          <li key={x.method} className="flex items-center gap-2 text-sm">
                            <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-pill" style={{ background: seriesColor(i) }} />
                            <span className="flex-1 text-fg">{METHOD_LABEL[x.method]}</span>
                            <span className="font-semibold tabular text-fg">{Math.round((x.count / methodTotal) * 100)}%</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    {isToday && <CheckinQr date={date} />}
                  </div>
                )}
              </AsyncContent>
            </Card>
          </StaggerItem>
        </div>

        <div className="grid gap-grid xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
          <StaggerItem className="min-w-0">
            <Card
              id="heatmap"
              title="Monthly Attendance Heatmap"
              icon={CalendarDays}
              subtitle={formatDate(new Date(y, m - 1, 1), { style: "monthYearLong" })}
              className="h-full scroll-mt-6"
              actions={
                heat.length > HEAT_ROWS ? (
                  <Button variant="link" size="sm" onClick={() => setAllRows((v) => !v)}>
                    {allRows ? "Show fewer" : `Show all ${heat.length}`}
                  </Button>
                ) : undefined
              }
            >
              <AsyncContent query={attendance} skeleton={<Skeleton className="h-56 w-full rounded-tile" />} isEmpty={(a) => a.heatmap.length === 0} empty={{ title: "No records this month", icon: CalendarDays }}>
                {(a) => (
                  <HeatmapGrid
                    title="Teacher attendance this month"
                    columns={Array.from({ length: days }, (_, i) => ([1, 5, 10, 15, 20, 25, 30].includes(i + 1) ? String(i + 1) : ""))}
                    rows={(allRows ? a.heatmap : a.heatmap.slice(0, HEAT_ROWS)).map((r) => {
                      const cells = r.days.map((d) => ({
                        key: d.date,
                        tone: d.status ? ATTENDANCE_META[d.status].heat : ("none" as const),
                        label: `${formatDayMonth(d.date)} · ${d.status ? ATTENDANCE_META[d.status].label : "No record"}`,
                      }));
                      return {
                        id: r.teacherId,
                        label: (
                          <span className="flex items-center gap-2">
                            <PersonAvatar name={r.name} src={r.photoUrl} size="xs" />
                            <span className="truncate">{r.name}</span>
                          </span>
                        ),
                        cells,
                        summary: `${r.name}: ${heatSummary(cells)}`,
                      };
                    })}
                    minWidth="min-w-[30rem]"
                    labelWidth="minmax(8.5rem, 11rem)"
                  />
                )}
              </AsyncContent>
            </Card>
          </StaggerItem>

          <StaggerItem className="min-w-0">
            <AIInsightCard
              title="Attendance Insights"
              loading={insights.isPending}
              error={insights.isError ? { onRetry: () => void insights.refetch() } : undefined}
              generatedAt={insights.dataUpdatedAt ? new Date(insights.dataUpdatedAt).toISOString() : null}
              items={(insights.data ?? []).map((i) => ({
                id: i.id,
                icon: AI_ICON[i.icon],
                leading: i.personName ? <PersonAvatar name={i.personName} src={i.personPhotoUrl} size="sm" /> : undefined,
                text: i.text,
                actionLabel: i.action?.label,
                doneLabel: i.action?.kind === "send-note" ? "Sent" : "Done",
                onAction: i.action
                  ? () => {
                      if (i.action?.kind === "send-note") toast.success(`Note sent to ${i.action.payload?.teacherName ?? "the teacher"}.`);
                      else document.getElementById("heatmap")?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }
                  : undefined,
              }))}
            />
          </StaggerItem>
        </div>
      </Stagger>

      <MarkManuallyDialog open={Boolean(marking)} onOpenChange={(o) => !o && setMarking(null)} date={date} teachers={teachersForDialog} defaultTeacherId={marking?.teacherId ?? summary?.pending[0]?.id} />
    </div>
  );
}
