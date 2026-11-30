import { Coffee, Moon, Repeat2 } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

import { LiveBadge } from "@/components/live/Live";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { formatTime } from "@/lib/attendance";
import { listItemIn } from "@/lib/motion";
import { subjectBorder, subjectSurface } from "@/lib/timetable/subjectColors";
import { cn } from "@/lib/utils";
import type { HappeningNow, LessonView } from "@/types/timetable";

import { shortTeacher } from "./meta";

/**
 * What is running right now: the slot with its progress and time left, the
 * next slot, and a scrolling strip of the lessons in progress (substitutes
 * marked). Breaks and out-of-school times show a calm message instead.
 */
export function HappeningNowStrip({ now, onLessonClick, className }: { now: HappeningNow; onLessonClick?: (l: LessonView) => void; className?: string }) {
  const { slot, next } = now;
  const inClass = slot?.type === "class";
  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <LiveBadge label={inClass ? "Now" : "Live"} />
        <p className="text-sm font-semibold text-fg">
          {slot ? slot.name : now.isSchoolDay ? (next ? "Before school" : "School is over") : "No school today"}
          {slot && <span className="ml-2 font-normal tabular text-fg-muted">{formatTime(slot.start)} – {formatTime(slot.end)}</span>}
        </p>
        {slot && (
          <div className="flex min-w-[10rem] flex-1 items-center gap-3">
            <ProgressBar value={now.progress * 100} size="xs" label={`${slot.name}: ${Math.round(now.progress * 100)}% done`} className="flex-1" />
            <span className="shrink-0 text-xs tabular text-fg-muted">{now.minutesLeft} min left</span>
          </div>
        )}
        {next && <p className="text-xs text-fg-muted">Next: <span className="font-medium text-fg">{next.name}</span> at {formatTime(next.start)}</p>}
      </div>

      {inClass ? (
        <ul className="flex snap-x gap-2 overflow-x-auto pb-1" aria-label={`Lessons in ${slot.name}`}>
          <AnimatePresence initial={false}>
            {now.lessons.map((l) => {
              const sub = l.adjustment?.type === "substitution";
              return (
                <motion.li key={l.id} variants={listItemIn} initial="hidden" animate="show" exit="exit" layout className="snap-start">
                  <button
                    type="button"
                    onClick={() => onLessonClick?.(l)}
                    className={cn(
                      "flex w-32 flex-col gap-0.5 rounded-tile border px-3 py-2 text-left transition-shadow duration-fast hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      subjectSurface(l.subject.colorIndex),
                      subjectBorder(l.subject.colorIndex),
                      sub && "border-dashed",
                    )}
                    aria-label={`${l.section.short}: ${l.subject.name} with ${l.teacher?.name ?? "no teacher"}${sub ? " (substitute)" : ""}${l.room ? `, ${l.room.name}` : ""}`}
                  >
                    <span className="flex items-center justify-between text-sm font-semibold">
                      {l.section.short}
                      {sub && <Repeat2 className="h-3.5 w-3.5" aria-hidden />}
                    </span>
                    <span className="truncate text-xs">{l.subject.name}</span>
                    <span className="truncate text-2xs opacity-80">{shortTeacher(l.teacher?.name)}</span>
                  </button>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      ) : (
        <p className="flex items-center gap-2 rounded-tile bg-surface-muted px-3 py-3 text-sm text-fg-muted">
          {slot ? <Coffee className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
          {slot ? `${slot.name} — classes resume at ${formatTime(slot.end)}.` : next ? `First bell at ${formatTime(next.start)}.` : "Nothing running right now."}
        </p>
      )}
    </div>
  );
}
