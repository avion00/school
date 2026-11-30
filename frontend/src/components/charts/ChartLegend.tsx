import { cn } from "@/lib/utils";

export type LegendSwatch = "dark" | "primary" | "mid" | "light" | "hatch";

const SWATCH: Record<LegendSwatch, string> = {
  dark: "bg-primary-dark",
  primary: "bg-primary",
  mid: "bg-primary-mid",
  light: "bg-primary-light",
  hatch: "bg-hatch bg-surface ring-1 ring-inset ring-hatch/60",
};

/** Inline legend: colored dot + label per item. Text stays in text tokens. */
export function ChartLegend({ items, className }: { items: { label: string; swatch: LegendSwatch }[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap items-center justify-center gap-x-5 gap-y-2", className)}>
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-2 text-body text-fg">
          <span aria-hidden className={cn("h-3.5 w-3.5 shrink-0 rounded-pill", SWATCH[item.swatch])} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
