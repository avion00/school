import { motion } from "framer-motion";

import { cn } from "@/lib/utils";

const SIZE = 64;
const STROKE = 6;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;

/**
 * Seconds left in a repeating cycle (e.g. a QR code that rotates every 30 s),
 * as a ring that empties smoothly and a number in the middle. Pass `cycleKey`
 * that changes each cycle so the ring restarts.
 */
export function CountdownRing({
  secondsLeft,
  total,
  cycleKey,
  label = "Time left",
  className,
}: {
  secondsLeft: number;
  total: number;
  cycleKey: string | number;
  label?: string;
  className?: string;
}) {
  const remaining = Math.max(0, Math.min(total, secondsLeft));
  return (
    <span role="timer" aria-label={`${label}: ${Math.ceil(remaining)} seconds`} className={cn("relative inline-flex h-16 w-16 shrink-0 items-center justify-center", className)}>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden className="absolute inset-0 h-full w-full -rotate-90">
        <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" strokeWidth={STROKE} className="stroke-primary-soft" />
        <motion.circle
          key={cycleKey}
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={R}
          fill="none"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={C}
          className="stroke-primary"
          initial={{ strokeDashoffset: C * (1 - remaining / total) }}
          animate={{ strokeDashoffset: C }}
          transition={{ duration: remaining, ease: "linear" }}
        />
      </svg>
      <span aria-hidden className="relative text-base font-semibold tabular text-fg">
        {Math.ceil(remaining)}s
      </span>
    </span>
  );
}
