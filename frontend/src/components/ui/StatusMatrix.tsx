import type { KeyboardEvent, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface MatrixStatusDef {
  label: string;
  /** Pill classes from tokens ("bg-exam-approved-soft text-exam-approved"). */
  className: string;
  icon: LucideIcon;
  /** Hatched (work in progress). */
  hatched?: boolean;
}

const textClass = (d: MatrixStatusDef) => d.className.split(" ").find((c) => c.startsWith("text-"));

const ARROWS: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

/** Arrow keys walk the grid. */
function moveBetweenCells(e: KeyboardEvent<HTMLButtonElement>) {
  const step = ARROWS[e.key];
  if (!step) return;
  const [row, col] = (e.currentTarget.dataset.cell ?? "0:0").split(":").map(Number);
  const next = e.currentTarget.closest("table")?.querySelector<HTMLButtonElement>(`[data-cell="${row + step[0]}:${col + step[1]}"]`);
  if (!next) return;
  e.preventDefault();
  next.focus();
}

/** The status key: a dot per status in its colour. Use it in a card header, or via `legend`. */
export function StatusLegend<S extends string>({ statuses, only, className }: { statuses: Record<S, MatrixStatusDef>; only?: S[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap justify-end gap-x-4 gap-y-1 text-xs text-fg", className)} aria-label="Legend">
      {(only ?? (Object.keys(statuses) as S[])).map((k) => {
        const d = statuses[k];
        return (
          <li key={k} className="flex items-center gap-1.5">
            <d.icon className={cn("h-3.5 w-3.5", textClass(d))} aria-hidden />
            {d.label}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Rows × columns of status pills (class × subject marks, later fees or
 * homework). Every cell has text and an icon, not just a colour; cells are
 * buttons that select the row / column pair. Cells fade in as a wave.
 */
export function StatusMatrix<S extends string>({
  rows,
  columns,
  statusOf,
  statuses,
  selected,
  onSelect,
  caption,
  rowHeader = "Class",
  legend,
  density = "default",
  maxHeight = "max-h-[32rem]",
  labelOf,
  tooltipOf,
  emptyOf,
  className,
}: {
  rows: { id: string; label: ReactNode }[];
  columns: { id: string; label: string }[];
  statusOf: (rowId: string, colId: string) => S;
  statuses: Record<S, MatrixStatusDef>;
  selected?: { rowId: string; colId: string } | null;
  onSelect?: (rowId: string, colId: string) => void;
  caption: string;
  rowHeader?: string;
  /** Show the legend (order of `statuses`). */
  legend?: boolean;
  /** compact: ruled columns, shorter centred pills, highlighted selected row. */
  density?: "default" | "compact";
  /** Scroll height of the table. */
  maxHeight?: string;
  /** The text in a cell when it is a value ("61%") rather than the status name. */
  labelOf?: (rowId: string, colId: string) => string;
  /** More detail on hover and focus, also the cell's accessible name. */
  tooltipOf?: (rowId: string, colId: string) => string;
  /** Pairs that don't apply: shown as a dash, not a button. */
  emptyOf?: (rowId: string, colId: string) => boolean;
  className?: string;
}) {
  const compact = density === "compact";
  return (
    <div className={className}>
      {legend && <StatusLegend statuses={statuses} className="mb-3" />}
      <div className={cn("relative overflow-auto rounded-tile border border-border/60", maxHeight)}>
        <table className={cn("w-full min-w-[40rem] border-separate text-sm", compact ? "border-spacing-0" : "border-spacing-1")}>
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 z-10 bg-surface">
            <tr className={cn(compact && "bg-surface-muted/70")}>
              <th scope="col" className={cn("sticky left-0 px-2 font-medium", compact ? "border-b border-border bg-surface-muted py-1.5 text-center text-xs text-fg" : "bg-surface py-2 text-left text-fg-muted")}>
                {rowHeader}
              </th>
              {columns.map((c) => (
                <th key={c.id} scope="col" className={cn("px-2 font-medium", compact ? "border-b border-l border-border/60 py-1.5 text-xs text-fg" : "py-2 text-fg-muted")}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => {
              const rowOn = selected?.rowId === r.id;
              return (
                <tr key={r.id} className={cn(compact && "group", compact && rowOn && "bg-primary-soft/60")}>
                  <th
                    scope="row"
                    className={cn(
                      "sticky left-0 px-2 font-semibold",
                      compact ? cn("border-b border-border/60 text-center text-body group-hover:bg-primary-soft", rowOn ? "bg-primary-soft text-primary" : "bg-surface text-fg") : cn("bg-surface text-left text-fg", rowOn && "text-primary"),
                    )}
                  >
                    {r.label}
                  </th>
                  {columns.map((c, ci) => {
                    if (emptyOf?.(r.id, c.id))
                      return (
                        <td key={c.id} className={cn("text-center text-fg-muted", compact ? "border-b border-l border-border/60 px-2 py-0.5" : "p-0")}>
                          <span aria-hidden>—</span>
                          <span className="sr-only">Not taken</span>
                        </td>
                      );
                    const st = statusOf(r.id, c.id);
                    const d = statuses[st];
                    const isSel = rowOn && selected?.colId === c.id;
                    const text = labelOf?.(r.id, c.id) ?? d.label;
                    const tip = tooltipOf?.(r.id, c.id);
                    const cell = (
                        <button
                          type="button"
                          onClick={() => onSelect?.(r.id, c.id)}
                          onKeyDown={moveBetweenCells}
                          data-cell={`${ri}:${ci}`}
                          aria-pressed={selected === undefined ? undefined : isSel}
                          aria-label={tip ? `${tip}. ${d.label}` : `${typeof r.label === "string" ? r.label : r.id} ${c.label}: ${text}`}
                          style={{ ["--wave-delay" as string]: `${Math.min(40, ri + ci) * 18}ms` }}
                          className={cn(
                            "relative flex w-full animate-wave-in items-center gap-1.5 overflow-hidden rounded-control px-2 text-xs font-medium transition-colors duration-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                            compact ? "h-7 justify-center" : "h-8",
                            d.className,
                            isSel && "ring-2 ring-primary",
                          )}
                        >
                          {d.hatched && <span aria-hidden className="absolute inset-0 bg-hatch opacity-60" />}
                          <d.icon className="relative h-3.5 w-3.5 shrink-0" aria-hidden />
                          <span className="relative truncate">{text}</span>
                        </button>
                    );
                    return (
                      <td key={c.id} className={cn(compact ? "border-b border-l border-border/60 px-2 py-0.5 group-hover:bg-primary-soft/50" : "p-0")}>
                        {tip ? (
                          <Tooltip>
                            <TooltipTrigger asChild>{cell}</TooltipTrigger>
                            <TooltipContent>{tip}</TooltipContent>
                          </Tooltip>
                        ) : (
                          cell
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
