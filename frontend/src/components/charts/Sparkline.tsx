import { useId } from "react";
import { motion } from "framer-motion";

import { DURATION, EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";

const VIEW_W = 100;
const VIEW_H = 32;
const PAD = 2;
const AREA_TOP_OPACITY = 0.28;

/** Line + fill colour per tone (brand by default; attendance statuses for late / absent trends). */
const TONE = {
  brand: { stroke: "stroke-primary-mid", stop: "[stop-color:hsl(var(--color-primary-mid))]" },
  inverse: { stroke: "stroke-primary-foreground", stop: "[stop-color:hsl(var(--color-primary-foreground))]" },
  present: { stroke: "stroke-attendance-present", stop: "[stop-color:hsl(var(--color-present))]" },
  late: { stroke: "stroke-attendance-late", stop: "[stop-color:hsl(var(--color-late))]" },
  absent: { stroke: "stroke-attendance-absent", stop: "[stop-color:hsl(var(--color-absent))]" },
  excused: { stroke: "stroke-attendance-excused", stop: "[stop-color:hsl(var(--color-excused))]" },
} as const;

export type SparklineTone = Exclude<keyof typeof TONE, "inverse">;

/** Tiny trend line without axes; `area` adds a soft gradient fill. The stroke draws in on mount. */
export function Sparkline({
  data,
  inverse,
  tone = "brand",
  area,
  label,
  className,
}: {
  data: number[];
  inverse?: boolean;
  tone?: SparklineTone;
  area?: boolean;
  label: string;
  className?: string;
}) {
  const id = useId();
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pts = data.map((v, i) => ({
    x: PAD + (i / (data.length - 1)) * (VIEW_W - PAD * 2),
    y: VIEW_H - PAD - ((v - min) / span) * (VIEW_H - PAD * 2),
  }));
  const line = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const areaPath = `M ${pts[0].x} ${VIEW_H} L ${line.replace(/ /g, " L ")} L ${pts[pts.length - 1].x} ${VIEW_H} Z`;
  const colors = TONE[inverse ? "inverse" : tone];

  return (
    <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="none" role="img" aria-label={label} className={cn("overflow-visible", className)}>
      {area && (
        <>
          <defs>
            <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" className={colors.stop} stopOpacity={AREA_TOP_OPACITY} />
              <stop offset="100%" className={colors.stop} stopOpacity={0} />
            </linearGradient>
          </defs>
          <motion.path
            d={areaPath}
            fill={`url(#${id}-fill)`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: DURATION.slow * 2, ease: EASE_OUT }}
          />
        </>
      )}
      <motion.polyline
        points={line}
        fill="none"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        className={colors.stroke}
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: DURATION.slow * 2, ease: EASE_OUT }}
      />
    </svg>
  );
}
