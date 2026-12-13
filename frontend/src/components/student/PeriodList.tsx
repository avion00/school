/** A student's day as a vertical list of periods, and the sheet a tapped period opens. */
import { useState } from "react";
import { BookOpen, ClipboardList, Coffee, DoorOpen, NotebookPen, UserRound } from "lucide-react";

import { LiveBadge } from "@/components/live/Live";
import { PersonAvatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { StatusChip } from "@/components/ui/StatusChip";
import { useCurrentChapter } from "@/hooks/student/useStudentApp";
import { useFormat } from "@/hooks/useFormat";
import { isBreakSlot, type NowNext } from "@/lib/student/nowNext";
import { subjectDot } from "@/lib/timetable/subjectColors";
import { cn } from "@/lib/utils";
import type { StudentDay, StudentPeriod } from "@/services/student/studentApp";

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";

function ChangeChip({ p }: { p: StudentPeriod }) {
  if (!p.change) return null;
  const text = { substitute: "Changed", room: "Room changed", cancelled: "Cancelled", swap: "Swapped", event: p.change.note || "Event" }[p.change.kind];
  return <StatusChip tone={p.change.kind === "cancelled" ? "danger" : p.change.kind === "event" ? "violet" : "warning"} size="sm">{text}</StatusChip>;
}

/** One period. The current one is expanded: Live chip, progress and a red Now line across it. */
function PeriodRow({ p, now, onOpen, compact }: { p: StudentPeriod; now: NowNext<StudentPeriod> | null; onOpen: (p: StudentPeriod) => void; compact?: boolean }) {
  const format = useFormat();
  const current = now?.current?.id === p.id && now.state === "lesson";
  if (isBreakSlot(p.type) || (!p.subject && p.type !== "class")) {
    return (
      <li className="flex items-center gap-3 rounded-control border border-dashed border-border bg-hatch px-3 py-1.5 text-xs text-fg-muted">
        <Coffee aria-hidden className="h-3.5 w-3.5" />
        <span className="font-medium">{p.type === "lunch" ? "Lunch" : p.type === "assembly" ? "Assembly" : p.name}</span>
        <span className="ml-auto tabular-nums">
          {format.slot(p.start)}–{format.slot(p.end)}
        </span>
      </li>
    );
  }
  if (!p.subject) {
    return (
      <li className="flex min-h-12 items-center gap-3 rounded-tile border border-border/60 px-3 py-2 text-sm text-fg-muted">
        <span className="w-14 shrink-0 tabular-nums">{format.slot(p.start)}</span>
        Free period
      </li>
    );
  }
  return (
    <li className="relative">
      <button
        type="button"
        onClick={() => onOpen(p)}
        aria-current={current ? "time" : undefined}
        className={cn(
          "relative flex w-full items-stretch gap-3 overflow-hidden rounded-tile border text-left transition-colors duration-fast",
          compact ? "min-h-14 p-2.5" : "min-h-16 p-3",
          current ? "border-primary bg-primary-soft shadow-card" : "border-border/70 bg-surface hover:bg-surface-muted",
          p.change?.kind === "cancelled" && "opacity-70",
          focusRing,
        )}
      >
        <span className="flex w-14 shrink-0 flex-col justify-center text-xs tabular-nums text-fg-muted">
          <span className="font-semibold text-fg">{format.slot(p.start)}</span>
          <span>{format.slot(p.end)}</span>
        </span>
        <span aria-hidden className={cn("w-1.5 shrink-0 rounded-pill", subjectDot(p.subject.colorIndex))} />
        <span className="min-w-0 flex-1 space-y-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className={cn("font-semibold text-fg", p.change?.kind === "cancelled" && "line-through")}>{p.subject.name}</span>
            {current && <LiveBadge />}
            <ChangeChip p={p} />
          </span>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-muted">
            {p.teacher && (
              <span className="inline-flex items-center gap-1.5">
                <PersonAvatar name={p.teacher.name} src={p.teacher.photoUrl} size="xs" />
                {p.teacher.name}
              </span>
            )}
            {p.room && (
              <span className="inline-flex items-center gap-1">
                <DoorOpen aria-hidden className="h-3.5 w-3.5" />
                {p.room}
              </span>
            )}
          </span>
          {current && now && (
            <span className="block pt-1">
              <ProgressBar value={now.progress * 100} label={`Ends in ${now.minutesLeft} minutes`} size="sm" />
              <span className="mt-1 block text-xs font-medium text-primary">Ends in {now.minutesLeft} min</span>
            </span>
          )}
        </span>
        {current && now && (
          <span aria-hidden className="pointer-events-none absolute inset-x-0 h-0.5 bg-danger" style={{ top: `${Math.round(now.progress * 100)}%` }}>
            <span className="absolute -left-0.5 -top-[3px] h-2 w-2 rounded-pill bg-danger" />
          </span>
        )}
      </button>
    </li>
  );
}

/** Exam papers on a date: they replace the usual day. */
export function ExamDayCard({ exams }: { exams: StudentDay["exams"] }) {
  const format = useFormat();
  if (!exams.length) return null;
  return (
    <Card title="Exams today" icon={ClipboardList} className="border-warning/40">
      <ul className="space-y-2">
        {exams.map((x) => (
          <li key={x.id} className="flex items-center justify-between gap-3 rounded-control bg-warning-soft px-3 py-2.5 text-sm">
            <span className="font-semibold text-fg">{x.title}</span>
            <span className="tabular-nums text-fg-muted">
              {format.slot(x.start)}–{format.slot(x.end)}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-fg-muted">Your room and seat will show in Exams.</p>
    </Card>
  );
}

export function PeriodList({ day, now, compact }: { day: StudentDay; now: NowNext<StudentPeriod> | null; compact?: boolean }) {
  const [open, setOpen] = useState<StudentPeriod | null>(null);
  if (day.closed) return <EmptyState icon={Coffee} title={`No school${day.reason ? `: ${day.reason}` : ""}`} description="Enjoy your day off 🎉" />;
  if (!day.published) return <EmptyState icon={BookOpen} title="No timetable yet" description="Your class timetable shows here once the school publishes it." />;
  return (
    <>
      <ol className="space-y-2" aria-label="Periods">
        {day.periods.map((p) => (
          <PeriodRow key={p.id} p={p} now={now} onOpen={setOpen} compact={compact} />
        ))}
      </ol>
      <PeriodSheet period={open} onClose={() => setOpen(null)} />
    </>
  );
}

/** Tapped period: subject, teacher, room, homework for it and the chapter the class is on. */
export function PeriodSheet({ period, onClose }: { period: StudentPeriod | null; onClose: () => void }) {
  const format = useFormat();
  const chapter = useCurrentChapter(period?.subject?.id ?? null);
  const p = period;
  return (
    <Drawer open={!!p} onOpenChange={(o) => !o && onClose()} side="bottom" title={p?.subject?.name ?? "Period"} description={p ? `${p.name} · ${format.slot(p.start)}–${format.slot(p.end)}` : undefined}>
      {p && (
        <div className="space-y-4 px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {p.teacher && (
            <div className="flex items-center gap-3">
              <PersonAvatar name={p.teacher.name} src={p.teacher.photoUrl} size="lg" />
              <div className="min-w-0">
                <p className="font-semibold text-fg">{p.teacher.name}</p>
                <p className="text-sm text-fg-muted">{p.change?.kind === "substitute" ? `Covering today${p.change.usualTeacher ? ` for ${p.change.usualTeacher}` : ""}` : "Teacher"}</p>
              </div>
            </div>
          )}
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-control bg-surface-muted p-3">
              <dt className="flex items-center gap-1.5 text-xs text-fg-muted">
                <DoorOpen aria-hidden className="h-3.5 w-3.5" /> Room
              </dt>
              <dd className="mt-0.5 font-semibold text-fg">{p.room ?? "—"}</dd>
            </div>
            <div className="rounded-control bg-surface-muted p-3">
              <dt className="flex items-center gap-1.5 text-xs text-fg-muted">
                <UserRound aria-hidden className="h-3.5 w-3.5" /> Today
              </dt>
              <dd className="mt-0.5 font-semibold text-fg">{p.change ? <ChangeChip p={p} /> : "As usual"}</dd>
            </div>
          </dl>
          <section>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-fg">
              <BookOpen aria-hidden className="h-4 w-4 text-primary" /> Being taught now
            </h3>
            {chapter.data ? (
              <div className="mt-1.5 space-y-1.5">
                <p className="text-sm text-fg">
                  Chapter {chapter.data.number}: <span className="font-medium">{chapter.data.title}</span>
                </p>
                <ProgressBar value={chapter.data.done} max={chapter.data.total} label={`${chapter.data.done} of ${chapter.data.total} chapters done`} />
                <p className="text-xs text-fg-muted">
                  {chapter.data.done} of {chapter.data.total} chapters done · {chapter.data.unit}
                </p>
              </div>
            ) : (
              <p className="mt-1 text-sm text-fg-muted">{chapter.isLoading ? "Loading…" : "No syllabus plan for this subject yet."}</p>
            )}
          </section>
          <section>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-fg">
              <NotebookPen aria-hidden className="h-4 w-4 text-primary" /> Homework
            </h3>
            <p className="mt-1 text-sm text-fg-muted">No homework for {p.subject?.name ?? "this subject"} today 🎉</p>
          </section>
        </div>
      )}
    </Drawer>
  );
}
