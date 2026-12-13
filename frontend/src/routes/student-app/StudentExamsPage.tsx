/** Student app › Exams (`/student/exams`): the next exam, my routine and seats, admit card, syllabus, past exams. */
import { useState } from "react";
import { Award, BookCheck, CalendarDays, Check, ChevronRight, CircleDashed, ClipboardList, Clock, FlaskConical, IdCard, MapPin, Printer } from "lucide-react";
import { Link } from "react-router-dom";

import { AdmitCardSheet } from "@/components/exams/AdmitCardSheet";
import { PrintSheet } from "@/components/print/PrintSheet";
import { OfflineChip, PullToRefresh, StudentPageTitle } from "@/components/student/StudentBits";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { useMyExams, useMyResults } from "@/hooks/student/useStudentExams";
import { useRefreshStudentApp, useStudentContext } from "@/hooks/student/useStudentApp";
import { useFormat } from "@/hooks/useFormat";
import { useT } from "@/hooks/useT";
import { usePrint } from "@/hooks/usePrint";
import { useSchoolNow } from "@/hooks/useSchoolNow";
import { isoDay, parseIsoDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { MyExamPlan } from "@/services/student/studentExams";
import type { StudentExamDay } from "@/services/examService";

const daysUntil = (from: string, to: string) => Math.round((parseIsoDay(to).getTime() - parseIsoDay(from).getTime()) / 86_400_000);

/** A small map of the exam room with my seat marked (and named, never colour alone). */
function RoomMap({ seat }: { seat: NonNullable<StudentExamDay["seat"]> }) {
  const cells = Array.from({ length: seat.rows * seat.cols }, (_, i) => ({ row: Math.floor(i / seat.cols), col: i % seat.cols }));
  return (
    <figure className="shrink-0" aria-label={`${seat.room}, seat ${seat.seat}: row ${seat.row + 1}, column ${seat.col + 1}`}>
      <div className="mb-1 h-1 rounded-pill bg-fg-muted/40" title="Front of the room" />
      <div className="grid gap-[2px]" style={{ gridTemplateColumns: `repeat(${seat.cols}, 0.5rem)` }} aria-hidden>
        {cells.map((c) => (
          <span key={`${c.row}-${c.col}`} className={cn("h-2 w-2 rounded-[2px]", c.row === seat.row && c.col === seat.col ? "bg-primary ring-2 ring-primary/40" : "bg-muted")} />
        ))}
      </div>
    </figure>
  );
}

function RoutineDay({ d, first, reportBy }: { d: StudentExamDay; first: boolean; reportBy: string }) {
  const format = useFormat();
  return (
    <li className="flex items-start gap-3 py-3">
      <div className="w-14 shrink-0 rounded-tile bg-primary-soft py-1.5 text-center text-primary">
        <p className="text-[11px] font-semibold uppercase">{format.date(d.date, { style: "weekday" })}</p>
        <p className="text-lg font-bold leading-tight tabular-nums">{format.date(d.date, { style: "day" })}</p>
        <p className="text-[11px]">{format.date(d.date, { style: "month" })}</p>
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="flex flex-wrap items-center gap-2 text-base font-semibold text-fg">
          {d.subject}
          {d.practical && (
            <StatusChip tone="violet" size="sm">
              <FlaskConical aria-hidden className="h-3.5 w-3.5" /> Practical
            </StatusChip>
          )}
        </p>
        <p className="flex items-center gap-1.5 text-sm text-fg-muted">
          <Clock aria-hidden className="h-4 w-4" />
          {format.timeRange(d.start, d.end)} · {d.duration >= 60 ? `${Math.floor(d.duration / 60)} h${d.duration % 60 ? ` ${d.duration % 60} min` : ""}` : `${d.duration} min`}
        </p>
        {first && <p className="text-xs font-medium text-warning">Report by {format.slot(reportBy)}</p>}
        {d.seat ? (
          <div className="flex items-center gap-3">
            <StatusChip tone="brand" size="sm">
              <MapPin aria-hidden className="h-3.5 w-3.5" />
              {d.seat.room} · Seat {d.seat.seat}
            </StatusChip>
            <RoomMap seat={d.seat} />
          </div>
        ) : (
          <p className="text-xs text-fg-muted">Seat plan not out yet</p>
        )}
      </div>
    </li>
  );
}

function ExamHero({ plan, today, onAdmit }: { plan: MyExamPlan; today: string; onAdmit: () => void }) {
  const format = useFormat();
  const left = daysUntil(today, plan.exam.startDate);
  const running = left <= 0;
  return (
    <Card variant="dark-pattern" className="p-card">
      <p className="text-xs font-semibold uppercase tracking-wide opacity-80">{running ? "Exam in progress" : "Next exam"}</p>
      <h2 className="mt-1 text-2xl font-bold">{plan.exam.name}</h2>
      <p className="text-sm opacity-85">{format.dateRange(plan.exam.startDate, plan.exam.endDate, { withYear: true })}</p>
      {!running && (
        <p className="mt-3 text-4xl font-bold tabular-nums" aria-live="polite">
          {left} <span className="text-base font-medium opacity-85">{left === 1 ? "day to go" : "days to go"}</span>
        </p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button asChild variant="secondary" size="lg" className="h-12">
          <a href="#routine">
            <CalendarDays className="h-5 w-5" /> Routine
          </a>
        </Button>
        <Button variant="secondary" size="lg" className="h-12" onClick={onAdmit}>
          <IdCard className="h-5 w-5" /> Admit card
        </Button>
      </div>
    </Card>
  );
}

export function StudentExamsPage() {
  const t = useT();
  const ctx = useStudentContext();
  const now = useSchoolNow(60_000);
  const today = isoDay(now);
  const exams = useMyExams();
  const results = useMyResults(ctx.features.results);
  const refresh = useRefreshStudentApp();
  const [admitOpen, setAdmitOpen] = useState(false);
  const { printing, print } = usePrint();
  const junior = ctx.mode === "junior";

  if (exams.data === undefined)
    return (
      <div aria-busy="true" aria-label="Loading exams" className="space-y-3 pt-2">
        <Skeleton className="h-8 w-28" />
        <Skeleton className="h-48 w-full rounded-card" />
        <Skeleton className="h-64 w-full rounded-card" />
      </div>
    );

  const next = exams.data[0] ?? null;
  const past = [...(results.data ?? [])].reverse();

  return (
    <PullToRefresh onRefresh={refresh}>
      <div className="space-y-4">
        <StudentPageTitle title={t("student.exams")} aside={<OfflineChip show={exams.fromCache} />} />

        {!next ? (
          <EmptyState icon={ClipboardList} title="No exams coming up" description="When your school publishes the next exam routine, it will show here." />
        ) : (
          <>
            <ExamHero plan={next} today={today} onAdmit={() => setAdmitOpen(true)} />

            <Card id="routine" className="scroll-mt-20 p-card">
              <h2 className="text-base font-semibold text-fg">My routine</h2>
              <p className="text-xs text-fg-muted">Your class's papers, with your room and seat once seating is out.</p>
              <ul className="divide-y divide-border/60">
                {next.days.map((d, i) => (
                  <RoutineDay key={`${d.date}-${d.subjectId}`} d={d} first={i === 0} reportBy={next.reportBy} />
                ))}
              </ul>
            </Card>

            {!junior && next.syllabus.length > 0 && (
              <Card className="p-card">
                <h2 className="text-base font-semibold text-fg">What's in the exam</h2>
                <p className="text-xs text-fg-muted">Chapters for each subject. A tick means your class has finished it.</p>
                <div className="mt-2 space-y-1">
                  {next.syllabus.map((s) => {
                    const done = s.chapters.filter((c) => c.covered).length;
                    return (
                      <details key={s.subjectId} className="group rounded-tile border border-border/60">
                        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3 text-sm font-semibold text-fg [&::-webkit-details-marker]:hidden">
                          <span className="flex items-center gap-2">
                            <BookCheck aria-hidden className="h-4 w-4 text-primary" />
                            {s.subject}
                          </span>
                          <span className="flex items-center gap-2 text-xs font-normal text-fg-muted">
                            {done}/{s.chapters.length} covered
                            <ChevronRight aria-hidden className="h-4 w-4 transition-transform group-open:rotate-90" />
                          </span>
                        </summary>
                        <ul className="space-y-1 px-3 pb-3">
                          {s.chapters.map((c) => (
                            <li key={c.id} className="flex items-center gap-2 text-sm text-fg">
                              {c.covered ? <Check aria-label="Covered" className="h-4 w-4 shrink-0 text-success" /> : <CircleDashed aria-label="Not covered yet" className="h-4 w-4 shrink-0 text-fg-muted" />}
                              <span>
                                {c.number}. {c.title}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    );
                  })}
                </div>
              </Card>
            )}

            {exams.data.slice(1).map((p) => (
              <Card key={p.exam.id} className="flex items-center gap-3 p-card">
                <CalendarDays aria-hidden className="h-5 w-5 text-fg-muted" />
                <p className="text-sm text-fg">
                  <b>{p.exam.name}</b> · routine published
                </p>
              </Card>
            ))}
          </>
        )}

        {ctx.features.results && past.length > 0 && (
          <Card className="p-card">
            <h2 className="text-base font-semibold text-fg">Past exams</h2>
            <ul className="mt-1">
              {past.map((r) => (
                <li key={r.examId}>
                  <Link to={`/student/results/${r.examId}`} className="flex min-h-12 items-center justify-between gap-3 rounded-tile px-2 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                    <span className="flex items-center gap-2 text-sm font-medium text-fg">
                      <Award aria-hidden className="h-4 w-4 text-primary" />
                      {r.examName}
                    </span>
                    <span className="flex items-center gap-1 text-sm text-primary">
                      See result <ChevronRight aria-hidden className="h-4 w-4" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>

      {next && (
        <Drawer open={admitOpen} onOpenChange={setAdmitOpen} side="bottom" title="Admit card" description={next.exam.name}>
          {next.admitHeld ? (
            <EmptyState icon={IdCard} title="Contact the office" description="Your admit card is with the school office. Please ask your parent to contact them." />
          ) : next.admitCard ? (
            <div className="space-y-4">
              <AdmitCardSheet card={next.admitCard} qr className="mx-auto max-w-md rounded-tile" />
              <Button variant="primary" size="lg" className="h-12 w-full" onClick={print}>
                <Printer className="h-5 w-5" /> Print or save as PDF
              </Button>
            </div>
          ) : (
            <EmptyState icon={IdCard} title="Not out yet" description="Your admit card will appear here when the school publishes the seat plan." />
          )}
        </Drawer>
      )}
      {printing && next?.admitCard && (
        <PrintSheet title={`${next.exam.name} admit card`}>
          <AdmitCardSheet card={next.admitCard} qr className="mx-auto max-w-md" />
        </PrintSheet>
      )}
    </PullToRefresh>
  );
}
