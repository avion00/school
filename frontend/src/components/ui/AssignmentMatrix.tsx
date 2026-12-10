import type { CSSProperties } from "react";
import { useDroppable } from "@dnd-kit/core";
import { motion } from "framer-motion";
import { AlertTriangle, Plus, type LucideIcon } from "lucide-react";

import { PersonAvatar } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { popInStagger } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface MatrixPerson {
  id: string;
  name: string;
  photoUrl?: string | null;
}

export interface MatrixCell {
  person: MatrixPerson | null;
  /** Why this assignment clashes ("Clash: period 3 on Monday"). */
  conflict?: string;
  /** Emphasise (e.g. the person being looked at). */
  highlight?: boolean;
  /** Order in a batch fill (auto-assign), for the staggered pop-in. */
  fillIndex?: number;
  /** The class doesn't study this subject: a dash, nothing to assign. */
  notTaught?: boolean;
}

/** Drop payload for a matrix cell. */
export interface CellDropData {
  cellKey: string;
}

const cellKey = (rowId: string, columnId: string) => `${rowId}:${columnId}`;

function Cell({ id, cell, label, onClick }: { id: string; cell: MatrixCell; label: string; onClick: () => void }) {
  const drop = useDroppable({ id: `cell:${id}`, data: { cellKey: id } satisfies CellDropData });
  const p = cell.person;
  const button = (
    <button
      ref={drop.setNodeRef}
      type="button"
      onClick={onClick}
      aria-label={p ? `${label}: ${p.name}${cell.conflict ? `. ${cell.conflict}` : ""}. Change teacher.` : `${label}: unassigned. Assign a teacher.`}
      className={cn(
        "relative flex h-11 w-full min-w-0 items-center gap-2 rounded-pill px-2 text-left text-xs font-medium transition-[box-shadow,background-color,transform] duration-fast",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 active:scale-[0.97]",
        p ? "bg-primary-soft text-fg hover:bg-primary-glow" : "justify-center border border-dashed border-border text-fg-muted hover:border-primary/50 hover:text-primary",
        cell.conflict && "bg-danger-soft ring-2 ring-danger/70 hover:bg-danger-soft",
        cell.highlight && !cell.conflict && "ring-2 ring-primary/60",
        drop.isOver && "scale-[1.03] ring-2 ring-primary shadow-card",
      )}
    >
      {p ? (
        <motion.span
          key={p.id}
          className="flex min-w-0 flex-1 items-center gap-2"
          variants={popInStagger}
          initial={cell.fillIndex !== undefined ? "hidden" : false}
          animate="show"
          custom={cell.fillIndex ?? 0}
        >
          <PersonAvatar name={p.name} src={p.photoUrl} size="xs" />
          <span className="truncate">{p.name}</span>
          {cell.conflict && <AlertTriangle className="ml-auto h-3.5 w-3.5 shrink-0 text-danger" aria-hidden />}
        </motion.span>
      ) : (
        <>
          <Plus className="h-3.5 w-3.5" aria-hidden />
          Assign
        </>
      )}
    </button>
  );
  if (!cell.conflict) return button;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent>{cell.conflict}</TooltipContent>
    </Tooltip>
  );
}

/**
 * Rows × columns grid of assignments (classes × subjects). Each cell is a
 * dnd-kit drop target and a button (click / tap / Enter opens a picker: the
 * keyboard and touch alternative to dragging). Empty cells read "+ Assign";
 * conflicts are outlined with the reason in a tooltip. The first column and
 * header stay put while the grid scrolls.
 */
export function AssignmentMatrix({
  rows,
  columns,
  cells,
  onCellClick,
  rowHeader = "Class",
  minCellWidth = "7.75rem",
  className,
}: {
  rows: { id: string; label: string }[];
  columns: { id: string; label: string; icon?: LucideIcon }[];
  /** Keyed by `${rowId}:${columnId}`; missing keys render as empty. */
  cells: Record<string, MatrixCell>;
  onCellClick: (key: string) => void;
  rowHeader?: string;
  /** Narrowest a subject column gets before the grid scrolls sideways. */
  minCellWidth?: string;
  className?: string;
}) {
  // Columns share the width and only scroll sideways once they reach their minimum (long names truncate).
  const template: CSSProperties = {
    gridTemplateColumns: `6.5rem repeat(${columns.length}, minmax(${minCellWidth}, 1fr))`,
    minWidth: `calc(6.5rem + ${columns.length} * ${minCellWidth})`,
  };
  return (
    <div className={cn("scrollbar-auto relative overscroll-contain overflow-auto rounded-tile border border-border/60", className)}>
      <div role="grid" aria-label="Assignment matrix" aria-rowcount={rows.length + 1} className="grid" style={template}>
        <div role="row" className="contents">
          <div role="columnheader" className="sticky left-0 top-0 z-20 flex items-center bg-surface-muted px-3 py-3 text-sm font-medium text-fg">
            {rowHeader}
          </div>
          {columns.map((c) => (
            <div key={c.id} role="columnheader" className="sticky top-0 z-10 flex flex-col items-center justify-center gap-1 bg-surface-muted px-2 py-2 text-sm font-medium text-fg">
              {c.icon && <c.icon className="h-4 w-4 text-fg-muted" aria-hidden />}
              {c.label}
            </div>
          ))}
        </div>
        {rows.map((r) => (
          <div key={r.id} role="row" className="contents">
            <div role="rowheader" className="sticky left-0 z-10 flex items-center border-t border-border/60 bg-surface px-3 text-sm font-medium text-fg">
              {r.label}
            </div>
            {columns.map((c) => {
              const key = cellKey(r.id, c.id);
              return (
                <div key={key} role="gridcell" className="border-t border-border/60 px-1.5 py-1.5">
                  {cells[key]?.notTaught ? (
                    <span className="flex h-full items-center justify-center text-fg-muted">
                      <span aria-hidden>—</span>
                      <span className="sr-only">{`${r.label} does not study ${c.label}`}</span>
                    </span>
                  ) : (
                    <Cell id={key} cell={cells[key] ?? { person: null }} label={`${r.label} ${c.label}`} onClick={() => onCellClick(key)} />
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
