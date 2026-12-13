/**
 * Student app › Home (`/student`): the day at a glance. One load gathers the
 * student's own data (`studentHomeService`); the cards are computed from it
 * against the school clock, so Now / Next moves on its own (and follows dev
 * time travel).
 *
 * Layout (wide screens): Now / Next (with today's classes, or the Holiday
 * Plan) beside Upcoming; then My Tasks · My Progress · the next exam; then
 * House · class teacher · Streaks. Medium screens pair the cards by height
 * (Tasks | Exam, Progress | Upcoming); phones stack them, Now first.
 */
import { useMemo, type ReactNode } from "react";

import { HouseDot, OfflineChip, PullToRefresh } from "@/components/student/StudentBits";
import { HolidayPlanCard, HomeHeader, NowCard, TodayClassPills, type PlanItem } from "@/components/student/home/HomeHero";
import { MyTasksCard, UpcomingCard } from "@/components/student/home/HomeLists";
import { ExamCountdownCard, HomeSkeleton, HouseCard, ProgressCard, StreaksCard, TeacherNoteCard } from "@/components/student/home/HomeStats";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { useCompleteTask, useDoneTasks, useSelfTasks, useStudentHome } from "@/hooks/student/useStudentHome";
import { useRefreshStudentApp, useStudentContext } from "@/hooks/student/useStudentApp";
import { useFormat } from "@/hooks/useFormat";
import { useSchoolNow } from "@/hooks/useSchoolNow";
import { useT } from "@/hooks/useT";
import { isoDay } from "@/lib/dates";
import { getExamCountdown, getHouseAndStreaks, getMyProgress, getMyTasks, getNowNext, getUpcoming, timelineOf } from "@/lib/student/home";
import { greetingKey } from "@/lib/student/nowNext";
import { cn } from "@/lib/utils";

export function StudentHomePage() {
  const ctx = useStudentContext();
  const t = useT();
  const format = useFormat();
  const now = useSchoolNow(15_000);
  const today = isoDay(now);
  const home = useStudentHome(today);
  const [done, markDone] = useDoneTasks();
  const [selfTasks] = useSelfTasks();
  const complete = useCompleteTask();
  const refresh = useRefreshStudentApp();
  const junior = ctx.mode === "junior";
  const me = ctx.student;
  const data = home.data;

  const tasks = useMemo(() => (data ? getMyTasks(data, now, done, selfTasks) : { today: [], upcoming: [], overdue: [] }), [data, now, done, selfTasks]);
  const upcoming = useMemo(() => (data ? getUpcoming(data, today, 28) : []), [data, today]);

  if (!me || data === undefined) return ctx.status === "missing" ? <p className="py-16 text-center text-sm text-fg-muted">We couldn't find your student record. Ask the school office to check your account.</p> : <HomeSkeleton />;
  if (data === null) return <p className="py-16 text-center text-sm text-fg-muted">We couldn't load your day. Pull down to try again.</p>;

  const f = ctx.features;
  const state = getNowNext(data, now);
  const holiday = state.state === "holiday";
  const progress = getMyProgress(data, now);
  const exam = junior ? null : getExamCountdown(data, today);
  const hs = getHouseAndStreaks(data, now);
  const periods = timelineOf(data.day);
  const currentId = state.state === "lesson" || state.state === "break" ? (state.current?.id ?? null) : null;

  // Holidays: homework due before school opens again, and a short plan.
  const reopen = data.nextDay?.date ?? null;
  const holidayHomework = [...tasks.today, ...tasks.upcoming, ...tasks.overdue].filter((x) => x.kind === "homework" && (!reopen || x.due.slice(0, 10) <= reopen)).length;
  const readId = `plan:read:${data.holiday?.from ?? today}`;
  const plan: PlanItem[] = [
    ...(f.homework ? [{ id: "plan:homework", label: `Holiday homework (${holidayHomework})`, done: false, to: "/student/homework" }] : []),
    ...(exam ? [{ id: `plan:revise:${exam.id}`, label: `Revise for ${exam.name}`, done: done.has(`plan:revise:${exam.id}`) }] : []),
    { id: readId, label: "Read a story book", done: done.has(readId) },
  ];
  const notice = holiday ? [`No school today${data.holiday ? ` — ${data.holiday.name}` : ""}`, reopen ? `School reopens ${format.date(reopen, { style: "weekdayDay", compact: true })}` : null].filter(Boolean).join(" · ") : null;

  const showTasks = f.homework || (!junior && tasks.today.length + tasks.upcoming.length + tasks.overdue.length > 0);
  const showProgress = f.attendance || (!junior && (f.homework || f.results));
  const note = junior ? null : data.teacherNote;
  const house = junior ? null : hs.house;
  const streaks = !junior && ((f.attendance && hs.attendanceStreak > 0) || (f.homework && hs.homeworkStreak > 0));

  /*
   * One grid, ordered per screen size so the rows line up:
   *   phones  → Now, Tasks, Progress, Upcoming, Exam
   *   md–xl   → Now (full) · Tasks | Exam · Progress | Upcoming
   *   2xl     → Now (⅔) | Upcoming · Tasks | Progress | Exam
   */
  const cards = [
    showTasks && { key: "tasks", order: "order-2 2xl:order-3", el: <MyTasksCard tasks={tasks} today={today} onComplete={(task) => complete.mutate(task)} homeworkOnly={junior} /> },
    showProgress && { key: "progress", order: "order-3 md:order-4", el: <ProgressCard progress={progress} show={{ attendance: f.attendance, homework: f.homework && !junior, results: f.results && !junior }} holiday={holiday} /> },
    { key: "upcoming", order: "order-4 md:order-5 2xl:order-2", el: <UpcomingCard items={upcoming} today={today} simple={junior} /> },
    exam && { key: "exam", order: "order-5 md:order-3 2xl:order-5", el: <ExamCountdownCard exam={exam} /> },
  ].filter(Boolean) as { key: string; order: string; el: ReactNode }[];
  const bottom = [
    house && <HouseCard key="house" house={house} />,
    note && <TeacherNoteCard key="note" note={note} />,
    streaks && <StreaksCard key="streaks" attendance={f.attendance ? hs.attendanceStreak : 0} homework={f.homework ? hs.homeworkStreak : 0} />,
  ].filter(Boolean) as ReactNode[];
  // On two columns an odd card out (always Upcoming, which comes last there) spans the row.
  const odd = cards.length % 2 === 1;
  // On three columns the second row (all but Upcoming) fills its width; the last card takes what is left.
  const row = cards.filter((c) => c.key !== "upcoming");
  const fill = (key: string) => (row.length < 3 && row[row.length - 1]?.key === key ? (row.length === 1 ? "2xl:col-span-3" : "2xl:col-span-2") : null);

  return (
    <PullToRefresh onRefresh={refresh}>
      <div className={cn("space-y-6", junior && "text-base")}>
        <HomeHeader
          greeting={t(greetingKey(now))}
          firstName={me.firstName}
          date={today}
          label={me.label}
          roll={me.roll}
          house={me.house ? <HouseDot name={me.house.name} color={me.house.color} className="text-base" /> : null}
          notice={notice}
          aside={<OfflineChip show={home.fromCache} />}
        />

        <Stagger className="grid gap-grid md:grid-cols-2 2xl:grid-cols-3">
          <StaggerItem className="order-1 flex flex-col gap-grid md:col-span-2">
            <div className="flex-1">
              <NowCard now={state} nextDay={data.nextDay} today={today} tasksLeft={tasks.today.length + tasks.overdue.length} holidayHomework={f.homework ? holidayHomework : 0} junior={junior} />
            </div>
            {holiday ? (
              <HolidayPlanCard items={plan} onTick={markDone} />
            ) : (
              f.timetable && (
                <div className="lg:hidden 2xl:block">
                  <TodayClassPills periods={periods} currentId={currentId} />
                </div>
              )
            )}
          </StaggerItem>
          {cards.map((c) => (
            <StaggerItem key={c.key} className={cn(c.order, odd && c.key === "upcoming" && "md:col-span-2 2xl:col-span-1", fill(c.key))}>
              {c.el}
            </StaggerItem>
          ))}
        </Stagger>

        {bottom.length > 0 && (
          <div className={cn("grid gap-grid md:grid-cols-2", bottom.length === 3 ? "2xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]" : "2xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]")}>
            {bottom.map((card, i) => (
              <StaggerItem key={i} className={cn(bottom.length === 3 && i === 0 && "md:col-span-2 2xl:col-span-1", bottom.length === 1 && "md:col-span-2")}>
                {card}
              </StaggerItem>
            ))}
          </div>
        )}
      </div>
    </PullToRefresh>
  );
}
