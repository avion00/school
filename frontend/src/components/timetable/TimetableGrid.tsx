import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { LayoutGroup, motion } from "framer-motion";

import { useWindowedRows } from "@/hooks/useWindowedRows";
import { formatTime } from "@/lib/attendance";
import { settleSpring, shakeX } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { LessonView, MoveCheck, Slot } from "@/types/timetable";

import { EmptyLessonSlot, LessonBlock, type LessonBlockDensity, type LessonBlockProps } from "./LessonBlock";
import { cellId, describeLesson, slotShort } from "./meta";
import { NowLine } from "./NowLine";
import { useTimetableDnd, type GridTarget, type TimetableDragItem } from "./dndContext";

export interface TimetableGridRow {
  id: string;
  label: ReactNode;
  sub?: ReactNode;
  /** "Monday", "Class 8A" (screen readers). */
  ariaLabel: string;
  /** Today's row (class / teacher views) — highlighted. */
  current?: boolean;
  /** Before the label (an avatar). */
  leading?: ReactNode;
  /** Greyed row (a teacher on leave). */
  muted?: boolean;
}

export interface TimetableNow {
  slotId: string;
  /** 0–1 through the slot. */
  progress: number;
  /** "10:20 AM" */
  label: string;
  /** Only over this row (days as rows); across every row when absent. */
  rowId?: string | null;
}

export interface TimetableGridProps {
  /** Accessible name of the grid. */
  caption: string;
  /** Every slot of the reference day, in order; breaks become narrow hatched columns. */
  columns: Slot[];
  rows: TimetableGridRow[];
  lessonAt: (rowId: string, slotId: string) => LessonView | null;
  /** Does this row have this period at all (Friday stops after P6)? */
  isOpen?: (rowId: string, slotId: string) => boolean;
  /** Edit mode: drag to move / swap, "+ Add" on empty periods (needs a `TimetableDnd` around it). */
  editable?: boolean;
  density?: LessonBlockDensity;
  secondary?: LessonBlockProps["secondary"];
  showRoom?: boolean;
  /** Empty periods in view mode: hatched "Free" (teacher views) or blank. */
  freeStyle?: "hatched" | "blank";
  /** Lessons faded out by a filter (teacher / room). */
  dimmed?: (lesson: LessonView) => boolean;
  now?: TimetableNow | null;
  onLessonClick?: (lesson: LessonView, anchor: HTMLElement) => void;
  onEmptyClick?: (target: GridTarget, anchor: HTMLElement) => void;
  /** Render only visible rows (long lists: Master view). */
  windowed?: boolean;
  /** Width of the first column (CSS length). */
  rowHeaderWidth?: string;
  /** Name of the first column ("Day", "Class", "Teacher", "Room"). */
  rowHeaderLabel?: string;
  /** Column headings other than "P1 · 9:15" (e.g. classes or dates as columns). */
  columnLabel?: (slot: Slot) => { title: string; sub?: string; aria: string };
  /** Second line of every lesson block instead of the teacher (e.g. "10:00–1:00 · 75"). */
  lessonDetail?: (lesson: LessonView) => string;
  /** Edit mode: empty cells show "+ Add" (default) or stay blank (drop targets only). */
  emptyCell?: "add" | "blank";
  /** Scroll container height limit (classes), e.g. "max-h-[70vh]". */
  maxHeightClassName?: string;
  /** Table look: ruled cells instead of separate tiles. */
  ruled?: boolean;
  /** One-line row height (pairs with `blockLayout="inline"`). */
  tight?: boolean;
  /** How lesson blocks lay out their two lines. */
  blockLayout?: LessonBlockProps["layout"];
  /** Lessons outlined as waiting for approval. */
  pending?: (lesson: LessonView) => boolean;
  /** Shown in empty cells in view mode (e.g. "—"). */
  emptyText?: string;
  /** A row closed in every column is drawn as one hatched band with this label. */
  closedRowLabel?: (rowId: string) => string | undefined;
  /** Print `rowHeaderLabel` above the first column (default: screen readers only). */
  showRowHeaderLabel?: boolean;
  /** A short label on a lesson block ("Practical"). */
  lessonTag?: (lesson: LessonView) => string | undefined;
  /** Native hover tooltip on every cell (its full description). */
  tooltips?: boolean;
  /** Scroll to, focus and pulse this cell; a new `key` repeats it. */
  focusCell?: { rowId: string; slotId: string; key: number } | null;
  className?: string;
}

const ROW_CLASS: Record<LessonBlockDensity, string> = { normal: "h-[5.25rem]", compact: "h-[3.25rem]" };
/** Row height in px (row + gap) for windowing; matches ROW_CLASS at the default root size. */
const ROW_PX: Record<LessonBlockDensity, number> = { normal: 88, compact: 56 };

const CHECK_CELL: Record<MoveCheck["verdict"], string> = {
  ok: "bg-success-soft ring-2 ring-success",
  warning: "bg-warning-soft ring-2 ring-warning",
  blocked: "bg-danger-soft ring-2 ring-danger",
};

/**
 * The timetable grid: rows (days, classes, teachers or rooms) × the day's
 * slots. Sticky header and first column, hatched break columns, a moving Now
 * line, and in edit mode drag-and-drop with live validation plus a full
 * keyboard model (arrows move, Space picks up / drops, Enter opens the
 * lesson, Escape cancels). Long lists render only the visible rows.
 */
export function TimetableGrid({
  caption,
  columns,
  rows,
  lessonAt,
  isOpen = () => true,
  editable = false,
  density = "normal",
  secondary = "teacher",
  showRoom = true,
  freeStyle = "blank",
  dimmed,
  now,
  onLessonClick,
  onEmptyClick,
  windowed = false,
  rowHeaderWidth = "minmax(4.5rem, 6rem)",
  rowHeaderLabel = "Day",
  columnLabel,
  lessonDetail,
  emptyCell = "add",
  maxHeightClassName,
  ruled = false,
  tight = false,
  blockLayout,
  pending,
  emptyText,
  closedRowLabel,
  lessonTag,
  showRowHeaderLabel,
  tooltips = false,
  focusCell,
  className,
}: TimetableGridProps) {
  const dnd = useTimetableDnd();
  const scrollRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const headCells = useRef(new Map<string, HTMLDivElement>());
  const rowEls = useRef(new Map<string, HTMLDivElement>());
  const cellEls = useRef(new Map<string, HTMLElement>());
  const classCols = useMemo(() => columns.filter((c) => c.type === "class"), [columns]);
  const compact = density === "compact";
  const template = useMemo(
    () => `${rowHeaderWidth} ${columns.map((c) => (c.type === "class" ? (compact ? "minmax(4.5rem, 1fr)" : "minmax(6.5rem, 1fr)") : "1.75rem")).join(" ")}`,
    [columns, compact, rowHeaderWidth],
  );

  const [focus, setFocus] = useState({ r: 0, c: 0 });
  const win = useWindowedRows(scrollRef, { count: rows.length, rowHeight: ROW_PX[density], enabled: windowed, offset: 48 });

  /* Now line position (measured from the header cell of the running slot). */
  const [line, setLine] = useState<{ x: number; top: number; height?: number } | null>(null);
  const measure = useCallback(() => {
    if (!now) return setLine(null);
    const head = headCells.current.get(now.slotId);
    if (!head) return setLine(null);
    const x = head.offsetLeft + now.progress * head.offsetWidth;
    const headH = headRef.current?.offsetHeight ?? 0;
    const row = now.rowId ? rowEls.current.get(now.rowId) : null;
    if (now.rowId && !row) return setLine(null);
    setLine(row ? { x, top: row.offsetTop, height: row.offsetHeight } : { x, top: headH });
  }, [now]);
  useLayoutEffect(measure, [measure, rows, columns, density]);
  useEffect(() => {
    const el = innerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);

  /* Keyboard: roving focus over class cells. */
  const targetAt = (r: number, c: number): GridTarget | null => (rows[r] && classCols[c] ? { rowId: rows[r].id, slotId: classCols[c].id } : null);
  const moveFocus = (r: number, c: number) => {
    const next = { r: Math.max(0, Math.min(rows.length - 1, r)), c: Math.max(0, Math.min(classCols.length - 1, c)) };
    setFocus(next);
    const t = targetAt(next.r, next.c);
    if (t && dnd?.keyboard) dnd.hover(t);
    if (t) {
      const el = cellEls.current.get(cellId(t.rowId, t.slotId));
      el?.focus();
      if (!el && windowed && scrollRef.current) scrollRef.current.scrollTop = next.r * ROW_PX[density];
    }
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (keys[e.key]) {
      e.preventDefault();
      moveFocus(focus.r + keys[e.key][0], focus.c + keys[e.key][1]);
      return;
    }
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      moveFocus(focus.r, e.key === "Home" ? 0 : classCols.length - 1);
      return;
    }
    const t = targetAt(focus.r, focus.c);
    if (!t) return;
    const lesson = lessonAt(t.rowId, t.slotId);
    const anchor = cellEls.current.get(cellId(t.rowId, t.slotId));
    if (e.key === "Escape" && dnd?.active) {
      e.preventDefault();
      dnd.cancel();
    } else if ((e.key === " " || e.key === "Enter") && dnd?.keyboard) {
      e.preventDefault();
      dnd.drop(t);
    } else if (e.key === " " && editable && dnd && lesson && !lesson.locked) {
      e.preventDefault();
      dnd.pick({ kind: "lesson", lessonId: lesson.id }, t);
    } else if (e.key === "Enter" && anchor) {
      e.preventDefault();
      if (lesson) onLessonClick?.(lesson, anchor);
      else if (editable && isOpen(t.rowId, t.slotId)) onEmptyClick?.(t, anchor);
    }
  };

  /* Focus + pulse a cell (e.g. a conflict picked from a list). */
  const [pulse, setPulse] = useState<string | null>(null);
  useEffect(() => {
    if (!focusCell) return;
    const r = rows.findIndex((x) => x.id === focusCell.rowId);
    if (r < 0) return;
    if (windowed && scrollRef.current) scrollRef.current.scrollTop = Math.max(0, r * ROW_PX[density] - scrollRef.current.clientHeight / 2);
    const k = cellId(focusCell.rowId, focusCell.slotId);
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const el = cellEls.current.get(k);
        el?.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
        el?.focus({ preventScroll: true });
        const c = classCols.findIndex((x) => x.id === focusCell.slotId);
        if (c >= 0) setFocus({ r, c });
        setPulse(k);
      });
    });
    const done = window.setTimeout(() => setPulse(null), 3200);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(done);
    };
    // Runs once per request (`key`); rows/columns are read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusCell?.key]);

  const visible = rows.slice(win.start, win.end);

  return (
    <div
      ref={scrollRef}
      className={cn("relative overflow-auto rounded-tile", ruled && "border border-border/60", maxHeightClassName, className)}
      role="grid"
      aria-label={caption}
      aria-rowcount={rows.length + 1}
      aria-colcount={columns.length + 1}
      onKeyDown={onKeyDown}
    >
      {/* Shrinks to the container until the columns reach their minimum width, then scrolls. */}
      <div ref={innerRef} className="relative min-w-fit">
        <div ref={headRef} role="row" className={cn("sticky top-0 z-20 grid bg-surface", ruled ? "gap-0" : "gap-1 pb-1")} style={{ gridTemplateColumns: template }}>
          <div role="columnheader" className={cn("sticky left-0 z-10 flex items-center justify-center bg-surface text-sm font-semibold text-fg", ruled && "bg-surface-muted/50")} aria-label={rowHeaderLabel}>
            {showRowHeaderLabel && rowHeaderLabel}
          </div>
          {columns.map((slot) => {
            const running = now?.slotId === slot.id;
            return (
              <div
                key={slot.id}
                role="columnheader"
                ref={(el) => {
                  if (el) headCells.current.set(slot.id, el);
                  else headCells.current.delete(slot.id);
                }}
                aria-label={columnLabel ? columnLabel(slot).aria : slot.type === "class" ? `${slotShort(slot, classCols)}, ${formatTime(slot.start)} to ${formatTime(slot.end)}` : `${slot.name}, ${formatTime(slot.start)}`}
                className={cn(
                  "flex flex-col items-center justify-end rounded-control px-1 py-1.5 text-center",
                  tight ? "min-h-9" : "min-h-12",
                  ruled && "justify-center rounded-none border-l border-border/60 bg-surface-muted/50",
                  running && "bg-danger-soft",
                )}
              >
                {columnLabel ? (
                  <>
                    <span className="text-sm font-semibold text-fg">{columnLabel(slot).title}</span>
                    {columnLabel(slot).sub && <span className="tabular text-2xs text-fg-muted">{columnLabel(slot).sub}</span>}
                  </>
                ) : slot.type === "class" ? (
                  <>
                    <span className={cn("text-sm font-semibold", running ? "text-danger" : "text-fg")}>{slotShort(slot, classCols)}</span>
                    <span className="tabular text-2xs text-fg-muted">{formatTime(slot.start)}</span>
                  </>
                ) : (
                  <span className="text-2xs font-medium text-fg-muted [writing-mode:vertical-rl] rotate-180">{slot.type === "assembly" ? "Assembly" : slot.type === "lunch" ? "Lunch" : "Break"}</span>
                )}
              </div>
            );
          })}
        </div>

        {win.before > 0 && <div aria-hidden style={{ height: win.before }} />}
        <LayoutGroup id={caption}>
          {visible.map((row, i) => {
            const r = win.start + i;
            return (
              <div
                key={row.id}
                role="row"
                aria-rowindex={r + 2}
                ref={(el) => {
                  if (el) rowEls.current.set(row.id, el);
                  else rowEls.current.delete(row.id);
                }}
                className={cn("grid", ruled ? "gap-0 border-t border-border/60" : "gap-1 pb-1", tight ? "h-[2.25rem]" : ROW_CLASS[density], row.muted && "[&>[role=gridcell]]:opacity-45")}
                style={{ gridTemplateColumns: template }}
              >
                <div
                  role="rowheader"
                  aria-label={row.ariaLabel}
                  className={cn(
                    "sticky left-0 z-10 flex min-w-0 justify-center rounded-control bg-surface px-2",
                    row.leading ? "flex-row items-center gap-2.5" : "flex-col",
                    ruled && "rounded-none",
                    row.current && "bg-primary-soft text-primary",
                    row.muted && "bg-surface-muted",
                  )}
                >
                  {row.leading}
                  <span className={cn("flex min-w-0 flex-col", row.leading && "flex-1")}>
                    <span className={cn("truncate text-sm font-semibold", row.current ? "text-primary" : row.muted ? "text-fg-muted" : "text-fg")}>{row.label}</span>
                    {row.sub && !tight && <span className="truncate text-2xs text-fg-muted">{row.sub}</span>}
                  </span>
                </div>
                {closedRowLabel?.(row.id) && columns.every((s) => s.type !== "class" || !isOpen(row.id, s.id)) ? (
                  <div role="gridcell" aria-colspan={columns.length} className="relative flex items-center justify-center overflow-hidden bg-danger-soft/60" style={{ gridColumn: `span ${columns.length}` }}>
                    <span aria-hidden className="absolute inset-0 bg-hatch opacity-40" />
                    <span className="relative text-sm font-semibold text-fg">{closedRowLabel(row.id)}</span>
                  </div>
                ) : columns.map((slot) => {
                  if (slot.type !== "class") {
                    return <div key={slot.id} role="gridcell" aria-label={slot.name} className="rounded-control bg-hatch opacity-50" />;
                  }
                  const c = classCols.indexOf(slot);
                  const lesson = lessonAt(row.id, slot.id);
                  return (
                    <GridCell
                      key={slot.id}
                      rowId={row.id}
                      slot={slot}
                      rowLabel={row.ariaLabel}
                      slotLabel={columnLabel ? columnLabel(slot).title : slotShort(slot, classCols)}
                      lesson={lesson}
                      open={isOpen(row.id, slot.id)}
                      editable={editable && Boolean(dnd)}
                      focused={focus.r === r && focus.c === c}
                      onFocus={() => setFocus({ r, c })}
                      register={(el) => {
                        const k = cellId(row.id, slot.id);
                        if (el) cellEls.current.set(k, el);
                        else cellEls.current.delete(k);
                      }}
                      density={density}
                      secondary={secondary}
                      showRoom={showRoom}
                      freeStyle={freeStyle}
                      dim={lesson && dimmed ? dimmed(lesson) : false}
                      detail={lesson && lessonDetail ? lessonDetail(lesson) : undefined}
                      emptyCell={emptyCell}
                      onLessonClick={onLessonClick}
                      onEmptyClick={onEmptyClick}
                      ruled={ruled}
                      layout={blockLayout}
                      pending={lesson && pending ? pending(lesson) : false}
                      emptyText={emptyText}
                      tag={lesson && lessonTag ? lessonTag(lesson) : undefined}
                      tooltip={tooltips}
                      pulse={pulse === cellId(row.id, slot.id)}
                    />
                  );
                })}
              </div>
            );
          })}
        </LayoutGroup>
        {win.after > 0 && <div aria-hidden style={{ height: win.after }} />}

        {now && line && <NowLine x={line.x} top={line.top} height={line.height} label={now.label} />}
      </div>
    </div>
  );
}

/* ── Cells ────────────────────────────────────────────────────────────── */

interface GridCellProps {
  rowId: string;
  slot: Slot;
  rowLabel: string;
  slotLabel: string;
  lesson: LessonView | null;
  open: boolean;
  editable: boolean;
  focused: boolean;
  onFocus: () => void;
  register: (el: HTMLElement | null) => void;
  density: LessonBlockDensity;
  secondary: LessonBlockProps["secondary"];
  showRoom: boolean;
  freeStyle: "hatched" | "blank";
  dim: boolean;
  detail?: string;
  emptyCell?: "add" | "blank";
  onLessonClick?: (lesson: LessonView, anchor: HTMLElement) => void;
  onEmptyClick?: (target: GridTarget, anchor: HTMLElement) => void;
  ruled?: boolean;
  layout?: LessonBlockProps["layout"];
  pending?: boolean;
  emptyText?: string;
  tag?: string;
  tooltip?: boolean;
  pulse?: boolean;
}

const GridCell = memo(function GridCell(p: GridCellProps) {
  const where = `${p.rowLabel} ${p.slotLabel}`;
  const label = !p.open ? `${where}: no class` : p.lesson ? `${where}: ${describeLesson(p.lesson)}` : `${where}: free`;
  const common = {
    role: "gridcell",
    "aria-label": label,
    tabIndex: p.focused ? 0 : -1,
    onFocus: p.onFocus,
    className: cn("group relative min-w-0 rounded-control outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 focus-visible:ring-offset-surface", p.ruled && "rounded-none border-l border-border/60 px-0.5 py-1", p.dim && "opacity-40"),
  } as const;

  if (!p.open) return <div ref={p.register} {...common} className={cn(common.className, "bg-hatch opacity-40")} />;
  if (p.editable) return <EditCell {...p} common={common} />;

  return (
    <div
      ref={p.register}
      {...common}
      title={p.tooltip && p.lesson ? `${p.lesson.section.short} · ${describeLesson(p.lesson)} · ${formatTime(p.slot.start)}–${formatTime(p.slot.end)}` : undefined}
      className={cn(common.className, p.lesson && p.onLessonClick && "cursor-pointer")}
      onClick={(e) => p.lesson && p.onLessonClick?.(p.lesson, e.currentTarget)}
    >
      {p.pulse && <span aria-hidden className="pointer-events-none absolute -inset-0.5 z-10 rounded-control ring-2 ring-danger animate-[pulse_0.8s_ease-in-out_4] motion-reduce:animate-none" />}
      {p.lesson ? (
        <LessonBlock lesson={p.lesson} density={p.density} secondary={p.secondary} showRoom={p.showRoom} detail={p.detail} layout={p.layout} pending={p.pending} tag={p.tag} className="transition-shadow duration-fast group-hover:shadow-card" />
      ) : p.freeStyle === "hatched" ? (
        <span className="flex h-full items-center justify-center rounded-control bg-hatch text-2xs font-medium text-fg-muted">Free</span>
      ) : p.emptyText ? (
        <span aria-hidden className="flex h-full items-center justify-center text-sm text-fg-muted">
          {p.emptyText}
        </span>
      ) : null}
    </div>
  );
});

/** A droppable cell with a draggable lesson (edit mode). */
function EditCell(p: GridCellProps & { common: Record<string, unknown> & { className: string } }) {
  const dnd = useTimetableDnd();
  const target = useMemo(() => ({ rowId: p.rowId, slotId: p.slot.id }), [p.rowId, p.slot.id]);
  const key = cellId(p.rowId, p.slot.id);
  const { setNodeRef, isOver } = useDroppable({ id: key, data: target });
  const isTarget = dnd?.over?.rowId === p.rowId && dnd.over.slotId === p.slot.id && (isOver || dnd.keyboard);
  const check = isTarget ? dnd?.check : null;
  const rejected = dnd?.rejected?.key === key ? dnd.rejected.n : 0;

  return (
    <div
      ref={(el) => {
        setNodeRef(el);
        p.register(el);
      }}
      {...p.common}
      className={cn(p.common.className, "transition-colors duration-fast", check && CHECK_CELL[check.verdict])}
      onClick={(e) => {
        if (p.lesson) p.onLessonClick?.(p.lesson, e.currentTarget);
        else p.onEmptyClick?.(target, e.currentTarget);
      }}
    >
      <motion.div key={rejected} variants={shakeX} initial={rejected ? "idle" : false} animate={rejected ? "shake" : "idle"} className="h-full">
        {p.lesson ? <DraggableLesson {...p} lesson={p.lesson} /> : p.emptyCell === "blank" ? <span className="block h-full rounded-control border border-dashed border-border/60" /> : <EmptyLessonSlot compact={p.density === "compact"} className="cursor-pointer" />}
      </motion.div>
    </div>
  );
}

function DraggableLesson(p: GridCellProps & { lesson: LessonView }) {
  const dnd = useTimetableDnd();
  const item: TimetableDragItem = useMemo(() => ({ kind: "lesson", lessonId: p.lesson.id }), [p.lesson.id]);
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: `lesson:${p.lesson.id}`, data: item, disabled: Boolean(p.lesson.locked) });
  const picked = dnd?.keyboard && dnd.active?.kind === "lesson" && dnd.active.lessonId === p.lesson.id;
  // The cell is the focus stop; the block is only the pointer handle.
  const { tabIndex: _t, role: _r, ...attrs } = attributes;
  void _t;
  void _r;
  return (
    <motion.div layoutId={p.lesson.id} layout="position" transition={settleSpring} className="h-full">
      <LessonBlock
        ref={setNodeRef}
        {...attrs}
        {...listeners}
        lesson={p.lesson}
        density={p.density}
        secondary={p.secondary}
        showRoom={p.showRoom}
        detail={p.detail}
        layout={p.layout}
        pending={p.pending}
        tag={p.tag}
        dragging={isDragging}
        picked={picked}
        className={cn("h-full touch-none", p.lesson.locked ? "cursor-pointer" : "cursor-grab active:cursor-grabbing")}
      />
    </motion.div>
  );
}
