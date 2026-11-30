import { forwardRef, type HTMLAttributes } from "react";
import { AlertTriangle, Lock, Plus, Repeat2 } from "lucide-react";

import { subjectBorder, subjectDot, subjectSurface } from "@/lib/timetable/subjectColors";
import { cn } from "@/lib/utils";
import type { LessonView } from "@/types/timetable";

import { shortTeacher } from "./meta";

export type LessonBlockDensity = "normal" | "compact";

export interface LessonBlockProps extends HTMLAttributes<HTMLDivElement> {
  lesson: LessonView;
  density?: LessonBlockDensity;
  /** Second line: teacher (class views) or class (teacher / room views). */
  secondary?: "teacher" | "class" | "none";
  showRoom?: boolean;
  /** Following the pointer while dragged (drag overlay). */
  ghost?: boolean;
  /** The original stays in place, faded, while its ghost is dragged. */
  dragging?: boolean;
  /** Picked up with the keyboard (Enter / Space). */
  picked?: boolean;
  /** Custom second line instead of teacher / class ("10:00–1:00 · 75"). */
  detail?: string;
  /** stacked (default) · centered: two centred lines · inline: one line "Math · 10:00–1:00 · 75". */
  layout?: "stacked" | "centered" | "inline";
  /** Outlined in the warning colour instead of the subject's (e.g. waiting for approval). */
  pending?: boolean;
  /** A short label at the end ("Practical"). */
  tag?: string;
}

/**
 * One lesson in a timetable cell: subject colour, teacher (or class) and room.
 * Marks a substitute today (dashed edge + icon), a conflict (danger ring +
 * icon, reason for screen readers) and a locked lesson (lock icon). Purely
 * visual: the grid adds drag, click and keyboard behaviour around it.
 */
export const LessonBlock = forwardRef<HTMLDivElement, LessonBlockProps>(function LessonBlock(
  { lesson, density = "normal", secondary = "teacher", showRoom = true, ghost, dragging, picked, detail, layout = "stacked", pending, tag, className, ...props },
  ref,
) {
  const sub = lesson.adjustment?.type === "substitution";
  const roomChange = lesson.adjustment?.type === "room-change";
  const compact = density === "compact";
  const second = detail ?? (secondary === "teacher" ? shortTeacher(lesson.teacher?.name) : secondary === "class" ? lesson.section.short : null);
  return (
    <div
      ref={ref}
      className={cn(
        "relative flex h-full min-w-0 flex-col justify-center overflow-hidden rounded-control border text-left",
        compact ? "gap-0 px-1.5 py-1" : "gap-0.5 px-2.5 py-1.5",
        layout === "centered" && "items-center px-0.5 text-center",
        layout === "inline" && "flex-row items-center justify-start gap-1 py-0",
        pending ? "border-warning bg-warning-soft text-fg" : cn(subjectSurface(lesson.subject.colorIndex), subjectBorder(lesson.subject.colorIndex)),
        sub && "border-dashed",
        lesson.conflict && "ring-2 ring-danger ring-offset-1 ring-offset-surface",
        picked && "ring-2 ring-primary ring-offset-1 ring-offset-surface",
        ghost && "shadow-pop",
        dragging && "opacity-40",
        className,
      )}
      {...props}
    >
      <span className={cn("flex max-w-full items-center gap-1 font-semibold leading-tight", compact && layout === "stacked" ? "text-2xs" : "text-xs")}>
        <span className="truncate">{compact && layout !== "inline" ? lesson.subject.short : lesson.subject.name}</span>
        {lesson.locked && <Lock className="h-3 w-3 shrink-0 opacity-70" aria-hidden />}
        {sub && <Repeat2 className="h-3 w-3 shrink-0" aria-hidden />}
        {lesson.conflict && <AlertTriangle className="ml-auto h-3.5 w-3.5 shrink-0 text-danger" aria-hidden />}
      </span>
      {second && (
        <span className={cn("max-w-full truncate leading-tight", layout === "inline" ? "text-xs font-medium" : "text-2xs opacity-80", layout === "centered" && "tracking-tight")}>
          {layout === "inline" && <span aria-hidden>· </span>}
          {sub && secondary === "teacher" && !detail ? `Sub: ${shortTeacher(lesson.teacher?.name)}` : second}
        </span>
      )}
      {tag && <span className="ml-auto shrink-0 rounded-sm bg-surface/80 px-1 text-2xs font-semibold leading-4 text-fg">{tag}</span>}
      {showRoom && !compact && lesson.room && (
        <span className={cn("truncate text-2xs leading-tight opacity-70", roomChange && "font-semibold opacity-100")}>{lesson.room.name}</span>
      )}
    </div>
  );
});

/** Legend dot in a subject's colour. */
export function SubjectDot({ colorIndex, className }: { colorIndex: number; className?: string }) {
  return <span aria-hidden className={cn("inline-block h-2.5 w-2.5 shrink-0 rounded-pill", subjectDot(colorIndex), className)} />;
}

/** An empty cell in edit mode: "+ Add". */
export function EmptyLessonSlot({ label = "Add", compact, className, ...props }: HTMLAttributes<HTMLSpanElement> & { label?: string; compact?: boolean }) {
  return (
    <span
      className={cn(
        "flex h-full w-full items-center justify-center gap-1 rounded-control border border-dashed border-border text-2xs font-medium text-fg-muted transition-colors duration-fast group-hover:border-primary/50 group-hover:text-primary",
        className,
      )}
      {...props}
    >
      <Plus className="h-3.5 w-3.5" aria-hidden />
      {!compact && label}
    </span>
  );
}
