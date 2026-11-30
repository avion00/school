import { seriesColor, type SeriesDef } from "@/components/charts/series";
import { cn } from "@/lib/utils";

/** Legend for categorical series (color swatch + label, in series order). */
export function ChartLegendSeries({ series, className }: { series: SeriesDef[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-4 gap-y-1", className)}>
      {series.map((s, i) => (
        <li key={s.key} className="flex items-center gap-1.5 text-xs text-fg-muted">
          {s.dashed !== undefined ? (
            <span aria-hidden className="w-4 border-t-2 border-dashed" style={{ borderColor: seriesColor(s.dashed) }} />
          ) : s.hatched ? (
            <span aria-hidden className="h-2.5 w-2.5 rounded-pill bg-hatch ring-1 ring-inset ring-border" />
          ) : (
            <span aria-hidden className={cn("h-2.5 w-2.5 rounded-pill", s.ghost && "opacity-30")} style={{ background: s.color ?? seriesColor(s.ghost ? 0 : i) }} />
          )}
          {s.label}
        </li>
      ))}
    </ul>
  );
}
