import { useState, type CSSProperties, type ReactNode } from "react";

import { HEAT_LEGEND, type HeatCell, type HeatTone } from "@/components/charts/heat";
import { cn } from "@/lib/utils";
import { ChartEmpty } from "./ChartEmpty";

const TONE: Record<HeatTone, string> = {
  present: "bg-attendance-present",
  late: "bg-attendance-late",
  absent: "bg-attendance-absent",
  leave: "bg-attendance-excused",
  holiday: "bg-hatch ring-1 ring-inset ring-border",
  none: "bg-surface-muted",
};

export interface HeatRow {
  id: string;
  /** Row header (name + avatar, or nothing for a single-person calendar). */
  label?: ReactNode;
  cells: HeatCell[];
  /** Screen-reader summary of the row: "Amit Verma: 22 present, 1 late". */
  summary: string;
}

/**
 * Status heatmap: rows × columns of small squares (people × days, or weeks ×
 * weekdays for one person's month). Cells fade in as a wave; hovering a cell
 * shows its label under the grid. The grid itself is decorative for screen
 * readers, which get one summary line per row.
 */
export function HeatmapGrid({
  title,
  columns,
  rows,
  legend = HEAT_LEGEND,
  labelWidth = "minmax(7rem, 9rem)",
  minWidth = "min-w-[28rem]",
  shape = "square",
  className,
}: {
  /** Accessible name. */
  title: string;
  /** Column headers (empty strings for unlabelled columns, e.g. only 1, 5, 10…). */
  columns: string[];
  rows: HeatRow[];
  legend?: { tone: HeatTone; label: string }[] | false;
  /** CSS width of the row-label column (only used when rows have labels). */
  labelWidth?: string;
  /** Minimum grid width before it scrolls sideways (Tailwind class). */
  minWidth?: string;
  /** square (default) or dot (round cells, e.g. a student's weeks in a spotlight). */
  shape?: "square" | "dot";
  className?: string;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const labelled = rows.some((r) => r.label);
  const template: CSSProperties = {
    gridTemplateColumns: `${labelled ? `${labelWidth} ` : ""}repeat(${columns.length}, minmax(0, 1fr))`,
  };

  if (!rows.length) return <ChartEmpty title={title} />;
  return (
    <figure className={className} aria-label={title}>
      <div className="overflow-x-auto">
        <div aria-hidden className={cn("grid items-center gap-1.5", minWidth)} style={template} onMouseLeave={() => setHovered(null)}>
          {labelled && <span className="text-xs font-medium text-fg-muted" />}
          {columns.map((c, i) => (
            <span key={`h-${i}`} className="text-center text-2xs font-medium text-fg-muted">
              {c}
            </span>
          ))}
          {rows.map((row, r) => [
            labelled ? (
              <span key={`${row.id}-label`} className="min-w-0 truncate pr-2 text-sm text-fg">
                {row.label}
              </span>
            ) : null,
            ...row.cells.map((cell, c) => (
              <span
                key={`${row.id}-${cell.key}`}
                onMouseEnter={() => setHovered(`${typeof row.label === "string" ? `${row.label} · ` : ""}${cell.label}`)}
                className={cn("animate-wave-in aspect-square w-full justify-self-center transition-transform duration-fast hover:scale-125", shape === "dot" ? "max-w-5 rounded-pill" : "max-w-7 rounded-sm", TONE[cell.tone])}
                style={{ "--wave-delay": `${Math.min((r + c) * 18, 900)}ms` } as CSSProperties}
              />
            )),
          ])}
        </div>
      </div>
      <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {legend ? (
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {legend.map((l) => (
              <li key={l.tone} className="flex items-center gap-1.5 text-xs text-fg-muted">
                <span aria-hidden className={cn("h-3 w-3 rounded-pill", TONE[l.tone])} />
                {l.label}
              </li>
            ))}
          </ul>
        ) : (
          <span />
        )}
        <span aria-hidden className="min-h-4 text-xs font-medium text-fg">
          {hovered}
        </span>
      </figcaption>
      <ul className="sr-only">
        {rows.map((r) => (
          <li key={r.id}>{r.summary}</li>
        ))}
      </ul>
    </figure>
  );
}
