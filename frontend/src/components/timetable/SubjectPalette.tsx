import { useDraggable } from "@dnd-kit/core";
import { Check, GripVertical } from "lucide-react";

import { subjectBorder, subjectSurface } from "@/lib/timetable/subjectColors";
import { cn } from "@/lib/utils";
import type { SubjectInfo } from "@/types/timetable";

import { SubjectDot } from "./LessonBlock";
import { useTimetableDnd, type TimetableDragItem } from "./dndContext";

export interface PaletteItem {
  subject: SubjectInfo;
  placed: number;
  required: number;
}

/**
 * The class's subjects with how many periods are placed ("Math 5/6", ✓ when
 * complete). In edit mode a chip can be dragged onto a free period, or chosen
 * (click / Enter) and then placed by clicking a free period.
 */
export function SubjectPalette({
  items,
  editable = false,
  selectedId = null,
  onSelect,
  className,
}: {
  items: PaletteItem[];
  editable?: boolean;
  /** Subject chosen for click-to-place. */
  selectedId?: string | null;
  onSelect?: (subjectId: string | null) => void;
  className?: string;
}) {
  const dnd = useTimetableDnd();
  return (
    <ul className={cn("grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-1", className)} aria-label="Subjects and periods placed">
      {items.map((it) =>
        editable && dnd ? (
          <DraggableChip key={it.subject.id} item={it} selected={selectedId === it.subject.id} onSelect={onSelect} />
        ) : (
          <li key={it.subject.id}>
            <Chip item={it} />
          </li>
        ),
      )}
    </ul>
  );
}

function Chip({ item, selected, handle }: { item: PaletteItem; selected?: boolean; handle?: boolean }) {
  const done = item.placed >= item.required;
  const over = item.placed > item.required;
  return (
    <span
      className={cn(
        "flex w-full items-center gap-2 rounded-control border px-2.5 py-2 text-sm",
        subjectSurface(item.subject.colorIndex),
        subjectBorder(item.subject.colorIndex),
        selected && "ring-2 ring-primary ring-offset-1 ring-offset-surface",
      )}
    >
      {handle && <GripVertical className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden />}
      {!handle && <SubjectDot colorIndex={item.subject.colorIndex} />}
      <span className="min-w-0 flex-1 truncate font-medium">{item.subject.name}</span>
      <span className={cn("tabular text-xs", over && "font-semibold text-danger")}>
        {item.placed}/{item.required}
      </span>
      {done && !over && <Check className="h-3.5 w-3.5 shrink-0" aria-label="All periods placed" />}
    </span>
  );
}

function DraggableChip({ item, selected, onSelect }: { item: PaletteItem; selected: boolean; onSelect?: (subjectId: string | null) => void }) {
  const data: TimetableDragItem = { kind: "subject", subjectId: item.subject.id };
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: `subject:${item.subject.id}`, data });
  return (
    <li>
      <button
        ref={setNodeRef}
        type="button"
        {...attributes}
        {...listeners}
        aria-pressed={selected}
        aria-label={`${item.subject.name}: ${item.placed} of ${item.required} periods placed. ${selected ? "Chosen — click a free period to add it." : "Drag to a free period, or choose and click one."}`}
        onClick={() => onSelect?.(selected ? null : item.subject.id)}
        className={cn("w-full cursor-grab touch-none rounded-control text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:cursor-grabbing", isDragging && "opacity-40")}
      >
        <Chip item={item} selected={selected} handle />
      </button>
    </li>
  );
}
