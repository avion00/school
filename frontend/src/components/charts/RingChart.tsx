import { motion } from "framer-motion";

import { DURATION, EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";

const SIZE = 64;

const STROKE_TONE = {
  brand: { fill: "stroke-primary", track: "stroke-primary-soft" },
  success: { fill: "stroke-success", track: "stroke-success-soft" },
  warning: { fill: "stroke-warning", track: "stroke-warning-soft" },
  danger: { fill: "stroke-danger", track: "stroke-danger-soft" },
  inverse: { fill: "stroke-primary-foreground", track: "stroke-primary-foreground/20" },
  // Attendance status tokens.
  present: { fill: "stroke-attendance-present", track: "stroke-attendance-present-soft" },
  late: { fill: "stroke-attendance-late", track: "stroke-attendance-late-soft" },
  absent: { fill: "stroke-attendance-absent", track: "stroke-attendance-absent-soft" },
  excused: { fill: "stroke-attendance-excused", track: "stroke-attendance-excused-soft" },
} as const;

export type RingTone = keyof typeof STROKE_TONE;

/** Box size when the value is shown inside (`showValue`). */
const BOX = { xs: "h-9 w-9 text-2xs", sm: "h-12 w-12 text-xs", md: "h-16 w-16 text-sm", lg: "h-24 w-24 text-xl", xl: "h-40 w-40 text-3xl" } as const;

/**
 * Single-percentage donut (attendance rate, workload). Without `showValue`
 * it is a bare SVG sized by `className` (KPI asides). With `showValue` the
 * number sits in the middle and `size` sets the box (table rows, KPI rings).
 */
export function RingChart({
  value,
  label,
  className,
  tone = "brand",
  thickness = 9,
  showValue,
  size = "md",
  format = (v) => `${Math.round(v)}%`,
}: {
  value: number;
  label: string;
  className?: string;
  tone?: RingTone;
  /** Stroke width in a 64-unit box. */
  thickness?: number;
  showValue?: boolean;
  size?: keyof typeof BOX;
  format?: (value: number) => string;
}) {
  const ratio = Math.min(1, Math.max(0, value / 100));
  const r = (SIZE - thickness) / 2;
  const c = 2 * Math.PI * r;
  const svg = (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role={showValue ? undefined : "img"} aria-label={showValue ? undefined : label} aria-hidden={showValue || undefined} className={cn("-rotate-90", showValue ? "absolute inset-0 h-full w-full" : cn("h-16 w-16", className))}>
      <circle cx={SIZE / 2} cy={SIZE / 2} r={r} fill="none" strokeWidth={thickness} className={STROKE_TONE[tone].track} />
      <motion.circle
        cx={SIZE / 2}
        cy={SIZE / 2}
        r={r}
        fill="none"
        strokeWidth={thickness}
        strokeLinecap="round"
        strokeDasharray={c}
        className={STROKE_TONE[tone].fill}
        initial={{ strokeDashoffset: c }}
        animate={{ strokeDashoffset: c * (1 - ratio) }}
        transition={{ duration: DURATION.slow * 2, ease: EASE_OUT }}
      />
    </svg>
  );
  if (!showValue) return svg;
  return (
    <span role="img" aria-label={label} className={cn("relative inline-flex shrink-0 items-center justify-center", BOX[size], className)}>
      {svg}
      <span aria-hidden className={cn("relative font-semibold tabular", tone === "inverse" ? "text-primary-foreground" : "text-fg")}>
        {format(value)}
      </span>
    </span>
  );
}
