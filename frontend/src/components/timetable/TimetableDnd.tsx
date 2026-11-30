import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";

import { cn } from "@/lib/utils";
import type { MoveCheck } from "@/types/timetable";

import { TimetableDndContext, type DndState, type GridTarget, type TimetableDragItem } from "./dndContext";
import { cellId } from "./meta";

export type { GridTarget, TimetableDragItem } from "./dndContext";

/** Drop on the cell under the pointer; touch / overlap fallback when there is none. */
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length ? hits : rectIntersection(args);
};

/** dnd-kit's own messages are replaced by ours (subject + period names). */
const SILENT = { onDragStart: () => undefined, onDragOver: () => undefined, onDragEnd: () => undefined, onDragCancel: () => undefined };

const VERDICT_TEXT: Record<MoveCheck["verdict"], string> = { ok: "Fits", warning: "Possible", blocked: "Not possible" };

/**
 * Drag-and-drop for timetable editing. Wraps the grid and the subject palette.
 *
 * - Pointer / touch: drag a lesson (move, or swap when the cell is taken) or a
 *   palette subject (add). The target cell is coloured live by `validate`
 *   (fits / possible with a warning / blocked + reason); a blocked drop shakes.
 * - Keyboard: Enter / Space on a lesson picks it up, arrow keys move, Enter /
 *   Space drops, Escape cancels. Every step is announced.
 */
export function TimetableDnd({
  validate,
  onDrop,
  renderOverlay,
  describeTarget,
  describeItem,
  children,
}: {
  validate: (item: TimetableDragItem, target: GridTarget) => MoveCheck;
  onDrop: (item: TimetableDragItem, target: GridTarget, check: MoveCheck) => void;
  renderOverlay: (item: TimetableDragItem) => ReactNode;
  /** "Monday P2" for announcements. */
  describeTarget: (target: GridTarget) => string;
  describeItem: (item: TimetableDragItem) => string;
  children: ReactNode;
}) {
  const [active, setActive] = useState<TimetableDragItem | null>(null);
  const [over, setOver] = useState<GridTarget | null>(null);
  const [keyboard, setKeyboard] = useState(false);
  const [rejected, setRejected] = useState<DndState["rejected"]>(null);
  const [announce, setAnnounce] = useState("");
  const checks = useRef(new Map<string, MoveCheck>());

  const checkOf = useCallback(
    (item: TimetableDragItem, target: GridTarget) => {
      const key = `${item.kind}:${item.kind === "lesson" ? item.lessonId : item.subjectId}>${cellId(target.rowId, target.slotId)}`;
      let c = checks.current.get(key);
      if (!c) {
        c = validate(item, target);
        checks.current.set(key, c);
      }
      return c;
    },
    [validate],
  );

  const check = active && over ? checkOf(active, over) : null;

  const reset = () => {
    setActive(null);
    setOver(null);
    setKeyboard(false);
    checks.current.clear();
  };

  const finish = useCallback(
    (item: TimetableDragItem, target: GridTarget) => {
      const c = checkOf(item, target);
      if (c.verdict === "blocked") {
        setRejected((r) => ({ key: cellId(target.rowId, target.slotId), n: (r?.n ?? 0) + 1 }));
        setAnnounce(`Can't place ${describeItem(item)} on ${describeTarget(target)}: ${c.reason ?? "not possible"}.`);
      } else {
        onDrop(item, target, c);
        setAnnounce(`${describeItem(item)} placed on ${describeTarget(target)}${c.verdict === "warning" && c.reason ? `. Note: ${c.reason}` : ""}.`);
      }
    },
    [checkOf, describeItem, describeTarget, onDrop],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
  );

  const onDragStart = (e: DragStartEvent) => {
    checks.current.clear();
    setKeyboard(false);
    setActive((e.active.data.current as TimetableDragItem | undefined) ?? null);
  };
  const onDragOver = (e: DragOverEvent) => setOver((e.over?.data.current as GridTarget | undefined) ?? null);
  const onDragEnd = (e: DragEndEvent) => {
    const item = e.active.data.current as TimetableDragItem | undefined;
    const target = e.over?.data.current as GridTarget | undefined;
    if (item && target) finish(item, target);
    reset();
  };

  const value = useMemo<DndState>(
    () => ({
      active,
      over,
      check,
      keyboard,
      rejected,
      pick: (item, at) => {
        checks.current.clear();
        setActive(item);
        setOver(at);
        setKeyboard(true);
        setAnnounce(`Picked up ${describeItem(item)}. Use the arrow keys to choose a period, Enter to drop, Escape to cancel.`);
      },
      hover: (at) => {
        setOver(at);
        if (at && active && keyboard) {
          const c = checkOf(active, at);
          setAnnounce(`${describeTarget(at)}: ${VERDICT_TEXT[c.verdict]}${c.reason ? `. ${c.reason}` : ""}`);
        }
      },
      drop: (at) => {
        if (!active) return;
        finish(active, at);
        reset();
      },
      cancel: () => {
        if (active) setAnnounce("Move cancelled.");
        reset();
      },
    }),
    [active, over, check, keyboard, rejected, checkOf, describeItem, describeTarget, finish],
  );

  return (
    <TimetableDndContext.Provider value={value}>
      <DndContext accessibility={{ announcements: SILENT, screenReaderInstructions: { draggable: "Press Space on a period to pick up its lesson, arrow keys to move, Enter to drop, Escape to cancel." } }} sensors={sensors} collisionDetection={collision} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={reset}>
        {children}
        <DragOverlay dropAnimation={null}>
          {active && !keyboard ? (
            <div className="pointer-events-none flex w-36 flex-col gap-1">
              {renderOverlay(active)}
              {check && (
                <span
                  className={cn(
                    "w-max max-w-[16rem] self-start rounded-control px-2 py-1 text-2xs font-semibold shadow-card",
                    check.verdict === "ok" && "bg-success-soft text-success",
                    check.verdict === "warning" && "bg-warning-soft text-warning",
                    check.verdict === "blocked" && "bg-danger-soft text-danger",
                  )}
                >
                  {check.reason ?? VERDICT_TEXT[check.verdict]}
                </span>
              )}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
      <p className="sr-only" aria-live="assertive" aria-atomic>
        {announce}
      </p>
    </TimetableDndContext.Provider>
  );
}
