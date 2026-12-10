/** Syllabus covered, with a marker where the plan expects it to be by today. */
import { motion } from "framer-motion";

import { StatusChip, type ChipTone } from "@/components/ui/StatusChip";
import { useFormat } from "@/hooks/useFormat";
import { SYLLABUS_STATE_LABEL } from "@/lib/academics/syllabus";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { SyllabusState } from "@/types/academics";

const TONE: Record<SyllabusState, ChipTone> = { behind: "warning", "on-track": "success", ahead: "info" };
const FILL: Record<SyllabusState, string> = { behind: "bg-warning", "on-track": "bg-primary", ahead: "bg-primary-mid" };

export function SyllabusStateChip({ state }: { state: SyllabusState }) {
  return (
    <StatusChip tone={TONE[state]} size="sm" dot>
      {SYLLABUS_STATE_LABEL[state]}
    </StatusChip>
  );
}

export function SyllabusProgressBar({ actual, expected, state, label, showValue = true, className }: { actual: number; expected: number; state: SyllabusState; label: string; showValue?: boolean; className?: string }) {
  const format = useFormat();
  const text = `${label}: ${format.percent(actual, 0)} covered, ${format.percent(expected, 0)} expected, ${SYLLABUS_STATE_LABEL[state]}`;
  const ease = { duration: DURATION.slow, ease: EASE_OUT };
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div role="meter" aria-label={text} aria-valuemin={0} aria-valuemax={100} aria-valuenow={actual} className="relative min-w-[4rem] flex-1 py-1">
        <div className="h-2 overflow-hidden rounded-pill bg-surface-muted">
          <motion.div className={cn("h-full w-full origin-left rounded-pill", FILL[state])} initial={{ scaleX: 0 }} animate={{ scaleX: Math.min(100, actual) / 100 }} transition={ease} />
        </div>
        {/* The track slides, so the marker moves with transforms only. */}
        <motion.div aria-hidden className="pointer-events-none absolute inset-0" initial={{ x: "0%" }} animate={{ x: `${Math.min(100, expected)}%` }} transition={ease}>
          <span className="absolute left-0 top-0 h-4 w-0.5 -translate-x-1/2 rounded-pill bg-fg/70" />
        </motion.div>
      </div>
      {showValue && (
        <span className="shrink-0 text-xs tabular text-fg-muted">
          <span className="font-semibold text-fg">{format.percent(actual, 0)}</span> / {format.percent(expected, 0)}
        </span>
      )}
    </div>
  );
}
