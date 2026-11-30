import { motion } from "framer-motion";

import { DURATION, EASE_OUT, STAGGER } from "@/lib/motion";
import { cn } from "@/lib/utils";

export type BarcodeTone = "neutral" | "mixed" | "solid" | "success" | "danger";

const BAR_COUNT = 10;

/**
 * Number + a row of thin vertical lines ("barcode") showing a share.
 *  - neutral: all grey (a raw count, e.g. applications)
 *  - mixed:   `ratio` of the lines in brand, the rest light (partial progress)
 *  - solid:   all dark brand (final stage)
 *  - success / danger: `ratio` of the lines in green / red, the rest faded (valid / error counts)
 */
export function BarcodeStat({
  label,
  value,
  ratio = 1,
  tone = "neutral",
  className,
}: {
  label: string;
  value: number | string;
  /** 0–1: share of lines drawn filled (used by "mixed"). */
  ratio?: number;
  tone?: BarcodeTone;
  className?: string;
}) {
  const filled = Math.round(Math.min(1, Math.max(0, ratio)) * BAR_COUNT);
  const lineClass = (i: number) => {
    if (tone === "neutral") return "bg-border";
    if (tone === "solid") return "bg-primary-dark";
    if (tone === "success") return i < filled ? "bg-success" : "bg-success/30";
    if (tone === "danger") return i < filled ? "bg-danger" : "bg-danger/25";
    return i < filled ? "bg-primary-mid" : "bg-primary-light/60";
  };
  return (
    <div className={cn("flex min-w-0 flex-col", className)}>
      <p className="text-body text-fg-muted">{label}</p>
      <p className={cn("mt-2 text-3xl font-medium tracking-tight", tone === "success" ? "text-success" : tone === "danger" ? "text-danger" : "text-fg")}>{value}</p>
      <div className="mt-auto flex h-14 items-end justify-between gap-1 pt-4" aria-hidden>
        {Array.from({ length: BAR_COUNT }, (_, i) => (
          <motion.span
            key={i}
            className={cn("h-full w-1 origin-bottom rounded-pill", lineClass(i))}
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ duration: DURATION.slow, ease: EASE_OUT, delay: i * STAGGER }}
          />
        ))}
      </div>
    </div>
  );
}
