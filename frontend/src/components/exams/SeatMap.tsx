import { useMemo, useState } from "react";
import { DndContext, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { motion } from "framer-motion";
import { Presentation } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DURATION, EASE_OUT, shakeX } from "@/lib/motion";
import { subjectBorder, subjectSurface } from "@/lib/timetable/subjectColors";
import { cn } from "@/lib/utils";
import type { ExamRoom, SeatView } from "@/types/exam";

/** Two colour families for the classes sharing a room (checkerboard). */
const CLASS_COLORS = [2, 8, 3, 6];

/**
 * A room's floor plan: the teacher's desk, then rows of desks with the seat
 * number and class. Hover / focus shows the student. Drag one student onto
 * another — or click two seats — to swap them; `canSwap` explains a refusal
 * (e.g. classmates side by side) and the seat shakes.
 */
export function SeatMap({
  room,
  seats,
  canSwap,
  onSwap,
  readOnly,
  wave,
  className,
}: {
  room: ExamRoom;
  seats: SeatView[];
  canSwap?: (a: string, b: string) => string | null;
  onSwap?: (a: string, b: string) => void;
  readOnly?: boolean;
  /** Change to replay the fill-in wave (after regenerating). */
  wave?: number;
  className?: string;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [refused, setRefused] = useState<{ id: string; n: number } | null>(null);
  const [message, setMessage] = useState("");
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }));
  const at = useMemo(() => new Map(seats.map((s) => [`${s.row}|${s.col}`, s])), [seats]);
  const classes = useMemo(() => [...new Set(seats.map((s) => s.classId))], [seats]);
  const colorOf = (classId: string) => CLASS_COLORS[Math.max(0, classes.indexOf(classId)) % CLASS_COLORS.length];

  const trySwap = (a: string, b: string) => {
    if (a === b) return;
    const reason = canSwap?.(a, b) ?? null;
    if (reason) {
      setRefused((r) => ({ id: b, n: (r?.n ?? 0) + 1 }));
      setMessage(reason);
      return;
    }
    setMessage("Seats swapped.");
    onSwap?.(a, b);
  };
  const onDragEnd = (e: DragEndEvent) => {
    const a = String(e.active.id);
    const b = e.over ? String(e.over.id) : null;
    if (b) trySwap(a, b);
  };
  const click = (id: string) => {
    if (readOnly) return;
    if (!picked) {
      setPicked(id);
      setMessage("Seat picked — choose the seat to swap with (Esc to cancel).");
    } else {
      trySwap(picked, id);
      setPicked(null);
    }
  };

  const grid = (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${room.cols}, minmax(2.75rem, 1fr))` }} role="grid" aria-label={`${room.name} seat plan`} onKeyDown={(e) => e.key === "Escape" && setPicked(null)}>
      {Array.from({ length: room.rows }, (_, r) => (
        <div key={r} role="row" className="contents">
          {Array.from({ length: room.cols }, (_, c) => {
            const s = at.get(`${r}|${c}`);
            const n = r * room.cols + c + 1;
            return (
              <div key={c} role="gridcell" className="min-w-0">
                {s ? (
                  <Seat seat={s} n={n} color={colorOf(s.classId)} picked={picked === s.studentId} refused={refused?.id === s.studentId ? refused.n : 0} onClick={() => click(s.studentId)} readOnly={readOnly} delay={(r * room.cols + c) * 0.008} wave={wave ?? 0} />
                ) : (
                  <span className="flex h-10 items-center justify-center rounded-control border border-dashed border-border text-2xs text-fg-muted" aria-label={`Seat ${n}: empty`}>
                    {n}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );

  return (
    <div className={className}>
      <div className="mx-auto mb-2.5 flex w-2/5 min-w-[12rem] items-center justify-center gap-2 rounded-control bg-warning-soft py-1.5 text-sm font-medium text-fg">
        <Presentation className="h-4 w-4" aria-hidden />
        Teacher Desk
      </div>
      <div className="overflow-x-auto pb-1">{readOnly ? grid : <DndContext sensors={sensors} onDragEnd={onDragEnd}>{grid}</DndContext>}</div>
      {/* The how-to is for screen readers; results of a swap (or a refusal) show for everyone. */}
      <p className={cn("text-xs text-fg-muted", message ? "mt-2" : "sr-only")} aria-live="polite">
        {message || (readOnly ? "" : "Drag a student onto another seat, or click two seats, to swap them.")}
      </p>
    </div>
  );
}

function Seat({ seat, n, color, picked, refused, onClick, readOnly, delay, wave }: { seat: SeatView; n: number; color: number; picked: boolean; refused: number; onClick: () => void; readOnly?: boolean; delay: number; wave: number }) {
  const drag = useDraggable({ id: seat.studentId, disabled: readOnly });
  const drop = useDroppable({ id: seat.studentId, disabled: readOnly });
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <motion.button
          key={`${wave}-${refused}`}
          type="button"
          ref={(el) => {
            drag.setNodeRef(el);
            drop.setNodeRef(el);
          }}
          {...drag.attributes}
          {...drag.listeners}
          onClick={onClick}
          variants={shakeX}
          initial={{ opacity: 0, y: 4 }}
          animate={refused ? "shake" : { opacity: 1, y: 0, x: 0 }}
          transition={{ duration: DURATION.fast, ease: EASE_OUT, delay: refused ? 0 : delay }}
          aria-label={`Seat ${n}: ${seat.name}, ${seat.sectionShort}, roll ${seat.roll}${picked ? " (picked)" : ""}`}
          className={cn(
            "flex h-10 w-full touch-none flex-col items-center justify-center rounded-control border text-center leading-tight transition-shadow duration-fast hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
            subjectSurface(color),
            subjectBorder(color),
            picked && "ring-2 ring-primary ring-offset-1 ring-offset-surface",
            drop.isOver && "ring-2 ring-primary",
            drag.isDragging && "opacity-40",
            readOnly ? "cursor-default" : "cursor-grab",
          )}
        >
          <span className="text-body font-semibold leading-4 tabular">{n}</span>
          <span className="text-2xs leading-3">{seat.sectionShort}</span>
        </motion.button>
      </TooltipTrigger>
      <TooltipContent side="top" className="rounded-control border border-border bg-surface px-3 py-2 text-left text-sm text-fg">
        <span className="block font-semibold">
          {seat.name} · {seat.sectionShort}
        </span>
        <span className="block font-normal">
          Roll {seat.roll} · Seat {String.fromCharCode(65 + seat.row)}
          {seat.col + 1}
        </span>
      </TooltipContent>
    </Tooltip>
  );
}
