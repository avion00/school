import { createContext, useContext } from "react";

import type { MoveCheck } from "@/types/timetable";

/** What is being moved: a lesson already in the grid, or a subject from the palette. */
export type TimetableDragItem = { kind: "lesson"; lessonId: string } | { kind: "subject"; subjectId: string };

export interface GridTarget {
  rowId: string;
  slotId: string;
}

export interface DndState {
  /** Dragged with the pointer or picked up with the keyboard. */
  active: TimetableDragItem | null;
  /** The cell under the pointer / keyboard focus while moving. */
  over: GridTarget | null;
  check: MoveCheck | null;
  /** Picked with the keyboard (Enter / Space) — moves with the arrow keys. */
  keyboard: boolean;
  /** Last refused drop (the cell shakes); `n` changes on every refusal. */
  rejected: { key: string; n: number } | null;
  pick: (item: TimetableDragItem, at: GridTarget) => void;
  hover: (at: GridTarget | null) => void;
  drop: (at: GridTarget) => void;
  cancel: () => void;
}

export const TimetableDndContext = createContext<DndState | null>(null);

/** Inside a `TimetableDnd`: the drag state (null outside one — the grid is then view-only). */
export const useTimetableDnd = () => useContext(TimetableDndContext);

