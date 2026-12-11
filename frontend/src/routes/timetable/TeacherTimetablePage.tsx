/**
 * Timetable › Teacher Timetable: one teacher's week (the Class Timetable grid
 * from the teacher's side) or every teacher × the day's periods.
 * URL: ?teacher=<id>&view=single|all&date=<yyyy-mm-dd>
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  BarChart3,
  CalendarDays,
  CalendarRange,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  Pencil,
  Printer,
  Search,

  Sparkles,
  User,
  Users,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { useCan } from "@/components/access/useAccess";
import { PillBarChart } from "@/components/charts/ColumnChart";
import { RingChart } from "@/components/charts/RingChart";
import { PageHeader } from "@/components/layout/PageHeader";
import { LessonPopover, type LessonAction } from "@/components/timetable/LessonPopover";
import { TimetablePrintSheet, type PrintCell, type PrintRow } from "@/components/timetable/TimetablePrintSheet";
import { DAY_LONG, DAY_SHORT, slotShort, slotTime } from "@/components/timetable/meta";
import { AllTeachersView } from "@/components/timetable/teachers/AllTeachersView";
import { TimetableDayList } from "@/components/timetable/TimetableDayList";
import { TimetableGrid, type TimetableGridRow, type TimetableNow } from "@/components/timetable/TimetableGrid";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { CalendarPopover } from "@/components/ui/CalendarPopover";
import { CountUp } from "@/components/ui/CountUp";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/icon-button";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { useHappeningNow, useMoveLesson, useTeacherWeek, useTimetableReference } from "@/hooks/timetable/useTimetable";
import { useFormat } from "@/hooks/useFormat";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { usePrint } from "@/hooks/usePrint";
import { useSchoolNow } from "@/hooks/useSchoolNow";
import { useUrlState } from "@/hooks/useUrlState";
import { formatTime } from "@/lib/attendance";
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { SCHOOL_DAYS, schoolDayOfIso, weekStart } from "@/lib/timetable/week";
import { cn } from "@/lib/utils";
import { timetableService } from "@/services/timetableService";
import type { LessonView, SchoolDay, Slot, SubjectInfo, TeacherInfo, TeacherWeek } from "@/types/timetable";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't do that. Please try again.");
const classPath = (l: Pick<LessonView, "section">) => `/timetable/class/${l.section.classId}/${l.section.id}`;
const weekOfIso = (iso: string) => isoDay(weekStart(parseIsoDay(iso)));

export function TeacherTimetablePage() {
  const [url, setUrl] = useUrlState({ teacher: "", view: "single", date: "" });
  const reference = useTimetableReference();
  const navigate = useNavigate();
  const format = useFormat();
  const today = timetableService.today();
  const date = url.date || today;
  const view = url.view === "all" ? "all" : "single";

  const teachers = useMemo(() => [...(reference.data?.teachers ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [reference.data]);
  const teacherId = url.teacher && teachers.some((t) => t.id === url.teacher) ? url.teacher : (teachers[0]?.id ?? "");
  const week = useTeacherWeek(view === "single" ? teacherId : "", date);
  const calendarRef = useRef<HTMLButtonElement>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const { printing, print } = usePrint();
  const [lastLesson, setLastLesson] = useState<LessonView | null>(null);

  const thisWeek = weekOfIso(date) === weekOfIso(today);
  const weekDates = SCHOOL_DAYS.map((d) => isoDay(shift(weekStart(parseIsoDay(date)), { days: d })));

  if (reference.isPending) return <PageSkeleton variant="detail" />;

  const data = week.data ?? null;
  const editTarget = lastLesson ?? data?.lessons.find((l) => l.section.id === data.teacher.classTeacherOf) ?? data?.lessons[0] ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Timetable", to: "/timetable" }, { label: "Teacher Timetable" }]}
        title="Teacher Timetable"
        description="Every teacher's week — free, busy and substitutions at a glance."
        actions={
          <>
            <IconButton ref={calendarRef} icon={CalendarDays} label="Choose a date" size="lg" variant="outline" className="h-11 w-11 rounded-pill shadow-card" aria-expanded={calendarOpen} onClick={() => setCalendarOpen((o) => !o)} />
            <CalendarPopover anchor={calendarRef} open={calendarOpen} onClose={() => setCalendarOpen(false)} value={date} label="Choose a date" onSelect={(iso) => {
              setCalendarOpen(false);
              setUrl({ date: iso === today ? "" : iso }, { push: true });
            }} />
            {view === "single" && (
              <>
                <IconButton icon={Printer} label="Print timetable" size="lg" variant="outline" className="h-11 w-11 rounded-pill shadow-card" onClick={print} disabled={!data?.lessons.length} />
                <Button size="lg" shape="pill" permission="timetable.edit" disabled={!editTarget} onClick={() => editTarget && navigate(`${classPath(editTarget)}?mode=edit`)}>
                  <Pencil aria-hidden />
                  Edit
                </Button>
              </>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl
          ariaLabel="View"
          variant="surface"
          size="md"
          value={view}
          onChange={(v) => setUrl({ view: v === "all" ? "all" : "single" }, { push: true })}
          options={[
            { value: "single", label: "Single Teacher", icon: User },
            { value: "all", label: "All Teachers", icon: Users },
          ]}
        />
        {(view === "all" ? date !== today : !thisWeek) && (
          <button
            type="button"
            onClick={() => setUrl({ date: "" }, { push: true })}
            title={view === "all" ? "Back to today" : "Back to this week"}
            className="inline-flex h-11 items-center gap-2 rounded-pill border border-border bg-surface pl-4 pr-3 text-sm font-medium text-fg shadow-card transition-colors hover:text-primary"
          >
            {view === "all" ? format.date(date) : `Week of ${format.date(weekDates[0], { style: "dayMonth" })}`}
            <X className="h-4 w-4 text-fg-muted" aria-hidden />
            <span className="sr-only">{view === "all" ? ", back to today" : ", back to this week"}</span>
          </button>
        )}
      </div>

      {!teachers.length ? (
        <Card className="p-card">
          <EmptyState icon={Users} title="No teachers yet" description="Add teachers and teaching assignments first." />
        </Card>
      ) : view === "all" ? (
        <AllTeachersRoute date={date} today={today} onOpenTeacher={(id) => setUrl({ teacher: id, view: "single" }, { push: true })} />
      ) : (
        <SingleTeacher
          teachers={teachers}
          teacherId={teacherId}
          onTeacherChange={(id) => setUrl({ teacher: id }, { push: true })}
          query={week}
          onLessonPicked={setLastLesson}
        />
      )}

      {printing && data && <TeacherPrint data={data} />}
    </div>
  );
}

/* ── All teachers (the current period comes from "happening now") ─────── */

function AllTeachersRoute(props: { date: string; today: string; onOpenTeacher: (id: string) => void }) {
  const now = useHappeningNow();
  const n = now.data;
  return <AllTeachersView {...props} currentSlotId={n?.isSchoolDay && n.slot ? n.slot.id : null} />;
}

/* ── Single teacher ───────────────────────────────────────────────────── */

interface SingleProps {
  teachers: TeacherInfo[];
  teacherId: string;
  onTeacherChange: (id: string) => void;
  query: ReturnType<typeof useTeacherWeek>;
  onLessonPicked: (l: LessonView) => void;
}

function SingleTeacher({ teachers, teacherId, onTeacherChange, query, onLessonPicked }: SingleProps) {
  const navigate = useNavigate();
  const canEdit = useCan("timetable.edit");
  const phone = useMediaQuery("(max-width: 767px)");
  const nowQuery = useHappeningNow();
  const schoolNow = useSchoolNow(30_000);
  const todayIso = timetableService.today();
  const [popover, setPopover] = useState<{ lesson: LessonView; anchor: HTMLElement; covering: boolean } | null>(null);
  const data = query.data;
  const today = data ? (SCHOOL_DAYS.find((d) => data.weekDates[d] === todayIso) ?? null) : null;
  const [phoneDay, setPhoneDay] = useState<SchoolDay>(schoolDayOfIso(todayIso) ?? 0);

  const coverKeys = useMemo(() => new Set((data?.covering ?? []).map((c) => c.lesson.id + "|" + c.day)), [data]);
  const byCell = useMemo(() => {
    const m = new Map<string, LessonView>();
    for (const l of data?.lessons ?? []) m.set(`${l.day}|${l.slotId}`, l);
    for (const c of data?.covering ?? []) m.set(`${c.day}|${c.lesson.slotId}`, c.lesson);
    return m;
  }, [data]);
  const leave = useMemo(() => new Map((data?.leaveDays ?? []).map((l) => [l.day, l.type])), [data]);
  const isCover = useCallback((l: LessonView) => coverKeys.has(l.id + "|" + l.day), [coverKeys]);

  if (query.isError)
    return (
      <Card className="p-card">
        <ErrorState onRetry={() => void query.refetch()} />
      </Card>
    );

  const columns = data ? [...data.schedule.slots].sort((a, b) => a.order - b.order) : [];
  const lessonAt = (rowId: string, slotId: string) => byCell.get(`${rowId}|${slotId}`) ?? null;
  const isOpen = (rowId: string, slotId: string) => !leave.has(Number(rowId) as SchoolDay) && (data?.slotsByDay[Number(rowId) as SchoolDay]?.some((s) => s.id === slotId) ?? false);
  const rows: TimetableGridRow[] = SCHOOL_DAYS.map((d) => ({ id: String(d), label: DAY_SHORT[d], sub: d === today ? "Today" : leave.has(d) ? "Leave" : undefined, ariaLabel: DAY_LONG[d], current: d === today }));

  const n = nowQuery.data;
  const now: TimetableNow | null =
    n?.slot && today !== null && n.isSchoolDay && columns.some((c) => c.id === n.slot?.id)
      ? { slotId: n.slot.id, progress: n.progress, label: formatTime(`${String(schoolNow.getHours()).padStart(2, "0")}:${String(schoolNow.getMinutes()).padStart(2, "0")}`), rowId: String(today) }
      : null;

  const when = (l: LessonView) => {
    const slots = data?.slotsByDay[l.day] ?? [];
    const slot = slots.find((s) => s.id === l.slotId);
    return slot ? `${DAY_LONG[l.day]} · ${slotShort(slot, slots)} · ${slotTime(slot)}` : DAY_LONG[l.day];
  };
  const onLessonClick = (lesson: LessonView, anchor: HTMLElement) => {
    onLessonPicked(lesson);
    setPopover({ lesson, anchor, covering: isCover(lesson) });
  };
  const actions = (l: LessonView): LessonAction[] => [
    { id: "open", label: "Open class timetable", icon: CalendarDays, onSelect: () => navigate(classPath(l)) },
    ...(canEdit ? [{ id: "swap", label: "Swap…", icon: ArrowLeftRight, onSelect: () => navigate(`${classPath(l)}?mode=edit`) }] : []),
    { id: "class", label: "View class", icon: ExternalLink, onSelect: () => navigate(`/academics/classes/${l.section.classId}/sections/${l.section.id}`) },
  ];

  return (
    <div className="space-y-grid">
      <TeacherStrip teachers={teachers} teacherId={teacherId} onTeacherChange={onTeacherChange} data={data ?? null} loading={query.isPending || query.isPlaceholderData} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-grid min-[1600px]:grid-cols-[minmax(0,1fr)_20rem]">
        <Card title="Weekly Timetable" icon={CalendarDays} subtitle={data ? `${data.schedule.name} bell schedule · v${data.version.number}` : undefined}>
          {!data ? (
            <Skeleton className="h-[26rem] w-full rounded-tile" />
          ) : !data.lessons.length && !data.covering.length ? (
            <EmptyState icon={CalendarDays} title="No lessons this week" description={`${data.teacher.name} has no lessons in the published timetable.`} />
          ) : phone ? (
            <TimetableDayList
              days={SCHOOL_DAYS}
              day={phoneDay}
              onDayChange={setPhoneDay}
              slots={columns.filter((s) => s.type !== "class" || isOpen(String(phoneDay), s.id))}
              lessonAt={(d, slotId) => (leave.has(d) ? null : (byCell.get(`${d}|${slotId}`) ?? null))}
              today={today}
              currentSlotId={now?.slotId ?? null}
              secondary="class"
              onLessonClick={onLessonClick}
            />
          ) : (
            <TimetableGrid
              caption={`${data.teacher.name}'s weekly timetable`}
              columns={columns}
              rows={rows}
              lessonAt={lessonAt}
              isOpen={isOpen}
              secondary="class"
              showRoom={false}
              freeStyle="hatched"
              now={now}
              onLessonClick={onLessonClick}
              lessonDetail={(l) => [l.section.short, l.room?.name].filter(Boolean).join(" · ")}
              lessonTag={(l) => (isCover(l) ? "Substitute" : undefined)}
              closedRowLabel={(rowId) => (leave.has(Number(rowId) as SchoolDay) ? `On leave · ${leave.get(Number(rowId) as SchoolDay)}` : undefined)}
            />
          )}
          {data && <Legend />}
        </Card>

        <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-grid md:grid-cols-3 min-[1600px]:grid-cols-1">
          <TodayCard data={data ?? null} today={today} liveSlotId={now?.slotId ?? null} onLessonClick={onLessonClick} />
          <WorkloadCard data={data ?? null} />
          <SuggestionCard data={data ?? null} />
        </div>
      </div>

      <LessonPopover
        lesson={popover?.lesson ?? null}
        anchor={popover?.anchor ?? null}
        when={popover ? `${when(popover.lesson)}${popover.covering ? ` · Substitute for ${teachers.find((t) => t.id === popover.lesson.adjustment?.originalTeacherId)?.name ?? "a colleague"}` : ""}` : undefined}
        actions={popover ? actions(popover.lesson) : []}
        onClose={() => setPopover(null)}
      />
    </div>
  );
}

/* ── Teacher strip ────────────────────────────────────────────────────── */

function TeacherStrip({ teachers, teacherId, onTeacherChange, data, loading }: { teachers: TeacherInfo[]; teacherId: string; onTeacherChange: (id: string) => void; data: TeacherWeek | null; loading: boolean }) {
  const teacher = data?.teacher ?? teachers.find((t) => t.id === teacherId) ?? null;
  const subjects = data ? [...new Set([...data.lessons, ...data.covering.map((c) => c.lesson)].map((l) => l.subject.name))] : [];
  const classTeacher = data?.teacher.classTeacherOf ? data.lessons.find((l) => l.section.id === data.teacher.classTeacherOf)?.section.short : null;
  const pct = data && data.limit ? Math.min(100, Math.round((data.periodsPerWeek / data.limit) * 100)) : 0;

  return (
    <Card className="relative z-20 p-card">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          {teacher ? <PersonAvatar name={teacher.name} src={teacher.photoUrl} size="lg" /> : <Skeleton className="h-14 w-14 rounded-pill" />}
          <div className="min-w-0 space-y-1.5">
            <p className="truncate text-lg font-semibold text-fg">{teacher?.name ?? "—"}</p>
            <div className="flex flex-wrap gap-1.5">
              {teacher && !subjects.some((x) => x.toLowerCase() === teacher.department.toLowerCase()) && (
                <StatusChip tone="neutral" size="sm">
                  {teacher.department}
                </StatusChip>
              )}
              {subjects.slice(0, 2).map((s) => (
                <StatusChip key={s} tone="brand" size="sm">
                  {s}
                </StatusChip>
              ))}
              {classTeacher && (
                <StatusChip tone="violet" size="sm">
                  Class Teacher {classTeacher}
                </StatusChip>
              )}
              {teacher?.partTime && (
                <StatusChip tone="info" size="sm">
                  Part-time
                </StatusChip>
              )}
            </div>
          </div>
        </div>

        <TeacherSwitcher teachers={teachers} value={teacherId} onChange={onTeacherChange} />
      </div>

      <div className="mt-5 border-t border-border pt-5">
          {!data || loading ? (
            <Skeleton className="h-14 w-full rounded-tile" />
          ) : (
            <dl className="grid grid-cols-2 gap-y-4 md:grid-cols-4">
              <div className="flex items-center gap-3 pr-4">
                <RingChart value={pct} label={`${data.periodsPerWeek} of ${data.limit} periods a week`} tone={pct >= 100 ? "danger" : pct >= 90 ? "warning" : "brand"} className="h-11 w-11" thickness={8} />
                <div>
                  <dt className="text-xs text-fg-muted">Periods / week</dt>
                  <dd className="text-xl font-semibold tabular-nums text-fg">
                    <CountUp value={data.periodsPerWeek} /> <span className="text-sm font-normal text-fg-muted">of {data.limit}</span>
                  </dd>
                </div>
              </div>
              {[
                { label: "Free periods", value: data.freePeriods },
                { label: "Classes", value: data.classes },
                { label: "Substitutions this week", value: data.substitutionsThisWeek },
              ].map((x, i) => (
                <div key={x.label} className={cn("min-w-0 px-4", i !== 1 && "border-l border-border", i === 1 && "max-md:pl-0 md:border-l md:border-border")}>
                  <dt className="truncate text-xs text-fg-muted">{x.label}</dt>
                  <dd className="text-xl font-semibold tabular-nums text-fg">
                    <CountUp value={x.value} />
                  </dd>
                </div>
              ))}
            </dl>
          )}
      </div>
    </Card>
  );
}

function TeacherSwitcher({ teachers, value, onChange }: { teachers: TeacherInfo[]; value: string; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const current = teachers.find((t) => t.id === value);
  const list = useMemo(() => {
    const text = q.trim().toLowerCase();
    return text ? teachers.filter((t) => t.name.toLowerCase().includes(text) || t.department.toLowerCase().includes(text)) : teachers;
  }, [teachers, q]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const pick = (id: string) => {
    onChange(id);
    setOpen(false);
    setQ("");
  };

  return (
    <div ref={box} className="relative sm:w-72 sm:shrink-0">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Teacher: ${current?.name ?? "choose"}`}
        onClick={() => (setOpen((o) => !o), setActive(0))}
        className="flex h-11 w-full items-center gap-2.5 rounded-pill border border-border bg-surface pl-1.5 pr-3 text-left text-sm shadow-card transition-colors duration-fast hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
      >
        {current && <PersonAvatar name={current.name} src={current.photoUrl} size="sm" />}
        <span className="min-w-0 flex-1 truncate font-medium text-fg">{current?.name ?? "Choose a teacher"}</span>
        <ChevronDown className={cn("h-4 w-4 text-fg-muted transition-transform duration-fast", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div className="absolute right-0 top-[calc(100%+6px)] z-50 w-full min-w-[18rem] overflow-hidden rounded-tile border border-border bg-surface shadow-popover">
          <div className="flex items-center gap-2 border-b border-border px-3">
            <Search className="h-4 w-4 text-fg-muted" aria-hidden />
            <input
              autoFocus
              value={q}
              onChange={(e) => (setQ(e.target.value), setActive(0))}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((a) => Math.min(list.length - 1, a + 1));
                }
                else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((a) => Math.max(0, a - 1));
                }
                else if (e.key === "Enter" && list[active]) {
                  e.preventDefault();
                  pick(list[active].id);
                }
                else if (e.key === "Escape") setOpen(false);
              }}
              placeholder="Search teachers…"
              aria-label="Search teachers"
              className="h-11 w-full bg-transparent text-sm text-fg outline-none placeholder:text-fg-muted"
            />
          </div>
          <ul role="listbox" aria-label="Teachers" className="scrollbar-auto max-h-72 overflow-y-auto overscroll-contain p-1">
            {list.length ? (
              list.map((t, i) => (
                <li key={t.id} role="option" aria-selected={t.id === value}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(i)}
                    onClick={() => pick(t.id)}
                    className={cn("flex w-full items-center gap-2.5 rounded-[0.625rem] px-2 py-1.5 text-left", i === active && "bg-surface-muted")}
                  >
                    <PersonAvatar name={t.name} src={t.photoUrl} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-fg">{t.name}</span>
                      <span className="block truncate text-2xs capitalize text-fg-muted">{t.department}</span>
                    </span>
                    {t.id === value && <Check className="h-4 w-4 text-primary" aria-hidden />}
                  </button>
                </li>
              ))
            ) : (
              <li className="px-3 py-6 text-center text-sm text-fg-muted">No teacher matches “{q}”.</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

/* ── Right column ─────────────────────────────────────────────────────── */

function TodayCard({ data, today, liveSlotId, onLessonClick }: { data: TeacherWeek | null; today: SchoolDay | null; liveSlotId: string | null; onLessonClick: (l: LessonView, anchor: HTMLElement) => void }) {
  const onLeave = today !== null && data?.leaveDays.some((l) => l.day === today);
  const slots = today !== null && data ? (data.slotsByDay[today] ?? []) : [];
  const items =
    today !== null && data && !onLeave
      ? [...data.lessons.filter((l) => l.day === today).map((l) => ({ l, cover: false })), ...data.covering.filter((c) => c.day === today).map((c) => ({ l: c.lesson, cover: true }))].sort(
          (a, b) => slots.findIndex((s) => s.id === a.l.slotId) - slots.findIndex((s) => s.id === b.l.slotId),
        )
      : [];
  return (
    <Card title="Today" icon={Clock} subtitle={today === null ? "Not in this week" : onLeave ? "On leave" : `${items.length} ${items.length === 1 ? "period" : "periods"}`}>
      {!data ? (
        <Skeleton className="h-32 w-full rounded-tile" />
      ) : today === null ? (
        <p className="py-4 text-center text-sm text-fg-muted">Today isn't in the week shown.</p>
      ) : onLeave ? (
        <p className="py-4 text-center text-sm text-fg-muted">On leave today — lessons are covered.</p>
      ) : !items.length ? (
        <p className="py-4 text-center text-sm text-fg-muted">No lessons today.</p>
      ) : (
        <ul className="-mx-2 space-y-0.5">
          {items.map(({ l, cover }) => {
            const slot = slots.find((s) => s.id === l.slotId);
            const live = l.slotId === liveSlotId;
            return (
              <li key={l.id + cover}>
                <button type="button" onClick={(e) => onLessonClick(l, e.currentTarget)} className={cn("flex w-full items-center gap-3 rounded-[0.625rem] px-2 py-2 text-left transition-colors duration-fast hover:bg-surface-muted", live && "bg-primary-soft hover:bg-primary-soft")}>
                  <span className="w-9 shrink-0 text-xs font-semibold text-fg-muted">{slot ? slotShort(slot, slots) : ""}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-fg">
                      {l.section.short} · {l.subject.name}
                    </span>
                    <span className="block truncate text-2xs text-fg-muted">
                      {slot ? slotTime(slot) : ""}
                      {l.room ? ` · ${l.room.name}` : ""}
                    </span>
                  </span>
                  {live ? (
                    <StatusChip tone="success" size="sm" dot>
                      Live
                    </StatusChip>
                  ) : cover ? (
                    <StatusChip tone="info" size="sm">
                      Sub
                    </StatusChip>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function WorkloadCard({ data }: { data: TeacherWeek | null }) {
  const max = data ? Math.max(...data.workloadByDay.map((w) => w.periods)) : 0;
  const heaviest = data && max > 0 ? data.workloadByDay.findIndex((w) => w.periods === max) : -1;
  return (
    <Card title="Workload by Day" icon={BarChart3} subtitle="Periods each day, cover included · busiest in amber">
      {!data ? (
        <Skeleton className="h-36 w-full rounded-tile" />
      ) : (
        <PillBarChart
          title={`${data.teacher.name}: periods per day`}
          height={120}
          data={data.workloadByDay.map((w, i) => ({
            label: DAY_SHORT[w.day],
            fullLabel: DAY_LONG[w.day],
            value: data.leaveDays.some((l) => l.day === w.day) ? null : w.periods,
            fillClassName: i === heaviest ? "fill-warning" : undefined,
          }))}
          defaultActive={heaviest}
          formatValue={(v) => `${v} ${v === 1 ? "period" : "periods"}`}
          tone={() => "primary"}
        />
      )}
    </Card>
  );
}

/** Mock rule: a day 2+ above the average → move one lesson to the lightest day. */
function suggestionOf(data: TeacherWeek) {
  const days = data.workloadByDay.filter((w) => !data.leaveDays.some((l) => l.day === w.day) && (data.slotsByDay[w.day]?.length ?? 0) > 0);
  if (days.length < 2) return null;
  const avg = days.reduce((n, w) => n + w.periods, 0) / days.length;
  const heavy = [...days].sort((a, b) => b.periods - a.periods)[0];
  const light = [...days].sort((a, b) => a.periods - b.periods)[0];
  if (heavy.periods < avg + 2 || heavy.day === light.day) return null;
  const order = (l: LessonView) => data.slotsByDay[l.day]?.findIndex((s) => s.id === l.slotId) ?? 0;
  const lesson = data.lessons.filter((l) => l.day === heavy.day && !l.locked).sort((a, b) => order(b) - order(a))[0];
  return lesson ? { lesson, from: heavy, to: light, avg } : null;
}

function SuggestionCard({ data }: { data: TeacherWeek | null }) {
  const navigate = useNavigate();
  const canEdit = useCan("timetable.edit");
  const move = useMoveLesson();
  const s = data ? suggestionOf(data) : null;

  const apply = () => {
    if (!s || !data) return;
    const target = (data.slotsByDay[s.to.day] ?? []).map((slot: Slot) => ({ day: s.to.day, slotId: slot.id })).find((cell) => timetableService.checkMove(s.lesson.id, cell).verdict === "ok");
    if (!target) {
      toast.info(`No free period on ${DAY_LONG[s.to.day]} fits ${s.lesson.section.short}.`, { description: "Opening the class timetable so you can arrange it." });
      navigate(`${classPath(s.lesson)}?mode=edit`);
      return;
    }
    move.mutate(
      { lessonId: s.lesson.id, target },
      {
        onSuccess: () => {
          toast.success(`${s.lesson.subject.name} moved to ${DAY_LONG[s.to.day]} in the draft.`, { description: "Review it, then publish." });
          navigate(`${classPath(s.lesson)}?mode=edit`);
        },
        onError: (e) => toast.error(errorText(e)),
      },
    );
  };

  return (
    <Card className="relative overflow-hidden border-ai/30 bg-ai-soft/40" title="Suggestion" icon={Sparkles}>
      {!data ? (
        <Skeleton className="h-20 w-full rounded-tile" />
      ) : s ? (
        <div className="space-y-3">
          <p className="text-sm leading-relaxed text-fg">
            <strong className="font-semibold">{DAY_LONG[s.from.day]}</strong> has {s.from.periods} periods, {Math.round(s.from.periods - s.avg)} above the average. Move <strong className="font-semibold">{s.lesson.section.short} {s.lesson.subject.name}</strong> to{" "}
            <strong className="font-semibold">{DAY_LONG[s.to.day]}</strong> ({s.to.periods} periods).
          </p>
          {canEdit && (
            <Button size="sm" shape="pill" variant="ai" onClick={apply} loading={move.isPending}>
              <Sparkles aria-hidden />
              Apply
            </Button>
          )}
        </div>
      ) : (
        <p className="flex items-center gap-2 text-sm text-fg-muted">
          <CalendarRange className="h-4 w-4 text-success" aria-hidden />
          The week is well balanced.
        </p>
      )}
    </Card>
  );
}

function Legend() {
  return (
    <ul className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3 text-xs text-fg-muted" aria-label="Legend">
      <li className="flex items-center gap-1.5">
        <span aria-hidden className="h-3 w-4 rounded-sm bg-primary-soft" />
        Teaching (class · room)
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden className="h-3 w-4 rounded-sm border border-dashed border-info" />
        Substitute
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden className="h-3 w-4 rounded-sm bg-hatch" />
        Free / break
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden className="h-3 w-4 rounded-sm bg-surface-muted" />
        On leave
      </li>
    </ul>
  );
}

/* ── Print ────────────────────────────────────────────────────────────── */

function TeacherPrint({ data }: { data: TeacherWeek }) {
  const format = useFormat();
  const leave = new Set(data.leaveDays.map((l) => l.day));
  const subjects = new Map<string, SubjectInfo>();
  const rows: PrintRow[] = SCHOOL_DAYS.map((d, i) => {
    const cells: Record<string, PrintCell> = {};
    for (const s of data.slotsByDay[d] ?? []) if (s.type === "class") cells[s.id] = { kind: "free" };
    for (const l of data.lessons.filter((x) => x.day === d)) {
      subjects.set(l.subject.id, l.subject);
      cells[l.slotId] = { kind: "lesson", title: l.section.short, detail: l.subject.name, meta: l.room?.name, colorIndex: l.subject.colorIndex };
    }
    for (const c of data.covering.filter((x) => x.day === d)) {
      subjects.set(c.lesson.subject.id, c.lesson.subject);
      cells[c.lesson.slotId] = { kind: "lesson", title: c.lesson.section.short, detail: c.lesson.subject.name, meta: c.lesson.room?.name, colorIndex: c.lesson.subject.colorIndex, tag: "Sub" };
    }
    const type = leave.has(d);
    return { label: DAY_LONG[d], sub: format.date(data.weekDates[i], { style: "dayMonth" }), blocked: type ? "On leave" : undefined, cells };
  });
  return (
    <TimetablePrintSheet
      title={data.teacher.name}
      subtitle={`Week of ${format.date(data.weekDates[0], { style: "dayMonth" })} – ${format.date(data.weekDates[data.weekDates.length - 1], { style: "dayMonth" })} · ${data.schedule.name}`}
      stats={[
        { label: "Periods / week", value: `${data.periodsPerWeek} of ${data.limit}` },
        { label: "Free periods", value: data.freePeriods },
        { label: "Classes", value: data.classes },
        { label: "Substitutions", value: data.substitutionsThisWeek },
      ]}
      slots={data.schedule.slots}
      rows={rows}
      subjects={[...subjects.values()]}
      note={`Timetable v${data.version.number}`}
    />
  );
}
