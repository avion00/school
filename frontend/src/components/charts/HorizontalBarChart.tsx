import type * as React from "react";
import { motion } from "framer-motion";

import { DURATION, EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { ChartEmpty } from "./ChartEmpty";

export type HBarTone = "brand" | "warning" | "danger";

const FILL: Record<HBarTone, string> = { brand: "bg-primary", warning: "bg-warning", danger: "bg-danger" };

export interface HBarDatum {
  id: string;
  label: string;
  value: number;
  tone?: HBarTone;
  /** Fill class instead of a tone (e.g. a subject colour); identity is also in the label. */
  fillClassName?: string;
  /** Small marker before the label (legend dot). */
  marker?: React.ReactNode;
}

/**
 * Labelled horizontal bars with an optional reference line (e.g. "Avg: 26").
 * Bars grow with a transform and tween when values change; the line slides to
 * its new position. A hidden table carries every value for screen readers.
 */
export function HorizontalBarChart({
  data,
  title,
  max,
  reference,
  referencePosition = "top",
  dense,
  formatValue = (v) => String(v),
  className,
}: {
  data: HBarDatum[];
  title: string;
  /** Scale maximum (defaults to the largest value + 10%). */
  max?: number;
  reference?: { value: number; label: string };
  /** Where the reference label sits (default above the bars). */
  referencePosition?: "top" | "bottom";
  /** Tighter rows. */
  dense?: boolean;
  formatValue?: (v: number) => string;
  className?: string;
}) {
  const top = max ?? Math.max(1, ...data.map((d) => d.value), reference?.value ?? 0) * 1.1;
  const pct = (v: number) => `${Math.min(100, (v / top) * 100)}%`;
  const referenceRow = reference && (
    <>
      <span />
      <div className="relative h-4 overflow-hidden">
        {/* Full-width track moved with translateX(%) — a transform, not `left`. */}
        <motion.span className="absolute inset-0" animate={{ x: pct(reference.value) }} initial={false} transition={{ duration: DURATION.slow, ease: EASE_OUT }}>
          {/* Below the bars the label slides under its line, so it never runs past either end. */}
          <span className="absolute left-0 top-0 whitespace-nowrap text-xs font-medium text-fg" style={{ transform: `translateX(-${referencePosition === "bottom" ? pct(reference.value) : "50%"})` }}>
            {reference.label}
          </span>
        </motion.span>
      </div>
      <span />
    </>
  );
  if (!data.length) return <ChartEmpty title={title} />;
  return (
    <figure className={cn("w-full", className)} aria-label={title}>
      <div aria-hidden className={cn("grid grid-cols-[minmax(6rem,9rem)_minmax(0,1fr)_auto] items-center gap-x-3", dense ? "gap-y-2" : "gap-y-3")}>
        {referencePosition === "top" && referenceRow}
        {data.map((d) => (
          <div key={d.id} className="contents">
            <span className="flex min-w-0 items-center gap-2 text-sm text-fg">
              {d.marker}
              <span className="truncate">{d.label}</span>
            </span>
            <div className="relative h-2.5 rounded-pill bg-surface-muted">
              <motion.div
                className={cn("h-full w-full origin-left rounded-pill", d.fillClassName ?? FILL[d.tone ?? "brand"])}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: Math.min(1, d.value / top) }}
                transition={{ duration: DURATION.slow * 2, ease: EASE_OUT }}
              />
              {reference && (
                <span className="pointer-events-none absolute -bottom-1.5 -top-1.5 left-0 right-0 overflow-hidden">
                  <motion.span className="absolute inset-0" animate={{ x: pct(reference.value) }} initial={false} transition={{ duration: DURATION.slow, ease: EASE_OUT }}>
                    <span className="absolute inset-y-0 left-0 w-px border-l border-dashed border-fg-muted" />
                  </motion.span>
                </span>
              )}
            </div>
            <span className={cn("min-w-10 text-right text-sm tabular", d.tone === "danger" ? "font-semibold text-danger" : "text-fg")}>{formatValue(d.value)}</span>
          </div>
        ))}
        {referencePosition === "bottom" && referenceRow}
      </div>
      {/* Wrapped: a table ignores the 1px box of sr-only and would stretch the page. */}
      <div className="sr-only">
        <table>
          <caption>{title}</caption>
          <tbody>
            {data.map((d) => (
              <tr key={d.id}>
                <th scope="row">{d.label}</th>
                <td>{formatValue(d.value)}</td>
              </tr>
            ))}
            {reference && (
              <tr>
                <th scope="row">{reference.label}</th>
                <td>{formatValue(reference.value)}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
