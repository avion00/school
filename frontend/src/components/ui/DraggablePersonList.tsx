import { useMemo, useState } from "react";
import { useDraggable } from "@dnd-kit/core";
import { GripVertical } from "lucide-react";

import { PersonAvatar } from "@/components/ui/avatar";
import { SearchField } from "@/components/ui/FilterBar";
import { WorkloadBar } from "@/components/ui/WorkloadBar";
import { cn } from "@/lib/utils";

export interface ListPerson {
  id: string;
  name: string;
  photoUrl?: string | null;
  subtitle: string;
  used: number;
  limit: number;
  /** Greyed out with a reason (e.g. "Busy in this period"); can't be picked. */
  disabledReason?: string;
}

/** Drag payload for a person dragged out of the list. */
export interface PersonDragData {
  personId: string;
}

function Row({ person, mode, onPick, highlighted, stacked }: { person: ListPerson; mode: "drag" | "pick"; onPick?: (id: string) => void; highlighted?: boolean; stacked?: boolean }) {
  const drag = useDraggable({ id: `person:${person.id}`, data: { personId: person.id } satisfies PersonDragData, disabled: mode !== "drag" });
  const bar = <WorkloadBar used={person.used} limit={person.limit} compact name={person.name} className={stacked ? "mt-1.5 gap-2" : "w-24 shrink-0 gap-2"} />;
  const body = (
    <>
      <PersonAvatar name={person.name} src={person.photoUrl} size="md" />
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-sm font-medium text-fg">{person.name}</span>
        <span className="block truncate text-xs text-fg-muted">{person.disabledReason ?? person.subtitle}</span>
        {stacked && bar}
      </span>
      {!stacked && bar}
    </>
  );
  if (mode === "pick") {
    return (
      <button
        type="button"
        disabled={Boolean(person.disabledReason)}
        onClick={() => onPick?.(person.id)}
        className="flex w-full items-center gap-3 rounded-tile px-2 py-2.5 transition-colors duration-fast hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {body}
      </button>
    );
  }
  return (
    <div
      ref={drag.setNodeRef}
      {...drag.attributes}
      {...drag.listeners}
      aria-roledescription="draggable teacher"
      aria-label={`${person.name}, ${person.used} of ${person.limit} periods. Press space to pick up, then move to a class cell.`}
      className={cn(
        "flex touch-none cursor-grab items-center gap-3 rounded-tile px-2 py-2.5 transition-[opacity,background-color] duration-fast hover:bg-surface-muted active:cursor-grabbing",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
        drag.isDragging && "opacity-40",
        highlighted && "bg-primary-soft",
      )}
    >
      {body}
      <GripVertical className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden />
    </div>
  );
}

/**
 * People with their workload: drag one onto a drop target (`mode="drag"`,
 * inside a dnd-kit DndContext), or pick one with a click (`mode="pick"`,
 * e.g. in a dialog: the keyboard and touch alternative to dragging).
 */
export function DraggablePersonList({
  people,
  mode = "drag",
  onPick,
  highlightIds = [],
  searchLabel = "Search teachers",
  stacked,
  className,
  listClassName,
}: {
  people: ListPerson[];
  mode?: "drag" | "pick";
  onPick?: (id: string) => void;
  highlightIds?: string[];
  searchLabel?: string;
  /** Workload bar under the name, for narrow panels. */
  stacked?: boolean;
  className?: string;
  listClassName?: string;
}) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle ? people.filter((p) => `${p.name} ${p.subtitle}`.toLowerCase().includes(needle)) : people;
  }, [people, q]);
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <SearchField value={q} onChange={setQ} placeholder="Search teachers…" label={searchLabel} delay={0} />
      <div className={cn("scrollbar-auto -mr-2 max-h-[34rem] min-h-0 space-y-0.5 overflow-y-auto pr-1", listClassName)}>
        {shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-fg-muted">No teachers match.</p>
        ) : (
          shown.map((p) => <Row key={p.id} person={p} mode={mode} onPick={onPick} highlighted={highlightIds.includes(p.id)} stacked={stacked} />)
        )}
      </div>
    </div>
  );
}
