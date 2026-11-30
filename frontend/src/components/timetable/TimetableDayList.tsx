import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { formatTime } from "@/lib/attendance";
import { cn } from "@/lib/utils";
import type { LessonView, SchoolDay, Slot } from "@/types/timetable";

import { EmptyLessonSlot, LessonBlock } from "./LessonBlock";
import { DAY_SHORT, slotShort } from "./meta";

/**
 * Phone layout of a weekly timetable: day tabs and the chosen day's periods as
 * a vertical list (breaks as thin hatched rows). Tap a lesson for details; in
 * edit mode tap an empty period to add one.
 */
export function TimetableDayList({
  days,
  day,
  onDayChange,
  slots,
  lessonAt,
  today,
  currentSlotId,
  editable,
  secondary = "teacher",
  onLessonClick,
  onEmptyClick,
  className,
}: {
  days: SchoolDay[];
  day: SchoolDay;
  onDayChange: (d: SchoolDay) => void;
  /** All slots of the chosen day, in order. */
  slots: Slot[];
  lessonAt: (day: SchoolDay, slotId: string) => LessonView | null;
  today?: SchoolDay | null;
  currentSlotId?: string | null;
  editable?: boolean;
  secondary?: "teacher" | "class" | "none";
  onLessonClick?: (l: LessonView, anchor: HTMLElement) => void;
  onEmptyClick?: (slotId: string, anchor: HTMLElement) => void;
  className?: string;
}) {
  const classSlots = slots.filter((s) => s.type === "class");
  return (
    <div className={cn("space-y-3", className)}>
      <SegmentedControl
        ariaLabel="Day"
        value={String(day)}
        onChange={(v) => onDayChange(Number(v) as SchoolDay)}
        options={days.map((d) => ({ value: String(d), label: d === today ? `${DAY_SHORT[d]} •` : DAY_SHORT[d], srLabel: d === today ? `${DAY_SHORT[d]} (today)` : undefined }))}
      />
      <ol className="space-y-1.5">
        {slots.map((slot) => {
          if (slot.type !== "class") {
            return (
              <li key={slot.id} className="flex items-center gap-3 rounded-control bg-hatch px-3 py-1 text-2xs font-medium text-fg-muted">
                <span className="tabular">{formatTime(slot.start)}</span>
                {slot.name}
              </li>
            );
          }
          const lesson = lessonAt(day, slot.id);
          const live = day === today && slot.id === currentSlotId;
          return (
            <li key={slot.id} className={cn("grid grid-cols-[3.5rem_minmax(0,1fr)] items-stretch gap-2", live && "rounded-control ring-2 ring-danger/60 ring-offset-2 ring-offset-surface")}>
              <span className="flex flex-col justify-center text-xs">
                <span className="font-semibold text-fg">{slotShort(slot, classSlots)}</span>
                <span className="tabular text-fg-muted">{formatTime(slot.start)}</span>
              </span>
              <button
                type="button"
                className="h-16 min-w-0 rounded-control text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                disabled={!lesson && !editable}
                onClick={(e) => (lesson ? onLessonClick?.(lesson, e.currentTarget) : onEmptyClick?.(slot.id, e.currentTarget))}
                aria-label={lesson ? `${slotShort(slot, classSlots)}: ${lesson.subject.name}` : `${slotShort(slot, classSlots)}: free${editable ? ", add a lesson" : ""}`}
              >
                {lesson ? (
                  <LessonBlock lesson={lesson} secondary={secondary} />
                ) : editable ? (
                  <EmptyLessonSlot />
                ) : (
                  <span className="flex h-full items-center rounded-control border border-dashed border-border px-3 text-xs text-fg-muted">Free</span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
