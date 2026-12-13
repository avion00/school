/**
 * Student app › Homework (`/student/homework`): everything the teachers have
 * set, in one place (images 1 and 4).
 *
 * URL: `?tab=todo|submitted|checked&subject=&sort=due|subject|newest&view=list|calendar`
 * (plus `day`, `week` and `month` for the week strip and the calendar). Tabs,
 * filters and the view are pushed to history, so back / forward walk them.
 *
 * Wide screens: the list beside This Week, By Subject and the streak. Phones:
 * stat cards two by two, the list, and a camera button for a quick photo submit.
 */
import { useMemo, useState } from "react";
import { BookOpenCheck, CalendarDays, Camera, ChevronDown, ChevronLeft, ChevronRight, List, PartyPopper } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { PageHeader } from "@/components/layout/PageHeader";
import { OfflineChip, PullToRefresh } from "@/components/student/StudentBits";
import { BySubjectCard, HomeworkGroups, HomeworkStatCards, OnTimeStreakCard, QuickSubmitSheet, ThisWeekCard } from "@/components/student/homework/HomeworkListParts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dropdown } from "@/components/ui/Dropdown";
import { EmptyState } from "@/components/ui/EmptyState";
import { MonthCalendar, type DayTone } from "@/components/ui/MonthCalendar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { useMyHomework } from "@/hooks/student/useStudentHomework";
import { useRefreshStudentApp, useStudentContext } from "@/hooks/student/useStudentApp";
import { useFormat } from "@/hooks/useFormat";
import { useSchoolNow } from "@/hooks/useSchoolNow";
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { getHomeworkList, getHomeworkStats, getOnTimeStreak, getPendingBySubject, getWeekDots, isOpenWork, TAB_OF, type HomeworkSort, type HomeworkTab } from "@/lib/student/homework";
import { SCHOOL_DAYS, weekStart } from "@/lib/timetable/week";
import { cn } from "@/lib/utils";
import type { MyHomework } from "@/types/homework";

const TABS: HomeworkTab[] = ["todo", "submitted", "checked"];
const SORTS: { value: HomeworkSort; label: string }[] = [
  { value: "due", label: "Due date" },
  { value: "subject", label: "Subject" },
  { value: "newest", label: "Newest" },
];

const EMPTY: Record<HomeworkTab, { icon: typeof PartyPopper; title: string; description: string }> = {
  todo: { icon: PartyPopper, title: "Nothing to do — great job! 🎉", description: "New homework from your teachers will show up here." },
  submitted: { icon: BookOpenCheck, title: "No submissions yet", description: "Work you hand in waits here until your teacher checks it." },
  checked: { icon: BookOpenCheck, title: "No checked homework yet", description: "Marks and feedback from your teachers will appear here." },
};

function HomeworkSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading homework" className="space-y-6">
      <div className="space-y-2 pt-1">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-5 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-2 gap-grid lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-32 rounded-card" />
        ))}
      </div>
      <Skeleton className="h-11 w-full max-w-xl rounded-pill" />
      <div className="grid gap-grid xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Skeleton className="h-[28rem] rounded-card" />
        <div className="hidden space-y-grid xl:block">
          <Skeleton className="h-48 rounded-card" />
          <Skeleton className="h-56 rounded-card" />
        </div>
      </div>
    </div>
  );
}

export function StudentHomeworkPage() {
  const ctx = useStudentContext();
  const navigate = useNavigate();
  const now = useSchoolNow(60_000);
  const today = isoDay(now);
  const list = useMyHomework(ctx.features.homework);
  const refresh = useRefreshStudentApp();
  const [params, setParams] = useSearchParams();
  const [quick, setQuick] = useState(false);
  const junior = ctx.mode === "junior";

  const tab = (TABS.includes(params.get("tab") as HomeworkTab) ? params.get("tab") : "todo") as HomeworkTab;
  const sort = (SORTS.some((s) => s.value === params.get("sort")) ? params.get("sort") : "due") as HomeworkSort;
  const subject = params.get("subject");
  const day = params.get("day");
  const calendar = params.get("view") === "calendar";
  const weekOffset = Number(params.get("week") ?? 0) || 0;
  const monthParam = params.get("month") ?? "";
  const month = /^\d{4}-\d{2}$/.test(monthParam) ? parseIsoDay(`${monthParam}-01`) : parseIsoDay(today);

  /** Filters go into history (back / forward walk them); `replace` for small moves like the week arrows. */
  const set = (patch: Record<string, string | null>, replace = false) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace });
  };

  const items = useMemo(() => list.data ?? [], [list.data]);
  const stats = useMemo(() => getHomeworkStats(items, now), [items, now]);
  const dots = useMemo(() => getWeekDots(items), [items]);
  const subjects = useMemo(() => [...new Map(items.map((x) => [x.subject.id, x.subject])).values()].sort((a, b) => a.name.localeCompare(b.name)), [items]);
  const week = useMemo(() => {
    const start = shift(weekStart(now), { days: weekOffset * 7 });
    return SCHOOL_DAYS.map((d) => isoDay(shift(start, { days: d })));
  }, [now, weekOffset]);
  const groups = useMemo(() => getHomeworkList(items, { tab, subject, sort, day: calendar ? null : day }, now), [items, tab, subject, sort, day, calendar, now]);
  const photoToDo = useMemo(() => items.filter((x) => x.homework.submissionType === "photo" && x.canSubmit && TAB_OF[x.state] === "todo"), [items]);

  if (list.data === undefined) return <HomeworkSkeleton />;

  const empty = EMPTY[tab];
  const filtered = !!subject || (!!day && !calendar);
  const shownCount = groups.reduce((n, g) => n + g.items.length, 0);

  const controls = (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <SegmentedControl
        ariaLabel="Homework"
        value={tab}
        onChange={(v) => set({ tab: v === "todo" ? null : v })}
        variant="pills"
        size="md"
        options={[
          { value: "todo", label: "To do", count: stats.counts.todo },
          { value: "submitted", label: "Submitted", count: stats.counts.submitted },
          { value: "checked", label: "Checked", count: stats.counts.checked },
        ]}
      />
      <div className="flex min-w-0 items-center gap-2">
        {subjects.length > 1 && (
          <div role="group" aria-label="Subject" className="-mx-1 flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-1 py-1 [scrollbar-width:none] lg:flex-none">
            {[{ id: "", name: "All" }, ...subjects].map((s) => {
              const on = (subject ?? "") === s.id;
              return (
                <button
                  key={s.id || "all"}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set({ subject: s.id || null })}
                  className={cn(
                    "min-h-10 shrink-0 rounded-pill border px-4 text-sm font-medium transition-colors duration-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                    on ? "border-primary bg-primary text-primary-foreground" : "border-border/70 bg-surface text-fg hover:bg-surface-muted",
                  )}
                >
                  {s.name}
                </button>
              );
            })}
          </div>
        )}
        <Dropdown
          value={sort}
          label="Sort by"
          items={SORTS}
          onSelect={(v) => set({ sort: v === "due" ? null : v })}
          trigger={
            <Button variant="outline" size="md" className="shrink-0 rounded-pill" aria-label={`Sort by ${SORTS.find((s) => s.value === sort)?.label}`}>
              {SORTS.find((s) => s.value === sort)?.label} <ChevronDown className="h-4 w-4" />
            </Button>
          }
        />
      </div>
    </div>
  );

  const listView =
    groups.length === 0 ? (
      <Card className="p-2">
        <EmptyState icon={empty.icon} title={filtered ? "Nothing here for this filter" : empty.title} description={filtered ? "Try another subject or day." : empty.description} />
      </Card>
    ) : (
      <HomeworkGroups groups={groups} now={now} junior={junior} motionKey={`${tab}-${subject}-${sort}-${day}`} />
    );

  return (
    <PullToRefresh onRefresh={refresh}>
      <div className={cn("space-y-6 pb-24 lg:pb-2", junior && "text-base")}>
        <PageHeader
          size="display"
          title="Homework"
          description="Everything your teachers have given you — in one place."
          actions={
            <>
              <OfflineChip show={list.fromCache} />
              <SegmentedControl
                ariaLabel="View"
                value={calendar ? "calendar" : "list"}
                onChange={(v) => set({ view: v === "calendar" ? "calendar" : null, day: null })}
                size="md"
                variant="pills"
                options={[
                  { value: "list", label: "List", icon: List },
                  { value: "calendar", label: "Calendar", icon: CalendarDays },
                ]}
              />
            </>
          }
        />

        <HomeworkStatCards stats={stats} junior={junior} />

        {controls}

        <div className="grid grid-cols-1 items-start gap-grid xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0 space-y-grid">
            {calendar ? (
              <CalendarView items={items} month={month} today={today} selected={day} onSelect={(d) => set({ day: d === day ? null : d }, true)} onMonth={(m) => set({ month: m, day: null }, true)} now={now} junior={junior} />
            ) : (
              listView
            )}
          </div>
          <aside className="grid gap-grid md:grid-cols-2 xl:grid-cols-1" aria-label="This week and progress">
            <ThisWeekCard
              days={week}
              dots={dots}
              today={today}
              selected={calendar ? null : day}
              onSelect={(d) => set({ day: d, view: null, tab: d ? null : params.get("tab") }, true)}
              onShift={(by) => set({ week: weekOffset + by ? String(weekOffset + by) : null, day: null }, true)}
              canBack={weekOffset > -4}
            />
            {!junior && <BySubjectCard rows={getPendingBySubject(items)} onPick={(id) => set({ subject: id, tab: null })} />}
            <div className={cn(!junior && "md:col-span-2 xl:col-span-1")}>
              <OnTimeStreakCard streak={getOnTimeStreak(items, now)} />
            </div>
          </aside>
        </div>

        {/* Phones: a quick photo submit. */}
        <button
          type="button"
          onClick={() => setQuick(true)}
          aria-label="Submit homework with the camera"
          className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] right-4 z-30 grid h-14 w-14 place-items-center rounded-pill bg-primary text-primary-foreground shadow-card-hover transition-transform duration-fast hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 lg:hidden"
        >
          <Camera className="h-6 w-6" />
        </button>
        <QuickSubmitSheet
          open={quick}
          onOpenChange={setQuick}
          items={photoToDo}
          now={now}
          onPick={(id) => {
            setQuick(false);
            navigate(`/student/homework/${id}/submit`);
          }}
        />
        <p className="sr-only" aria-live="polite">
          {shownCount} homework shown
        </p>
      </div>
    </PullToRefresh>
  );
}

/** Month view: due days tinted (overdue, today, to do, handed in); picking a day lists its homework. */
function CalendarView({ items, month, today, selected, onSelect, onMonth, now, junior }: { items: MyHomework[]; month: Date; today: string; selected: string | null; onSelect: (d: string) => void; onMonth: (m: string) => void; now: Date; junior?: boolean }) {
  const format = useFormat();
  const days = useMemo(() => {
    const out: Record<string, { tone: DayTone; label: string }> = {};
    const byDay = new Map<string, MyHomework[]>();
    for (const x of items) byDay.set(x.homework.dueAt.slice(0, 10), [...(byDay.get(x.homework.dueAt.slice(0, 10)) ?? []), x]);
    for (const [d, xs] of byDay) {
      const open = xs.filter(isOpenWork);
      const late = open.some((x) => x.state === "late-open");
      const tone: DayTone = late ? "danger" : open.length && d === today ? "warning" : open.length ? "info" : "success";
      out[d] = { tone, label: open.length ? `${open.length} to do` : `${xs.length} handed in` };
    }
    return out;
  }, [items, today]);
  const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const shown = selected ? items.filter((x) => x.homework.dueAt.slice(0, 10) === selected).sort((a, b) => a.homework.dueAt.localeCompare(b.homework.dueAt)) : [];
  const arrow = "grid h-9 w-9 place-items-center rounded-pill border border-border bg-surface text-fg hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";
  return (
    <>
      <Card
        as="section"
        title={format.date(isoDay(month), { style: "monthYearLong" })}
        icon={CalendarDays}
        actions={
          <span className="flex gap-1.5">
            <button type="button" className={arrow} aria-label="Previous month" onClick={() => onMonth(ym(new Date(month.getFullYear(), month.getMonth() - 1, 1)))}>
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button type="button" className={arrow} aria-label="Next month" onClick={() => onMonth(ym(new Date(month.getFullYear(), month.getMonth() + 1, 1)))}>
              <ChevronRight className="h-4 w-4" />
            </button>
          </span>
        }
      >
        <MonthCalendar
          month={month}
          days={days}
          today={today}
          selected={selected ?? undefined}
          onSelect={onSelect}
          legend={[
            { tone: "danger", label: "Overdue" },
            { tone: "warning", label: "Due today" },
            { tone: "info", label: "To do" },
            { tone: "success", label: "Handed in" },
          ]}
        />
      </Card>
      {selected &&
        (shown.length ? (
          <HomeworkGroups groups={[{ id: "day", label: `Due ${format.date(selected, { style: "weekdayDate" })}`, items: shown }]} now={now} junior={junior} motionKey={selected} />
        ) : (
          <Card className="p-card text-center text-sm text-fg-muted">Nothing is due on {format.date(selected, { style: "weekdayDate" })}.</Card>
        ))}
    </>
  );
}
