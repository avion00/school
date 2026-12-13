/** Student app › Timetable (`/student/timetable`): today as a list, or the week. */
import { useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { OfflineChip, PullToRefresh, StudentPageTitle } from "@/components/student/StudentBits";
import { ExamDayCard, PeriodList, PeriodSheet } from "@/components/student/PeriodList";
import { TimetableGrid, type TimetableGridRow } from "@/components/timetable/TimetableGrid";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { useClassWeek, useRefreshStudentApp, useStudentDay, useStudentWeek } from "@/hooks/student/useStudentApp";
import { useFormat } from "@/hooks/useFormat";
import { useBreakpoint } from "@/hooks/useMediaQuery";
import { useSchoolNow } from "@/hooks/useSchoolNow";
import { useT } from "@/hooks/useT";
import { useUrlState } from "@/hooks/useUrlState";
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { nowNext } from "@/lib/student/nowNext";
import { DAY_LONG, DAY_SHORT, SCHOOL_DAYS, schoolDayOf, weekStart } from "@/lib/timetable/week";
import { cn } from "@/lib/utils";
import type { StudentDay, StudentPeriod } from "@/services/student/studentApp";
import type { LessonView, SchoolDay } from "@/types/timetable";

function ListSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading timetable" className="space-y-2">
      {[0, 1, 2, 3, 4].map((i) => (
        <Skeleton key={i} className="h-16 w-full rounded-tile" />
      ))}
    </div>
  );
}

/** Phones: the week as days you swipe through, today first in view. */
function SwipeWeek({ days, today }: { days: StudentDay[]; today: string }) {
  const format = useFormat();
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div ref={ref} className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]" aria-label="Week, one day at a time">
      {days.map((d) => (
        <section
          key={d.date}
          aria-label={format.date(d.date, { style: "weekdayDate" })}
          className="w-[85vw] max-w-md shrink-0 snap-center"
          ref={(el) => {
            if (el && d.date === today) el.scrollIntoView({ inline: "center", block: "nearest" });
          }}
        >
          <h2 className={cn("mb-2 text-sm font-semibold", d.date === today ? "text-primary" : "text-fg")}>
            {format.date(d.date, { style: "weekdayDay" })}
            {d.date === today && " · Today"}
          </h2>
          {d.exams.length > 0 && <ExamDayCard exams={d.exams} />}
          <PeriodList day={d} now={null} compact />
        </section>
      ))}
    </div>
  );
}

/** Tablets and desktops: the published week in the shared grid (read-only, compact). */
function WeekGrid({ anchor, today }: { anchor: string; today: string }) {
  const week = useClassWeek();
  const [open, setOpen] = useState<StudentPeriod | null>(null);
  const todayDay = schoolDayOf(parseIsoDay(today));
  const sameWeek = weekStart(parseIsoDay(anchor)).getTime() === weekStart(parseIsoDay(today)).getTime();
  const data = week.data;
  const byCell = useMemo(() => new Map((data?.lessons ?? []).map((l) => [`${l.day}|${l.slotId}`, l])), [data]);
  if (week.data === undefined) return <Skeleton className="h-80 w-full rounded-card" />;
  if (!data) return <p className="py-10 text-center text-sm text-fg-muted">Your class timetable shows here once the school publishes it.</p>;
  const columns = [...data.schedule.slots].sort((a, b) => a.order - b.order);
  const rows: TimetableGridRow[] = SCHOOL_DAYS.map((d) => ({ id: String(d), label: DAY_SHORT[d], sub: sameWeek && d === todayDay ? "Today" : undefined, ariaLabel: DAY_LONG[d], current: sameWeek && d === todayDay }));
  const toPeriod = (l: LessonView): StudentPeriod => {
    const slot = data.slotsByDay[l.day]?.find((s) => s.id === l.slotId) ?? columns.find((s) => s.id === l.slotId)!;
    return { id: l.id, name: slot.name, start: slot.start, end: slot.end, type: slot.type, subject: { id: l.subject.id, name: l.subject.name, short: l.subject.short, colorIndex: l.subject.colorIndex }, teacher: l.teacher ? { id: l.teacher.id, name: l.teacher.name, photoUrl: l.teacher.photoUrl ?? null } : null, room: l.room?.name ?? null, change: null };
  };
  return (
    <Card className="p-card">
      <TimetableGrid
        caption={`${data.section.short} weekly timetable`}
        columns={columns}
        rows={rows}
        lessonAt={(rowId, slotId) => byCell.get(`${rowId}|${slotId}`) ?? null}
        isOpen={(rowId, slotId) => data.slotsByDay[Number(rowId) as SchoolDay]?.some((s) => s.id === slotId) ?? false}
        density="compact"
        onLessonClick={(l) => setOpen(toPeriod(l))}
      />
      <PeriodSheet period={open} onClose={() => setOpen(null)} />
    </Card>
  );
}

export function StudentTimetablePage() {
  const t = useT();
  const format = useFormat();
  const isMd = useBreakpoint("md");
  const isLg = useBreakpoint("lg");
  const now = useSchoolNow(15_000);
  const today = isoDay(now);
  const [url, setUrl] = useUrlState({ view: "", date: "" });
  const view = (url.view || (isLg ? "week" : "today")) as "today" | "week";
  const date = url.date || today;
  const day = useStudentDay(date);
  const week = useStudentWeek(date);
  const refresh = useRefreshStudentApp();
  const step = (n: number) => {
    const next = isoDay(shift(parseIsoDay(date), { days: view === "week" ? n * 7 : n }));
    setUrl({ date: next === today ? "" : next });
  };
  const state = date === today ? nowNext(day.data ?? null, now) : null;
  const weekLabel = `${format.date(isoDay(weekStart(parseIsoDay(date))), { style: "dayMonth" })} week`;

  return (
    <PullToRefresh onRefresh={refresh}>
      <div className="space-y-4">
        <StudentPageTitle title={t("student.timetable")} aside={<OfflineChip show={day.fromCache || week.fromCache} />} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            ariaLabel="Show"
            value={view}
            onChange={(v) => setUrl({ view: v })}
            size="md"
            options={[
              { value: "today", label: t("student.today") },
              { value: "week", label: t("student.week") },
            ]}
          />
          <div className="flex items-center gap-1.5">
            <IconButton icon={ChevronLeft} label={view === "week" ? "Previous week" : "Previous day"} variant="surface" onClick={() => step(-1)} />
            <span className={cn("min-w-[8.5rem] text-center text-sm font-semibold", date === today ? "text-primary" : "text-fg")} aria-live="polite">
              {view === "week" ? weekLabel : date === today ? `${t("student.today")} · ${format.date(date, { style: "dayMonth" })}` : format.date(date, { style: "weekdayDay" })}
            </span>
            <IconButton icon={ChevronRight} label={view === "week" ? "Next week" : "Next day"} variant="surface" onClick={() => step(1)} />
            {date !== today && (
              <Button variant="ghost" size="sm" shape="pill" onClick={() => setUrl({ date: "" })}>
                {t("student.today")}
              </Button>
            )}
          </div>
        </div>

        {view === "today" ? (
          day.data === undefined ? (
            <ListSkeleton />
          ) : day.data === null ? (
            <p className="py-10 text-center text-sm text-fg-muted">We couldn't load your timetable.</p>
          ) : (
            <div className="mx-auto max-w-2xl space-y-3">
              <ExamDayCard exams={day.data.exams} />
              <PeriodList day={day.data} now={state} />
            </div>
          )
        ) : isMd ? (
          <WeekGrid anchor={date} today={today} />
        ) : week.data === undefined ? (
          <ListSkeleton />
        ) : (
          <SwipeWeek days={week.data} today={today} />
        )}
      </div>
    </PullToRefresh>
  );
}
