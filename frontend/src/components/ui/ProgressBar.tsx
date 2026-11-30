import { motion } from "framer-motion";

import { DURATION, EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";

const TRACK = {
  default: "bg-surface-muted",
  inverse: "bg-primary-foreground/15",
} as const;

const FILL = {
  brand: "bg-primary",
  "brand-light": "bg-primary-mid",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  inverse: "bg-primary-light",
} as const;

const HEIGHT = { xs: "h-1.5", sm: "h-2", md: "h-2.5", lg: "h-3" } as const;

/**
 * Horizontal progress bar. The fill animates with transform (scaleX) only.
 * `value` is 0–`max`.
 */
export function ProgressBar({
  value,
  max = 100,
  tone = "brand",
  track = "default",
  size = "sm",
  label,
  showValue,
  formatValue = (v) => `${Math.round(v)}%`,
  striped,
  className,
}: {
  value: number;
  max?: number;
  tone?: keyof typeof FILL;
  track?: keyof typeof TRACK;
  size?: keyof typeof HEIGHT;
  /** Accessible name, e.g. "78% of monthly target". */
  label: string;
  /** Print the value after the bar (table cells: "▬▬▬ 92%"). */
  showValue?: boolean;
  formatValue?: (value: number) => string;
  /** Moving stripes on the fill (work in progress: extracting, importing). */
  striped?: boolean;
  className?: string;
}) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  if (showValue) {
    return (
      <div className={cn("flex items-center gap-3", className)}>
        <ProgressBar value={value} max={max} tone={tone} track={track} size={size} label={label} striped={striped} className="flex-1" />
        <span className="w-10 shrink-0 text-right text-body font-medium tabular text-fg">{formatValue(value)}</span>
      </div>
    );
  }
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn("w-full overflow-hidden rounded-pill", HEIGHT[size], TRACK[track], className)}
    >
      <motion.div
        className={cn("h-full w-full origin-left rounded-pill", FILL[tone], striped && "bg-progress-stripes")}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: ratio }}
        transition={{ duration: DURATION.slow * 2, ease: EASE_OUT }}
      />
    </div>
  );
}
