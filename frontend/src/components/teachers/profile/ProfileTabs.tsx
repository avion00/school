import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, ClipboardList, FileText, MessageSquareQuote, Plane, Trophy } from "lucide-react";

import { RadarChart } from "@/components/charts/RadarChart";
import { ATTENDANCE_META, LEAVE_STATUS, LEAVE_TYPE, METHOD_LABEL, formatDay, formatLeaveRange } from "@/components/teachers/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Card } from "@/components/ui/card";
import { ClassChip } from "@/components/ui/ClassChip";
import { DataTable, TableSkeleton, type DataTableColumn } from "@/components/ui/DataTable";
import { FeedbackCard } from "@/components/ui/FeedbackCard";
import { FileCard } from "@/components/ui/FileCard";
import { IconButton } from "@/components/ui/icon-button";
import { MonthCalendar, type DayTone } from "@/components/ui/MonthCalendar";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ChartSkeleton, Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import {
  useLeaveRequests,
  useTeacherAttendance,
  useTeacherLeaveBalance,
  useTeacherPerformance,
  useTeacherTimetable,
} from "@/hooks/teachers/useTeachers";
import { useSchoolNow } from "@/hooks/useSchoolNow";
import { formatClock, weekdayOf } from "@/lib/teachers";
import { samplePdfBlob } from "@/lib/samplePdf";
import { cn } from "@/lib/utils";
import type { AttendanceStatus, Evaluation, LeaveRequest, SubjectAssignment, TeacherAttendance, TeacherProfile, Term } from "@/types/teacher";
import { formatDate } from "@/lib/format";
import { termName } from "@/lib/settings/academicYear";

/* ── Classes & Subjects ───────────────────────────────────────────────── */

type ClassRow = SubjectAssignment & { percent: number | null; expected: number | null };

const CLASS_COLUMNS: DataTableColumn<ClassRow>[] = [
  { key: "class", header: "Class", render: (r) => <ClassChip label={r.sectionShort} /> },
  { key: "subject", header: "Subject", render: (r) => <span className="font-medium text-fg">{r.subjectName}</span> },
  { key: "periods", header: "Periods / week", align: "center", render: (r) => <span className="tabular">{r.periodsPerWeek}</span> },
  { key: "students", header: "Students", align: "center", hideOnMobile: true, render: (r) => <span className="tabular">{r.students}</span> },
  { key: "role", header: "Role", render: (r) => (r.isClassTeacher ? <StatusChip tone="brand">Class Teacher</StatusChip> : <span className="text-fg-muted">Subject teacher</span>) },
  {
    key: "syllabus", header: "Syllabus", width: "w-56",
    render: (r) =>
      r.percent === null ? "—" : (
        <ProgressBar value={r.percent} showValue size="xs" tone={r.expected !== null && r.percent < r.expected - 5 ? "warning" : "brand"} label={`${r.sectionShort} syllabus ${r.percent}%`} />
      ),
  },
];

export function ProfileClassesTab({ profile }: { profile: TeacherProfile }) {
  const rows: ClassRow[] = profile.assignments.map((a) => {
    const s = profile.syllabus.find((x) => x.sectionId === a.sectionId && x.subjectId === a.subjectId);
    return { ...a, percent: s?.percent ?? null, expected: s?.expected ?? null };
  });
  return (
    <Card title="Classes & Subjects" icon={ClipboardList} subtitle={`${rows.length} classes · ${profile.workload.used} periods/week incl. duties`}>
      <DataTable caption="Classes and subjects" columns={CLASS_COLUMNS} rows={rows} rowKey={(r) => `${r.sectionId}-${r.subjectId}`} empty={{ title: "No classes assigned yet", icon: ClipboardList }} />
    </Card>
  );
}

/* ── Timetable ────────────────────────────────────────────────────────── */

/** The day with the most periods sets the columns. */
const widest = <T,>(days: { slots: T[] }[]): T[] => days.reduce<T[]>((best, d) => (d.slots.length > best.length ? d.slots : best), []);

export function ProfileTimetableTab({ profile }: { profile: TeacherProfile }) {
  const timetable = useTeacherTimetable(profile.teacher.id);
  const today = weekdayOf(useSchoolNow());
  return (
    <Card title="Weekly Timetable" icon={CalendarDays}>
      <AsyncContent query={timetable} skeleton={<TableSkeleton rows={6} />} empty={{ title: "No timetable yet", icon: CalendarDays }}>
        {(tt) => (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] border-separate border-spacing-1.5 text-center text-xs">
              <caption className="sr-only">Weekly timetable for {profile.teacher.fullName}</caption>
              <thead>
                <tr>
                  <th scope="col" className="w-16" />
                  {widest(tt.days).map((s) => (
                    <th key={s.period.number} scope="col" className="pb-1 font-medium text-fg-muted">
                      <span className="block text-sm text-fg">P{s.period.number}</span>
                      {formatClock(s.period.start)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tt.days.map((d, i) => (
                  <tr key={d.day}>
                    <th scope="row" className={cn("rounded-control text-left text-sm font-medium", i === today ? "text-primary" : "text-fg")}>
                      {d.day}
                    </th>
                    {d.slots.map((s) => (
                      <td
                        key={s.period.number}
                        className={cn(
                          "h-14 rounded-control px-2 font-medium",
                          s.kind === "free" ? "bg-hatch text-fg-muted" : "bg-primary-soft text-fg",
                          i === today && s.kind !== "free" && "ring-2 ring-primary/40",
                        )}
                      >
                        {s.kind === "free" ? <span className="sr-only">Free</span> : s.label}
                      </td>
                    ))}
                    {/* Short days (Friday) end early. */}
                    {Array.from({ length: widest(tt.days).length - d.slots.length }, (_, k) => (
                      <td key={`end-${k}`} className="h-14" aria-label="No class" />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AsyncContent>
    </Card>
  );
}

/* ── Attendance ───────────────────────────────────────────────────────── */

const DAY_TONE: Record<AttendanceStatus, DayTone> = { present: "success", late: "warning", absent: "danger", leave: "info", holiday: "muted" };

const RECORD_COLUMNS: DataTableColumn<TeacherAttendance>[] = [
  { key: "date", header: "Date", render: (r) => formatDay(r.date) },
  { key: "status", header: "Status", render: (r) => <StatusChip tone={ATTENDANCE_META[r.status].tone} dot>{ATTENDANCE_META[r.status].label}{r.lateMinutes ? ` +${r.lateMinutes} min` : ""}</StatusChip> },
  { key: "in", header: "Check-in", render: (r) => (r.checkIn ? formatClock(r.checkIn) : "—") },
  { key: "out", header: "Check-out", hideOnMobile: true, render: (r) => (r.checkOut ? formatClock(r.checkOut) : "—") },
  { key: "method", header: "Method", hideOnMobile: true, render: (r) => (r.method ? METHOD_LABEL[r.method] : "—") },
];

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

export function ProfileAttendanceTab({ profile }: { profile: TeacherProfile }) {
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const key = monthKey(month);
  const attendance = useTeacherAttendance({ teacherId: profile.teacher.id, month: key });
  const isCurrent = key === monthKey(new Date());
  const shiftMonth = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));
  const monthLabel = formatDate(month, { style: "monthYearLong" });

  return (
    <Stagger className="grid gap-grid xl:grid-cols-dash-1-2">
      <StaggerItem>
        <Card
          title="Attendance Calendar"
          icon={CalendarDays}
          subtitle={monthLabel}
          className="h-full"
          actions={
            <>
              <IconButton icon={ChevronLeft} label="Previous month" size="sm" variant="outline" onClick={() => shiftMonth(-1)} />
              <IconButton icon={ChevronRight} label="Next month" size="sm" variant="outline" disabled={isCurrent} onClick={() => shiftMonth(1)} />
            </>
          }
        >
          <AsyncContent query={attendance} skeleton={<Skeleton className="aspect-square w-full rounded-tile" />}>
            {(a) => {
              const counts = (s: AttendanceStatus) => a.records.filter((r) => r.status === s).length;
              return (
                <div className="space-y-4">
                  <dl className="grid grid-cols-4 gap-2 text-center">
                    {(["present", "late", "absent", "leave"] as const).map((s) => (
                      <div key={s} className="rounded-tile bg-surface-muted px-2 py-2">
                        <dt className="text-2xs text-fg-muted">{ATTENDANCE_META[s].label}</dt>
                        <dd className="text-lg font-semibold tabular text-fg">{counts(s)}</dd>
                      </div>
                    ))}
                  </dl>
                  <MonthCalendar
                    month={month}
                    days={Object.fromEntries(a.records.map((r) => [r.date, { tone: DAY_TONE[r.status], label: ATTENDANCE_META[r.status].label }]))}
                    legend={(["present", "late", "absent", "leave"] as const).map((s) => ({ tone: DAY_TONE[s], label: ATTENDANCE_META[s].label }))}
                  />
                </div>
              );
            }}
          </AsyncContent>
        </Card>
      </StaggerItem>
      <StaggerItem>
        <Card title="Records" icon={ClipboardList} subtitle={monthLabel} className="h-full">
          <DataTable
            caption={`Attendance records, ${monthLabel}`}
            columns={RECORD_COLUMNS}
            rows={attendance.data?.records ?? []}
            rowKey={(r) => r.id}
            loading={attendance.isPending}
            dimmed={attendance.isPlaceholderData}
            error={attendance.isError && !attendance.data ? { onRetry: () => void attendance.refetch() } : undefined}
            pageSize={10}
            empty={{ title: "No records this month", icon: CalendarDays }}
          />
        </Card>
      </StaggerItem>
    </Stagger>
  );
}

/* ── Performance ──────────────────────────────────────────────────────── */

// Term names follow Settings › Academic Year.
const TERMS = [
  { value: "term1" as const, get label() { return termName(0); } },
  { value: "term2" as const, get label() { return termName(1); } },
  { value: "year" as const, label: "Year" },
];

const axes = (e: Evaluation) => [
  { axis: "Results", value: e.scores.results },
  { axis: "Attendance", value: e.scores.attendance },
  { axis: "Syllabus", value: e.scores.syllabus },
  { axis: "Feedback", value: Math.round(e.scores.feedback * 20) },
  { axis: "Punctuality", value: e.scores.punctuality },
  { axis: "Activities", value: e.scores.activities },
];

const TERM_COLUMNS: DataTableColumn<Evaluation>[] = [
  { key: "term", header: "Term", render: (e) => <span className="font-medium">{TERMS.find((t) => t.value === e.term)?.label}</span> },
  { key: "overall", header: "Overall", render: (e) => <span className="tabular font-semibold">{e.overall.toFixed(1)} / 5</span> },
  { key: "grade", header: "Grade", render: (e) => <StatusChip tone={e.grade.startsWith("A") ? "success" : e.grade.startsWith("B") ? "warning" : "danger"} appearance="outline">{e.grade}</StatusChip> },
  { key: "results", header: "Results", hideOnMobile: true, render: (e) => `${e.scores.results}%` },
  { key: "attendance", header: "Attendance", hideOnMobile: true, render: (e) => `${e.scores.attendance}%` },
  { key: "syllabus", header: "Syllabus", hideOnMobile: true, render: (e) => `${e.scores.syllabus}%` },
];

export function ProfilePerformanceTab({ profile }: { profile: TeacherProfile }) {
  const [term, setTerm] = useState<Term>("term1");
  const perf = useTeacherPerformance(profile.teacher.id);
  return (
    <AsyncContent query={perf} skeleton={<ChartSkeleton height="h-72" />} frame={(n) => <Card className="p-card">{n}</Card>}>
      {(p) => {
        const current = p.terms[term];
        const previous = term === "term2" ? p.terms.term1 : undefined;
        return (
          <Stagger className="space-y-grid">
            <div className="grid gap-grid xl:grid-cols-dash-1-2">
              <StaggerItem>
                <Card
                  title="Scores"
                  icon={Trophy}
                  className="h-full"
                  actions={<SegmentedControl options={TERMS} value={term} onChange={setTerm} size="sm" ariaLabel="Term" />}
                >
                  <RadarChart
                    title={`${profile.teacher.fullName}: score breakdown`}
                    data={axes(current).map((a, i) => ({ ...a, compare: previous ? axes(previous)[i].value : undefined }))}
                    compareLabel="Term 1"
                  />
                  <p className="text-center text-sm text-fg">
                    Overall <span className="font-semibold">{current.overall.toFixed(1)} / 5</span> · Grade {current.grade}
                  </p>
                  <p className="mt-2 rounded-tile bg-ai-light px-3 py-2 text-xs text-fg">{current.note}</p>
                </Card>
              </StaggerItem>
              <StaggerItem>
                <Card title="Term History" icon={Trophy} className="h-full">
                  <DataTable empty={{ title: "No evaluations yet", description: "Performance appears after the first evaluation." }} caption="Performance by term" columns={TERM_COLUMNS} rows={[p.terms.term1, p.terms.term2, p.terms.year]} rowKey={(e) => e.term} />
                </Card>
              </StaggerItem>
            </div>
            <StaggerItem>
              <Card title="Feedback" icon={MessageSquareQuote}>
                {p.feedback.length === 0 ? (
                  <p className="py-6 text-center text-sm text-fg-muted">No feedback yet.</p>
                ) : (
                  <div className="grid gap-grid md:grid-cols-2 xl:grid-cols-3">
                    {p.feedback.map((f) => (
                      <FeedbackCard key={f.id} author={f.author} role={f.authorRole} rating={f.rating} text={f.text} seed={f.photoSeed} />
                    ))}
                  </div>
                )}
              </Card>
            </StaggerItem>
          </Stagger>
        );
      }}
    </AsyncContent>
  );
}

/* ── Leave ────────────────────────────────────────────────────────────── */

const LEAVE_COLUMNS: DataTableColumn<LeaveRequest>[] = [
  { key: "type", header: "Type", render: (l) => <StatusChip tone={LEAVE_TYPE[l.type].tone}>{LEAVE_TYPE[l.type].label}</StatusChip> },
  { key: "dates", header: "Dates", render: (l) => formatLeaveRange(l.from, l.to, l.days) },
  { key: "reason", header: "Reason", hideOnMobile: true, render: (l) => <span className="text-fg-muted">{l.reason}</span> },
  { key: "status", header: "Status", render: (l) => <StatusChip tone={LEAVE_STATUS[l.status].tone} dot>{LEAVE_STATUS[l.status].label}</StatusChip> },
];

export function ProfileLeaveTab({ profile }: { profile: TeacherProfile }) {
  const balance = useTeacherLeaveBalance(profile.teacher.id);
  const filter = useMemo(() => ({ teacherId: profile.teacher.id }), [profile.teacher.id]);
  const history = useLeaveRequests(filter);
  return (
    <Stagger className="space-y-grid">
      <AsyncContent
        query={balance}
        skeleton={<div className="grid gap-grid sm:grid-cols-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-28 rounded-card" />)}</div>}
      >
        {(b) => (
          <div className="grid gap-grid sm:grid-cols-3">
            {([["Sick leave", b.sick], ["Casual leave", b.casual], ["Annual leave", b.annual]] as const).map(([label, v]) => (
              <StaggerItem key={label}>
                <Card className="p-card">
                  <p className="text-sm text-fg-muted">{label}</p>
                  <p className="mt-1 text-2xl font-semibold text-fg">
                    {v.total - v.used} <span className="text-sm font-normal text-fg-muted">of {v.total} days left</span>
                  </p>
                  <ProgressBar className="mt-3" value={v.used} max={v.total} tone={v.used / v.total > 0.8 ? "warning" : "brand"} label={`${label}: ${v.used} of ${v.total} days used`} />
                </Card>
              </StaggerItem>
            ))}
          </div>
        )}
      </AsyncContent>
      <StaggerItem>
        <Card title="Leave History" icon={Plane}>
          <DataTable
            caption="Leave history"
            columns={LEAVE_COLUMNS}
            rows={history.data ?? []}
            rowKey={(l) => l.id}
            loading={history.isPending}
            error={history.isError && !history.data ? { onRetry: () => void history.refetch() } : undefined}
            pageSize={8}
            empty={{ title: "No leave taken yet", icon: Plane }}
          />
        </Card>
      </StaggerItem>
    </Stagger>
  );
}

/* ── Documents ────────────────────────────────────────────────────────── */

export function ProfileDocumentsTab({ profile }: { profile: TeacherProfile }) {
  const docs = profile.teacher.documents;
  // Mock documents have no stored file yet: serve a small generated PDF per document so Preview / Download work.
  // Created in an effect (paired with its cleanup), keyed on ids + titles so a refetch doesn't revoke a URL mid-download.
  const docKey = JSON.stringify(docs.map((d) => [d.id, d.title]));
  const owner = profile.teacher.fullName;
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    const entries = JSON.parse(docKey) as [string, string][];
    const made = Object.fromEntries(entries.map(([id, title]) => [id, URL.createObjectURL(samplePdfBlob(`${title} — ${owner}`))]));
    setUrls(made);
    return () => Object.values(made).forEach((u) => URL.revokeObjectURL(u));
  }, [docKey, owner]);
  if (!docs.length) {
    return (
      <Card className="p-card">
        <p className="py-6 text-center text-sm text-fg-muted">No documents uploaded yet.</p>
      </Card>
    );
  }
  return (
    <Stagger className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
      {docs.map((d) => (
        <StaggerItem key={d.id}>
          <FileCard title={d.title} fileName={d.fileName} size={d.size} date={d.uploadedAt} verified={d.verified} url={urls[d.id] ?? null} />
          {d.expiresOn && (
            <p className="mt-2 flex items-center gap-1.5 px-1 text-xs text-warning">
              <FileText className="h-3.5 w-3.5" aria-hidden />
              Expires {formatDay(d.expiresOn)}
            </p>
          )}
        </StaggerItem>
      ))}
    </Stagger>
  );
}
