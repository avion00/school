import { BookOpen, CalendarDays, History, Sparkles, Trophy, UsersRound, Zap } from "lucide-react";

import { AIInsightCard } from "@/components/ai/AIInsightCard";
import { AI_ICON } from "@/components/ai/aiIcons";
import { LollipopChart } from "@/components/charts/ColumnChart";
import { heatSummary, type HeatCell } from "@/components/charts/heat";
import { HeatmapGrid } from "@/components/charts/HeatmapGrid";
import { RingChart } from "@/components/charts/RingChart";
import { LiveBadge } from "@/components/live/Live";
import { ATTENDANCE_META, formatDayMonth, formatWhen } from "@/components/teachers/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { Card } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { ScheduleTimeline, type ScheduleSlot } from "@/components/ui/ScheduleTimeline";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip, TrendChip } from "@/components/ui/StatusChip";
import { Timeline } from "@/components/ui/Timeline";
import { useAiTeacherSummary } from "@/hooks/teachers/useTeacherAi";
import { useTeacherSchedule } from "@/hooks/teachers/useTeachers";
import { useSchoolNow } from "@/hooks/useSchoolNow";
import { toMinutes } from "@/lib/attendance";
import { isoDay } from "@/lib/dates";
import { formatClock, WEEKDAYS } from "@/lib/teachers";
import { cn } from "@/lib/utils";
import type { TeacherProfile, TimetableSlot } from "@/types/teacher";

const toSlot = (s: TimetableSlot): ScheduleSlot => ({
  id: `p${s.period.number}`,
  label: `P${s.period.number}`,
  time: formatClock(s.period.start),
  title: s.kind === "free" ? "Free" : s.label,
  kind: s.kind,
  detail: s.kind === "substitution" ? "Substitution" : s.kind === "leave" ? (s.coveredBy ? `Cover: ${s.coveredBy}` : "No cover yet") : undefined,
});

/** Today's periods; the current one is highlighted and follows the clock. */
function ScheduleCard({ teacherId }: { teacherId: string }) {
  const now = useSchoolNow(60_000);
  const today = isoDay(now);
  const schedule = useTeacherSchedule(teacherId, today);
  const minute = now.getHours() * 60 + now.getMinutes();
  return (
    <Card title="Today's Schedule" icon={CalendarDays} className="h-full" actions={<LiveBadge />}>
      <AsyncContent
        query={schedule}
        skeleton={<div className="grid grid-cols-6 gap-2 pt-4">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-28 rounded-tile" />)}</div>}
        isEmpty={(s) => s.slots.length === 0}
        empty={{ title: "No classes today", description: "It's the weekly holiday.", icon: CalendarDays }}
      >
        {(s) => {
          // The period running now, by the bell of this date (breaks → none).
          const current = s.slots.find((x) => toMinutes(x.period.start) <= minute && minute < toMinutes(x.period.end));
          return <ScheduleTimeline slots={s.slots.map(toSlot)} currentId={current ? `p${current.period.number}` : null} />;
        }}
      </AsyncContent>
    </Card>
  );
}

/** Profile › Overview (design image 5). */
export function ProfileOverviewTab({ profile }: { profile: TeacherProfile }) {
  const t = profile.teacher;
  const summary = useAiTeacherSummary(t.id);
  const tab = (name: string) => ({ label: `Open ${name}`, to: `/teachers/${t.id}?tab=${name}` });

  const weeks: { id: string; cells: HeatCell[] }[] = [];
  profile.attendanceMonth.days.forEach((d, i) => {
    if (i % 7 === 0) weeks.push({ id: d.date, cells: [] });
    weeks[weeks.length - 1].cells.push({
      key: d.date,
      tone: d.status ? ATTENDANCE_META[d.status].heat : "none",
      label: `${formatDayMonth(d.date)} · ${d.status ? ATTENDANCE_META[d.status].label : "No record"}`,
    });
  });

  return (
    <Stagger className="space-y-grid">
      <div className="grid gap-grid lg:grid-cols-2 2xl:grid-cols-dash-12-10-7">
        <StaggerItem className="lg:col-span-2 2xl:col-span-1">
          <ScheduleCard teacherId={t.id} />
        </StaggerItem>

        <StaggerItem>
          <Card title="Assigned Classes & Subjects" icon={UsersRound} className="h-full" arrow={tab("classes")}>
            {profile.assignments.length === 0 ? (
              <p className="py-6 text-center text-sm text-fg-muted">No classes assigned yet.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {profile.assignments.slice(0, 8).map((a) => (
                  <li key={`${a.sectionId}-${a.subjectId}`} className="flex flex-col gap-1.5 rounded-tile border border-border/60 p-3">
                    <span className="text-sm font-semibold text-fg">{a.sectionShort}</span>
                    <span className="text-xs text-fg-muted">{a.subjectName}</span>
                    {a.isClassTeacher && <StatusChip tone="brand" className="h-5 self-start px-2 text-2xs">Class Teacher</StatusChip>}
                    <AvatarGroup size="xs" maxVisible={2} items={[1, 2].map((n) => ({ id: n, name: `${a.sectionShort} student ${n}` }))} />
                    <span className="mt-auto text-xs text-fg">{a.students} Students</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </StaggerItem>

        <StaggerItem>
          <Card title="Workload" icon={Zap} className="h-full" arrow={tab("timetable")}>
            <div className="flex items-center gap-5">
              <div className="flex flex-col items-center">
                <RingChart
                  value={(profile.workload.used / profile.workload.limit) * 100}
                  showValue
                  size="lg"
                  className="h-28 w-28 text-2xl"
                  tone={profile.workload.used > profile.workload.limit ? "danger" : "brand"}
                  format={() => `${profile.workload.used}/${profile.workload.limit}`}
                  label={`${profile.workload.used} of ${profile.workload.limit} periods a week`}
                />
                <span className="mt-1 text-xs text-fg-muted">periods / week</span>
              </div>
              <ul className="min-w-0 flex-1 space-y-2">
                {profile.workloadByDay.map((d) => (
                  <li key={d.day} className="grid grid-cols-[2rem_minmax(0,1fr)_2rem] items-center gap-2 text-xs">
                    <span className="text-fg-muted">{d.day}</span>
                    <ProgressBar value={d.used} max={d.limit} size="xs" label={`${d.day}: ${d.used} of ${d.limit} periods`} />
                    <span className="text-right tabular text-fg">{d.used}/{d.limit}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Card>
        </StaggerItem>
      </div>

      <div className="grid gap-grid lg:grid-cols-2 2xl:grid-cols-dash-11-10-8">
        <StaggerItem>
          <Card title="Attendance" icon={CalendarDays} className="h-full" arrow={tab("attendance")}>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="shrink-0">
                <p className="text-kpi font-semibold text-fg">{profile.attendanceMonth.pct}%</p>
                <TrendChip value={`${Math.abs(profile.attendanceMonth.delta)}%`} direction={profile.attendanceMonth.delta >= 0 ? "up" : "down"} suffix="vs last month" className="mt-2" />
              </div>
              <HeatmapGrid
                className="min-w-0 flex-1"
                minWidth="min-w-[12rem]"
                title={`${t.fullName}: attendance, last four weeks`}
                columns={[...WEEKDAYS, "Sat"]}
                rows={weeks.map((w) => ({ id: w.id, cells: w.cells, summary: `Week of ${formatDayMonth(w.id)}: ${heatSummary(w.cells)}` }))}
                legend={[
                  { tone: "present", label: "Present" },
                  { tone: "late", label: "Late" },
                  { tone: "absent", label: "Absent" },
                  { tone: "holiday", label: "Holiday" },
                ]}
              />
            </div>
          </Card>
        </StaggerItem>

        <StaggerItem>
          <Card title="Performance" icon={Trophy} className="h-full" arrow={tab("performance")}>
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-kpi font-semibold text-fg">
                  {profile.performance.score.toFixed(1)} <span className="text-2xl text-fg-muted">/ 5</span>
                </p>
                <TrendChip value={Math.abs(profile.performance.delta).toFixed(1)} direction={profile.performance.delta >= 0 ? "up" : "down"} suffix="vs last term" />
              </div>
              <LollipopChart
                className="min-w-0"
                title="Performance by area (percent)"
                data={profile.performance.metrics.map((m) => ({ label: m.label, value: m.value }))}
                max={100}
                activeStyle="dot"
                formatValue={(v) => `${Math.round(v)}%`}
                height={130}
              />
            </div>
          </Card>
        </StaggerItem>

        <StaggerItem className="lg:col-span-2 2xl:col-span-1">
          <AIInsightCard
            title="AI Summary"
            loading={summary.isPending}
            error={summary.isError ? { onRetry: () => void summary.refetch() } : undefined}
            generatedAt={summary.dataUpdatedAt ? new Date(summary.dataUpdatedAt).toISOString() : null}
            items={(summary.data ?? []).map((i) => ({ id: i.id, icon: AI_ICON[i.icon] ?? Sparkles, text: i.text }))}
          />
        </StaggerItem>
      </div>

      <div className="grid gap-grid lg:grid-cols-2">
        <StaggerItem>
          <Card title="Syllabus Progress" icon={BookOpen} className="h-full" arrow={tab("classes")}>
            <ul className="space-y-3">
              {!profile.syllabus.length && <li className="text-sm text-fg-muted">No syllabus entered for these classes.</li>}
              {profile.syllabus.slice(0, 6).map((s) => {
                const behind = s.percent < s.expected - 5;
                return (
                  <li key={`${s.sectionId}-${s.subjectName}`} className="grid grid-cols-[7rem_minmax(0,1fr)_3rem] items-center gap-3 text-sm">
                    <span className="truncate text-fg">{s.sectionShort} {s.subjectName}</span>
                    <ProgressBar value={s.percent} tone={behind ? "warning" : "brand"} label={`${s.sectionShort} ${s.subjectName}: ${s.percent}% done${behind ? `, behind plan (${s.expected}%)` : ""}`} />
                    <span className={cn("text-right tabular", behind ? "font-semibold text-warning" : "text-fg")}>{s.percent}%</span>
                  </li>
                );
              })}
            </ul>
          </Card>
        </StaggerItem>
        <StaggerItem>
          <Card title="Recent Activity" icon={History} className="h-full">
            <Timeline items={profile.activity.map((a) => ({ id: a.id, title: a.message, meta: formatWhen(a.at) }))} />
          </Card>
        </StaggerItem>
      </div>
    </Stagger>
  );
}
