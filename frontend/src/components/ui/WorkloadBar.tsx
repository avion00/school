import { ProgressBar } from "@/components/ui/ProgressBar";
import { workloadTone } from "@/lib/workload";
import { cn } from "@/lib/utils";

/**
 * Periods used vs the weekly limit: "▬▬▬▬ 26/30 periods". The bar turns amber
 * at the limit and red above it (the text too, so it never relies on colour alone).
 */
export function WorkloadBar({
  used,
  limit,
  unit = "periods",
  name,
  compact,
  className,
}: {
  used: number;
  limit: number;
  unit?: string;
  /** Whose workload (screen readers). */
  name?: string;
  /** Hide the unit ("26/30"). */
  compact?: boolean;
  className?: string;
}) {
  const tone = workloadTone(used, limit);
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <ProgressBar
        value={Math.min(used, limit)}
        max={limit}
        tone={tone === "success" ? "brand" : tone}
        size="sm"
        label={`${name ? `${name}: ` : ""}${used} of ${limit} ${unit}${tone === "danger" ? ", over the limit" : ""}`}
        className="min-w-16 flex-1"
      />
      <span className={cn("shrink-0 whitespace-nowrap text-xs tabular", tone === "danger" ? "font-semibold text-danger" : "text-fg")}>
        {used}/{limit}
        {!compact && ` ${unit}`}
      </span>
    </div>
  );
}
