import { useId } from "react";
import { motion, useReducedMotion } from "framer-motion";

import { DURATION, EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";

const VIEW_W = 100;
const VIEW_H = 40;
const PAD_Y = 6;

/**
 * A small trend line with a soft area and a dot per point (GPA across exams,
 * a score over terms). Fills its box: the line and area stretch with the
 * width, the dots stay round (drawn in HTML on top). The line fades in on
 * mount (not under reduced motion). Each dot carries its label for hover and
 * screen readers.
 */
export function DotTrend({ points, label, format = (v) => String(v), className }: { points: { label: string; value: number }[]; label: string; format?: (v: number) => string; className?: string }) {
  const id = useId();
  const reduce = useReducedMotion();
  if (points.length < 2) return null;
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pad = 100 / (points.length * 2);
  const xy = points.map((p, i) => ({
    x: pad + (i / (points.length - 1)) * (100 - pad * 2),
    y: PAD_Y + (1 - (p.value - min) / span) * (VIEW_H - PAD_Y * 2),
  }));
  const line = xy.map((p, i) => `${i ? "L" : "M"} ${p.x} ${p.y}`).join(" ");
  const area = `${line} L ${xy[xy.length - 1].x} ${VIEW_H} L ${xy[0].x} ${VIEW_H} Z`;
  const summary = `${label}: ${points.map((p) => `${p.label} ${format(p.value)}`).join(", ")}`;

  return (
    <div role="img" aria-label={summary} className={cn("relative h-24 w-full", className)}>
      <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="none" aria-hidden className="absolute inset-0 h-full w-full overflow-visible">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" className="[stop-color:hsl(var(--color-primary))] [stop-opacity:0.22]" />
            <stop offset="100%" className="[stop-color:hsl(var(--color-primary))] [stop-opacity:0]" />
          </linearGradient>
        </defs>
        <motion.path d={area} fill={`url(#${id})`} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: DURATION.slow, ease: EASE_OUT }} />
        <motion.path
          d={line}
          fill="none"
          className="stroke-primary"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: DURATION.slow, ease: EASE_OUT }}
        />
      </svg>
      {xy.map((p, i) => (
        <span
          key={points[i].label}
          title={`${points[i].label}: ${format(points[i].value)}`}
          aria-hidden
          className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-pill border-2 border-card bg-primary shadow-card"
          style={{ left: `${p.x}%`, top: `${(p.y / VIEW_H) * 100}%` }}
        />
      ))}
    </div>
  );
}
