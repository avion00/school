/** Student app › Attendance (`/student/attendance`): this month and term, the calendar, absences, leave. */
import { useState } from "react";
import { CalendarCheck, ChevronLeft, ChevronRight, Clock, Flame, Info, Send, UserRoundCheck } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";

import { RingChart } from "@/components/charts/RingChart";
import { StudentPageTitle, PullToRefresh } from "@/components/student/StudentBits";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/DateInput";
import { Drawer } from "@/components/ui/drawer";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { MonthCalendar } from "@/components/ui/MonthCalendar";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip, type AttendanceChipTone } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { useOwnMonth, useRequestLeave } from "@/hooks/student/useStudentAttendance";
import { useOwnAttendance, useRefreshStudentApp, useStudentContext } from "@/hooks/student/useStudentApp";
import { useFormat } from "@/hooks/useFormat";
import { useT } from "@/hooks/useT";
import { useSchoolNow } from "@/hooks/useSchoolNow";
import { isoDay, parseIsoDay } from "@/lib/dates";
import type { OwnAttendanceDay } from "@/services/attendanceService";
import type { StudentLeaveType } from "@/types/attendance";

const TONE: Record<string, AttendanceChipTone> = { present: "present", late: "late", absent: "absent", excused: "excused", holiday: "holiday" };
const WORD: Record<string, string> = { present: "Present", late: "Late", absent: "Absent", excused: "On leave (excused)", holiday: "Holiday" };
const METHOD: Record<string, string> = { face: "Face check-in", rfid: "ID card tap", qr: "QR scan", manual: "Marked by teacher" };

const shiftMonth = (month: string, by: number) => {
  const d = parseIsoDay(`${month}-01`);
  return isoDay(new Date(d.getFullYear(), d.getMonth() + by, 1)).slice(0, 7);
};

function DayDetail({ day }: { day: OwnAttendanceDay }) {
  const format = useFormat();
  return (
    <div className="space-y-2 rounded-tile border border-border/60 bg-surface p-3 text-sm" aria-live="polite">
      <p className="font-semibold text-fg">{format.date(day.date, { style: "weekdayDate" })}</p>
      {day.status === "holiday" ? (
        <p className="text-fg-muted">{day.holiday ?? "Holiday"}</p>
      ) : day.status === null ? (
        <p className="text-fg-muted">{day.date > isoDay(new Date()) ? "Still to come." : "Not marked."}</p>
      ) : (
        <>
          <StatusChip tone={TONE[day.status]} size="sm">
            {WORD[day.status]}
          </StatusChip>
          {day.checkInAt && (
            <p className="flex items-center gap-1.5 text-fg">
              <Clock aria-hidden className="h-4 w-4 text-fg-muted" /> Checked in {format.slot(day.checkInAt)}
              {day.method ? ` · ${METHOD[day.method]}` : ""}
            </p>
          )}
          {day.reason && <p className="text-fg-muted">Reason: {day.reason}</p>}
        </>
      )}
    </div>
  );
}

function LeaveForm({ onDone }: { onDone: () => void }) {
  const now = useSchoolNow(60_000);
  const today = isoDay(now);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [type, setType] = useState<StudentLeaveType>("sick");
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<string | null>(null);
  const send = useRequestLeave();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        send.mutate(
          { type, from, to, reason, attachmentName: file },
          {
            onSuccess: () => {
              toast.success("Leave request sent. Your class teacher will reply.");
              onDone();
            },
            onError: (err) => toast.error(err instanceof Error ? err.message : "Couldn't send. Try again."),
          },
        );
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <DatePicker label="From" value={from} min={today} onChange={(d) => (setFrom(d), d > to && setTo(d))} />
        <DatePicker label="To" value={to} min={from} onChange={setTo} />
      </div>
      <PremiumSelect
        aria-label="Kind of leave"
        className="w-full"
        value={type}
        onChange={(v) => setType(v as StudentLeaveType)}
        options={[
          { value: "sick", label: "Sick" },
          { value: "family", label: "Family" },
          { value: "event", label: "Event or competition" },
          { value: "other", label: "Other" },
        ]}
      />
      <div className="space-y-1.5">
        <label htmlFor="leave-reason" className="text-sm font-semibold text-fg">
          Reason
        </label>
        <Textarea id="leave-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="Tell your class teacher why" />
      </div>
      <FileDropzone compact accept=".pdf,.jpg,.jpeg,.png" maxBytes={5 * 1024 * 1024} onFiles={(f) => setFile(f[0]?.name ?? null)} hint={file ?? "A doctor's note or letter (optional)"} />
      <Button type="submit" variant="primary" size="lg" className="h-12 w-full" disabled={!reason.trim() || send.isPending}>
        <Send className="h-4 w-4" /> {send.isPending ? "Sending…" : "Send request"}
      </Button>
    </form>
  );
}

export function StudentAttendancePage() {
  const t = useT();
  const ctx = useStudentContext();
  const format = useFormat();
  const now = useSchoolNow(60_000);
  const today = isoDay(now);
  const [params, setParams] = useSearchParams();
  const month = params.get("month") ?? today.slice(0, 7);
  const q = useOwnMonth(month, ctx.features.attendance);
  const own = useOwnAttendance(ctx.features.attendance);
  const refresh = useRefreshStudentApp();
  const [picked, setPicked] = useState<string | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const junior = ctx.mode === "junior";
  const data = q.data;

  if (!data)
    return (
      <div aria-busy="true" aria-label="Loading attendance" className="space-y-3 pt-2">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-36 w-full rounded-card" />
        <Skeleton className="h-80 w-full rounded-card" />
      </div>
    );

  const days = Object.fromEntries(data.days.filter((d) => d.status).map((d) => [d.date, { tone: TONE[d.status as string], label: d.status === "holiday" ? (d.holiday ?? "Holiday") : WORD[d.status as string] }]));
  const pickedDay = data.days.find((d) => d.date === picked) ?? null;
  const setMonth = (m: string) => {
    setPicked(null);
    setParams(m === today.slice(0, 7) ? {} : { month: m }, { replace: true });
  };

  return (
    <PullToRefresh onRefresh={refresh}>
      <div className="space-y-4">
        <StudentPageTitle title={t("student.attendance")} />

        <Card className="grid gap-4 p-card sm:grid-cols-[auto_1fr] sm:items-center">
          <RingChart value={data.monthStats.pct ?? 0} label="This month" size="lg" showValue tone="brand" />
          <div className="space-y-2">
            <p className="text-base font-semibold text-fg">
              {data.monthStats.pct === null ? "Nothing marked yet this month" : `${format.percent(data.monthStats.pct)} this month`}
            </p>
            {!junior && (
              <>
                <p className="text-sm text-fg-muted">
                  {data.term.name}: {data.term.pct === null ? "—" : format.percent(data.term.pct)}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <StatusChip tone="present" size="sm">
                    <UserRoundCheck aria-hidden className="h-3.5 w-3.5" /> Present {data.monthStats.present}
                  </StatusChip>
                  <StatusChip tone="late" size="sm">Late {data.monthStats.late}</StatusChip>
                  <StatusChip tone="absent" size="sm">Absent {data.monthStats.absent}</StatusChip>
                  {own.data && own.data.streak >= 2 && (
                    <StatusChip tone="orange" size="sm">
                      <Flame aria-hidden className="h-3.5 w-3.5" /> {own.data.streak} days in a row
                    </StatusChip>
                  )}
                </div>
              </>
            )}
          </div>
        </Card>

        <Card className="space-y-3 p-card">
          <div className="flex items-center justify-between gap-2">
            <Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}>
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <h2 className="text-base font-semibold text-fg">{format.month(month, { style: "monthYearLong" })}</h2>
            <Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Next month" disabled={month >= today.slice(0, 7)} onClick={() => setMonth(shiftMonth(month, 1))}>
              <ChevronRight className="h-5 w-5" />
            </Button>
          </div>
          <MonthCalendar
            month={parseIsoDay(`${month}-01`)}
            days={days}
            today={today}
            selected={picked ?? undefined}
            onSelect={setPicked}
            legend={[
              { tone: "present", label: "Present" },
              { tone: "late", label: "Late" },
              { tone: "absent", label: "Absent" },
              { tone: "excused", label: "Leave" },
              { tone: "holiday", label: "Holiday" },
            ]}
          />
          {pickedDay ? <DayDetail day={pickedDay} /> : <p className="text-xs text-fg-muted">Tap a day to see when you checked in.</p>}
        </Card>

        {!junior && (
          <Card className="p-card">
            <h2 className="text-base font-semibold text-fg">Days away this year</h2>
            {data.absences.length === 0 ? (
              <p className="flex items-center gap-2 py-2 text-sm text-fg-muted">
                <CalendarCheck aria-hidden className="h-5 w-5 text-success" /> No days away. Brilliant!
              </p>
            ) : (
              <ul className="mt-1 divide-y divide-border/60">
                {data.absences.slice(0, 12).map((a) => (
                  <li key={a.date} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="block font-medium text-fg">{format.date(a.date, { style: "weekdayDate" })}</span>
                      {a.reason && <span className="block truncate text-xs text-fg-muted">{a.reason}</span>}
                    </span>
                    <StatusChip tone={a.excused ? "excused" : "absent"} size="sm">
                      {a.excused ? "Excused" : "Not excused"}
                    </StatusChip>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {!junior && (
          <Card className="space-y-3 p-card">
            <h2 className="text-base font-semibold text-fg">Leave</h2>
            {ctx.features.leave ? (
              <>
                {data.leaves.slice(0, 4).map((l) => (
                  <div key={l.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0">
                      <span className="block font-medium text-fg">{format.dateRange(l.from, l.to)}</span>
                      <span className="block truncate text-xs text-fg-muted">{l.reason}</span>
                    </span>
                    <StatusChip tone={l.status === "approved" ? "success" : l.status === "rejected" ? "danger" : "warning"} size="sm">
                      {l.status === "approved" ? "Approved" : l.status === "rejected" ? "Not approved" : "Waiting"}
                    </StatusChip>
                  </div>
                ))}
                <Button variant="primary" size="lg" className="h-12 w-full sm:w-auto" onClick={() => setLeaveOpen(true)}>
                  Request leave
                </Button>
              </>
            ) : (
              <p className="flex items-start gap-2 text-sm text-fg-muted">
                <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /> Need a day off? Ask your parent to apply for leave in the Parent app.
              </p>
            )}
          </Card>
        )}
      </div>
      <Drawer open={leaveOpen} onOpenChange={setLeaveOpen} side="bottom" title="Request leave" description="Your class teacher approves it, and your parents are told.">
        <LeaveForm onDone={() => setLeaveOpen(false)} />
      </Drawer>
    </PullToRefresh>
  );
}
