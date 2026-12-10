/**
 * One column per optional subject. Students are dragged between columns, or
 * moved from their menu (keyboard and phones).
 */
import { useState } from "react";
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { motion } from "framer-motion";
import { Clock, MoreVertical } from "lucide-react";

import { CapacityBar, SubjectDot } from "@/components/academics/shared";
import { Dropdown } from "@/components/ui/Dropdown";
import { IconButton } from "@/components/ui/icon-button";
import { useFormat } from "@/hooks/useFormat";
import { useBreakpoint } from "@/hooks/useMediaQuery";
import { liftOnPick } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface BoardStudent {
  id: string;
  name: string;
  roll: number;
  section: string;
  subjectId: string | null;
  /** Asked for but not allocated (waiting list). */
  requestedSubjectId: string | null;
  status: string | null;
}

export interface BoardSubject {
  id: string;
  name: string;
  colorIndex: number;
  taken: number;
}

const NONE = "none";

function Card({ student, subjects, editable, onMove, lifted }: { student: BoardStudent; subjects: BoardSubject[]; editable: boolean; onMove?: (subjectId: string | null) => void; lifted?: boolean }) {
  const waiting = student.status === "waitlisted";
  const wanted = subjects.find((s) => s.id === student.requestedSubjectId);
  return (
    <motion.div animate={lifted ? liftOnPick : { scale: 1, y: 0 }} className={cn("flex items-center gap-2 rounded-control border border-border bg-surface px-2.5 py-1.5", lifted && "shadow-pop")}>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-fg">{student.name}</span>
        <span className="block text-xs text-fg-muted">
          {student.section} · roll {student.roll}
          {wanted && (
            <span className="ml-1 inline-flex items-center gap-0.5 text-warning">
              <Clock className="h-3 w-3" aria-hidden />
              {waiting ? "waiting for" : "asked for"} {wanted.name}
            </span>
          )}
        </span>
      </span>
      {editable && onMove && (
        <span onPointerDown={(e) => e.stopPropagation()}>
          <Dropdown
            label="Move to"
            value={student.subjectId ?? NONE}
            items={[...subjects.map((s) => ({ value: s.id, label: s.name })), { value: NONE, label: "No subject" }]}
            onSelect={(v) => onMove(v === NONE ? null : v)}
            trigger={<IconButton icon={MoreVertical} label={`Move ${student.name}`} size="xs" variant="ghost" />}
          />
        </span>
      )}
    </motion.div>
  );
}

function Draggable(props: Parameters<typeof Card>[0]) {
  const drag = useDraggable({ id: props.student.id, disabled: !props.editable });
  return (
    <li ref={drag.setNodeRef} {...drag.listeners} {...drag.attributes} className={cn("touch-manipulation rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50", props.editable && "cursor-grab", drag.isDragging && "opacity-40")}>
      <Card {...props} />
    </li>
  );
}

function Column({ id, title, color, students, subjects, capacity, taken, editable, onMove }: { id: string; title: string; color?: number; students: BoardStudent[]; subjects: BoardSubject[]; capacity: number | null; taken: number; editable: boolean; onMove: (studentId: string, subjectId: string | null) => void }) {
  const format = useFormat();
  const drop = useDroppable({ id, disabled: !editable });
  return (
    <section ref={drop.setNodeRef} aria-label={`${title}: ${taken} students`} className={cn("flex min-w-[15rem] flex-1 flex-col rounded-tile border bg-surface-muted/50 p-2.5 transition-colors duration-fast", drop.isOver ? "border-primary bg-primary-soft" : "border-border")}>
      <header className="mb-2 px-1">
        <h4 className="flex items-center gap-2 text-sm font-semibold text-fg">
          {color ? <SubjectDot colorIndex={color} /> : null}
          <span className="min-w-0 flex-1 truncate">{title}</span>
          <span className="tabular text-fg-muted">{format.number(taken)}</span>
        </h4>
        {capacity !== null && id !== NONE && <CapacityBar students={taken} capacity={capacity} showText size="xs" className="mt-1.5" />}
      </header>
      <ul className="max-h-[28rem] space-y-1.5 overflow-y-auto p-0.5">
        {students.map((s) => (
          <Draggable key={s.id} student={s} subjects={subjects} editable={editable} onMove={(subjectId) => onMove(s.id, subjectId)} />
        ))}
        {!students.length && <li className="rounded-control border border-dashed border-border px-3 py-4 text-center text-xs text-fg-muted">{editable ? "Drop students here" : "No students"}</li>}
      </ul>
    </section>
  );
}

export function ChoiceBoard({ subjects, students, capacity, editable, onMove }: { subjects: BoardSubject[]; students: BoardStudent[]; capacity: number | null; editable: boolean; onMove: (studentId: string, subjectId: string | null) => void }) {
  const [dragging, setDragging] = useState<string | null>(null);
  const wide = useBreakpoint("sm");
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));
  const unchosen = students.filter((s) => !s.subjectId);
  const active = students.find((s) => s.id === dragging);

  const end = ({ active: item, over }: DragEndEvent) => {
    setDragging(null);
    if (!over) return;
    const student = students.find((s) => s.id === item.id);
    const target = over.id === NONE ? null : String(over.id);
    if (student && student.subjectId !== target) onMove(student.id, target);
  };

  return (
    <DndContext sensors={sensors} onDragStart={(e) => setDragging(String(e.active.id))} onDragCancel={() => setDragging(null)} onDragEnd={end}>
      <div className={cn("flex gap-3", wide ? "overflow-x-auto pb-1" : "flex-col")}>
        {subjects.map((s) => (
          <Column key={s.id} id={s.id} title={s.name} color={s.colorIndex} students={students.filter((x) => x.subjectId === s.id)} subjects={subjects} capacity={capacity} taken={s.taken} editable={editable} onMove={onMove} />
        ))}
        {unchosen.length > 0 && <Column id={NONE} title="Not chosen" students={unchosen} subjects={subjects} capacity={null} taken={unchosen.length} editable={editable} onMove={onMove} />}
      </div>
      <DragOverlay>{active ? <Card student={active} subjects={subjects} editable={false} lifted /> : null}</DragOverlay>
    </DndContext>
  );
}
