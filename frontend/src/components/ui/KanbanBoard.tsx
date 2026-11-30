import { useCallback, useState, type ReactNode } from "react";
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, pointerWithin, rectIntersection, useDraggable, useDroppable, useSensor, useSensors, type CollisionDetection, type DragEndEvent, type DragOverEvent, type DragStartEvent } from "@dnd-kit/core";
import { AnimatePresence, motion } from "framer-motion";
import { MoreHorizontal } from "lucide-react";

import { Dropdown } from "@/components/ui/Dropdown";
import { IconButton } from "@/components/ui/icon-button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip, type StatusChipTone } from "@/components/ui/StatusChip";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { liftOnPick, listItemIn, settleSpring } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface KanbanColumnDef<S extends string> {
  id: S;
  title: string;
  tone: StatusChipTone;
  /** Dot / accent before the title. */
  icon?: ReactNode;
  /** Tints the column header band (and the column body, lightly). */
  headerClassName?: string;
  bodyClassName?: string;
}

const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length ? hits : rectIntersection(args);
};

/**
 * Columns of cards (status workflow). Drag a card to another column, or use
 * its "Move to…" menu (keyboard / touch alternative). While dragging, columns
 * that accept the card are highlighted and the others show why not;
 * `onMove` decides what happens (often a confirm dialog). On phones the
 * board becomes status tabs.
 */
export function KanbanBoard<T, S extends string>({
  columns,
  items,
  getId,
  statusOf,
  renderCard,
  canMove,
  onMove,
  label,
  limit = 3,
  itemLabel,
  moreLabel = (count) => `View all ${count} →`,
  menuExtras,
  columnMin = "14rem",
  className,
}: {
  columns: KanbanColumnDef<S>[];
  items: T[];
  getId: (item: T) => string;
  statusOf: (item: T) => S;
  renderCard: (item: T, state: { dragging: boolean }) => ReactNode;
  /** null = allowed; otherwise why not (shown on the column while dragging, and as a disabled menu item). */
  canMove: (item: T, to: S) => string | null;
  onMove: (item: T, to: S) => void;
  /** Accessible name of the board. */
  label: string;
  /** Cards shown per column before "View all". */
  limit?: number;
  itemLabel: (item: T) => string;
  /** Text of the "show the rest" button under a column. */
  moreLabel?: (count: number) => string;
  /** More actions in a card's menu, below the moves. */
  menuExtras?: (item: T) => { label: string; onSelect: () => void }[];
  /** Narrowest a column gets before the board scrolls sideways. */
  columnMin?: string;
  className?: string;
}) {
  const phone = useMediaQuery("(max-width: 767px)");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<S | null>(null);
  const [expanded, setExpanded] = useState<Set<S>>(new Set());
  const [tab, setTab] = useState<S>(columns[0].id);
  const [announce, setAnnounce] = useState("");
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }), useSensor(KeyboardSensor));
  const active = activeId ? items.find((i) => getId(i) === activeId) : undefined;

  const start = (e: DragStartEvent) => setActiveId(String(e.active.id));
  const over = (e: DragOverEvent) => setOverCol((e.over?.id as S | undefined) ?? null);
  const end = (e: DragEndEvent) => {
    const item = items.find((i) => getId(i) === String(e.active.id));
    const to = e.over?.id as S | undefined;
    setActiveId(null);
    setOverCol(null);
    if (!item || !to || to === statusOf(item)) return;
    const reason = canMove(item, to);
    if (reason) {
      setAnnounce(`Can't move ${itemLabel(item)}: ${reason}`);
      return;
    }
    setAnnounce(`${itemLabel(item)} moved to ${columns.find((c) => c.id === to)?.title}.`);
    onMove(item, to);
  };

  /** Screen-reader messages in card and column names (the outcome of a drop is announced below). */
  const nameOf = (id: unknown) => {
    const item = items.find((i) => getId(i) === String(id));
    return item ? itemLabel(item) : "the card";
  };
  const announcements = {
    onDragStart: ({ active: a }: { active: { id: unknown } }) => `Picked up ${nameOf(a.id)}.`,
    onDragOver: ({ over: o }: { over: { id: unknown } | null }) => (o ? `Over ${columns.find((c) => c.id === o.id)?.title}.` : undefined),
    onDragEnd: () => undefined,
    onDragCancel: ({ active: a }: { active: { id: unknown } }) => `Cancelled. ${nameOf(a.id)} stays where it was.`,
  };

  const menuFor = (item: T) => {
    const moves = columns.filter((c) => c.id !== statusOf(item) && !canMove(item, c.id)).map((c) => ({ value: c.id as string, label: c.title }));
    const extras = menuExtras?.(item) ?? [];
    if (!moves.length && !extras.length) return null;
    return (
      <Dropdown
        label={moves.length ? "Move to" : "Actions"}
        align="end"
        onSelect={(value) => {
          const extra = extras.find((x) => `extra:${x.label}` === value);
          if (extra) return extra.onSelect();
          const reason = canMove(item, value as S);
          if (reason) setAnnounce(reason);
          else onMove(item, value as S);
        }}
        items={[...moves, ...extras.map((x, i) => ({ value: `extra:${x.label}`, label: x.label, separated: i === 0 && moves.length > 0 }))]}
        trigger={<IconButton icon={MoreHorizontal} size="xs" variant="ghost" label={`Actions for ${itemLabel(item)}`} />}
      />
    );
  };

  const column = (col: KanbanColumnDef<S>) => {
    const list = items.filter((i) => statusOf(i) === col.id);
    const shown = expanded.has(col.id) || phone ? list : list.slice(0, limit);
    const verdict = active && statusOf(active) !== col.id ? canMove(active, col.id) : undefined;
    return (
      <Column key={col.id} col={col} count={list.length} accepts={active ? (statusOf(active) === col.id ? "home" : verdict ? "no" : "yes") : null} reason={verdict ?? null} isOver={overCol === col.id}>
        <ul className="space-y-2" aria-label={col.title}>
          <AnimatePresence initial={false}>
            {shown.map((item) => (
              <motion.li key={getId(item)} layout variants={listItemIn} initial="hidden" animate="show" exit="exit" transition={settleSpring}>
                <DraggableCard id={getId(item)} menu={menuFor(item)} label={itemLabel(item)}>
                  {renderCard(item, { dragging: activeId === getId(item) })}
                </DraggableCard>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {list.length > shown.length && (
          <button type="button" onClick={() => setExpanded((s) => new Set(s).add(col.id))} className="mt-auto w-full rounded-control pb-0.5 pt-2.5 text-center text-body font-medium text-info hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
            {moreLabel(list.length)}
          </button>
        )}
        {!list.length && <p className="rounded-tile border border-dashed border-border py-6 text-center text-xs text-fg-muted">Nothing here</p>}
      </Column>
    );
  };

  return (
    <div className={className} role="region" aria-label={label}>
      {phone ? (
        <div className="space-y-3">
          <div className="scrollbar-none overflow-x-auto">
            <SegmentedControl ariaLabel="Status" value={tab} onChange={setTab} options={columns.map((c) => ({ value: c.id, label: `${c.title} (${items.filter((i) => statusOf(i) === c.id).length})` }))} />
          </div>
          {column(columns.find((c) => c.id === tab) ?? columns[0])}
        </div>
      ) : (
        <DndContext accessibility={{ announcements }} sensors={sensors} collisionDetection={collision} onDragStart={start} onDragOver={over} onDragEnd={end} onDragCancel={() => setActiveId(null)}>
          <div className="grid gap-3 overflow-x-auto pb-1" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(${columnMin}, 1fr))` }}>
            {columns.map(column)}
          </div>
          <DragOverlay dropAnimation={null}>{active ? <motion.div animate={liftOnPick} className="cursor-grabbing rounded-tile shadow-pop">{renderCard(active, { dragging: false })}</motion.div> : null}</DragOverlay>
        </DndContext>
      )}
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}

function Column<S extends string>({ col, count, accepts, reason, isOver, children }: { col: KanbanColumnDef<S>; count: number; accepts: "yes" | "no" | "home" | null; reason: string | null; isOver: boolean; children: ReactNode }) {
  const { setNodeRef } = useDroppable({ id: col.id });
  return (
    <section
      ref={setNodeRef}
      aria-label={`${col.title}, ${count}`}
      className={cn(
        "relative flex min-h-48 flex-col rounded-card border border-border/60 bg-surface-muted/60 p-2 transition-colors duration-fast",
        col.bodyClassName,
        accepts === "yes" && "border-primary/40 bg-primary-soft/60",
        accepts === "yes" && isOver && "ring-2 ring-primary",
        accepts === "no" && "opacity-60",
        accepts === "no" && isOver && "ring-2 ring-danger",
      )}
    >
      <header className={cn("mb-2 flex items-center gap-2 px-1", col.headerClassName && "-mx-2 -mt-2 rounded-t-card px-3 py-2.5", col.headerClassName)}>
        {col.icon}
        <h3 className="flex-1 truncate text-sm font-semibold text-fg" title={col.title}>{col.title}</h3>
        <StatusChip tone={col.tone} className="tabular">
          <motion.span key={count} initial={{ y: -6, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
            {count}
          </motion.span>
        </StatusChip>
      </header>
      {accepts === "no" && isOver && reason && <p className="mb-2 rounded-control bg-danger-soft px-2 py-1 text-xs text-danger">{reason}</p>}
      {children}
    </section>
  );
}

function DraggableCard({ id, menu, label, children }: { id: string; menu: ReactNode; label: string; children: ReactNode }) {
  // A group, not a button: the card holds its own link and menu. Naming it the activator means
  // Enter on that link follows it, and only the card itself starts a keyboard drag.
  const { setNodeRef, setActivatorNodeRef, listeners, attributes, isDragging } = useDraggable({ id, attributes: { role: "group" } });
  const ref = useCallback(
    (el: HTMLDivElement | null) => {
      setNodeRef(el);
      setActivatorNodeRef(el);
    },
    [setNodeRef, setActivatorNodeRef],
  );
  return (
    <div ref={ref} className={cn("group relative touch-none rounded-tile focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60", isDragging && "opacity-40")} {...attributes} {...listeners} aria-roledescription="draggable card" aria-label={label}>
      {children}
      <div className="absolute right-2 top-2 opacity-0 transition-opacity duration-fast focus-within:opacity-100 group-hover:opacity-100" onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        {menu}
      </div>
    </div>
  );
}
