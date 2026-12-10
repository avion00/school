/** A vertical list reordered by dragging its handle, or with the keyboard (space, arrows, space). */
import type { ReactNode } from "react";
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";

import { cn } from "@/lib/utils";

function Row({ id, label, disabled, children, className }: { id: string; label: string; disabled?: boolean; children: ReactNode; className?: string }) {
  const sortable = useSortable({ id, disabled });
  return (
    <li
      ref={sortable.setNodeRef}
      style={{ transform: CSS.Translate.toString(sortable.transform), transition: sortable.transition }}
      className={cn("relative flex items-start gap-2 bg-card", sortable.isDragging && "z-10 rounded-tile shadow-pop", className)}
    >
      {!disabled && (
        <button type="button" aria-label={`Reorder ${label}`} className="mt-1 shrink-0 cursor-grab touch-none rounded-control p-1 text-fg-muted hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50" {...sortable.attributes} {...sortable.listeners}>
          <GripVertical className="h-4 w-4" aria-hidden />
        </button>
      )}
      <div className="min-w-0 flex-1">{children}</div>
    </li>
  );
}

export function SortableList<T extends { id: string }>({
  items,
  labelOf,
  render,
  onReorder,
  disabled,
  className,
  itemClassName,
}: {
  items: T[];
  labelOf: (item: T) => string;
  render: (item: T) => ReactNode;
  onReorder: (ids: string[]) => void;
  disabled?: boolean;
  className?: string;
  itemClassName?: string;
}) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const ids = items.map((i) => i.id);
  const end = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) onReorder(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={end}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul className={className}>
          {items.map((item) => (
            <Row key={item.id} id={item.id} label={labelOf(item)} disabled={disabled} className={itemClassName}>
              {render(item)}
            </Row>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
