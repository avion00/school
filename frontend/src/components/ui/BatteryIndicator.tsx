import { cn } from "@/lib/utils";

/** Small battery glyph filled to `level` (0–100): green, amber at ≤ 40, rose at ≤ 20. */
export function BatteryIndicator({ level, className }: { level: number; className?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(level)));
  const tone = pct <= 20 ? "bg-attendance-absent" : pct <= 40 ? "bg-attendance-late" : "bg-attendance-present";
  return (
    <span role="img" aria-label={`Battery ${pct}%`} title={`${pct}%`} className={cn("inline-flex items-center gap-0.5", className)}>
      <span className="relative h-3.5 w-7 overflow-hidden rounded border border-fg-muted/60 p-px">
        {/* Fill grows with scaleX (transform only). */}
        <span className={cn("block h-full w-full origin-left transition-transform duration-normal ease-out", tone)} style={{ transform: `scaleX(${pct / 100})` }} />
      </span>
      <span aria-hidden className="h-1.5 w-0.5 rounded-r-sm bg-fg-muted/60" />
    </span>
  );
}
