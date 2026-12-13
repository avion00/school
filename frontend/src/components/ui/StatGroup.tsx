import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { CountUp } from "@/components/ui/CountUp";
import { IconTile } from "@/components/ui/IconTile";
import type { ChipTone } from "@/components/ui/StatusChip";
import { Skeleton } from "@/components/ui/skeleton";
import { Sparkline } from "@/components/charts/Sparkline";
import { TrendChip } from "@/components/ui/StatusChip";
import type { KpiTrend } from "@/components/ui/KpiCard";
import { cn } from "@/lib/utils";

export interface StatItem {
  label: string;
  /** A number counts up; anything else (text, a chip) renders as-is. */
  value: number | ReactNode;
  format?: (n: number) => string;
  trend?: KpiTrend;
  hint?: ReactNode;
  /** Small trend line right of the value. */
  sparkline?: number[];
  /** Strip layout: tinted icon tile left of the label + value. */
  icon?: LucideIcon;
  iconTone?: ChipTone;
}

/** Left hairline + padding: every 2nd item at 2 columns, every item but the first at 4 columns. */
function dividerClass(i: number) {
  return cn(i % 2 === 1 ? "sm:border-l sm:pl-6" : "sm:pl-0", i > 0 && "xl:border-l xl:pl-6");
}

/**
 * Row of stats separated by vertical hairlines ("Performance Overview").
 * 4 across on wide screens, 2×2 on tablets, stacked on phones.
 */
export function StatGroup({
  items,
  layout = "grid",
  aside,
  iconStyle = "tile",
  className,
}: {
  items: StatItem[];
  /** grid (default): 4 / 2 / 1 columns · strip: one compact row of icon + label + value (summary bars). */
  layout?: "grid" | "strip";
  /** Strip only: content after the stats (ring, AI chip…). */
  aside?: ReactNode;
  /** Strip only: tinted tiles (default) or large plain icons, with trends beside the value. */
  iconStyle?: "tile" | "plain";
  className?: string;
}) {
  const plain = iconStyle === "plain";
  if (layout === "strip") {
    return (
      <div className={cn("flex flex-wrap items-center gap-y-4", className)}>
        <ul className="flex flex-1 flex-wrap items-center gap-y-4">
          {items.map((item, i) => (
            <li key={item.label} className={cn("flex min-w-[8rem] flex-1 items-center gap-3 border-border pr-4", i > 0 && "sm:border-l sm:pl-5")}>
              {item.icon && <IconTile icon={item.icon} tone={item.iconTone} size={plain ? "lg" : "md"} round className={cn(plain && "bg-transparent [&_svg]:size-9")} />}
              <div className="min-w-0">
                <p className={cn("text-sm", plain ? "font-medium text-fg" : "text-fg-muted")}>{item.label}</p>
                <div className="flex items-center gap-2 text-2xl font-semibold tabular text-fg">
                  {typeof item.value === "number" ? <CountUp value={item.value} format={item.format} /> : item.value}
                  {plain && item.trend && <TrendChip {...item.trend} className="h-6 bg-transparent px-0 text-xs" />}
                </div>
              </div>
            </li>
          ))}
        </ul>
        {aside && <div className="flex flex-wrap items-center gap-4 border-border sm:border-l sm:pl-5">{aside}</div>}
      </div>
    );
  }
  return (
    <dl className={cn("grid grid-cols-1 gap-y-5 sm:grid-cols-2 xl:grid-cols-4", className)}>
      {items.map((item, i) => (
        <div
          key={item.label}
          className={cn("min-w-0 border-border sm:pr-6", dividerClass(i))}
        >
          <dt className="text-sm text-fg-muted">{item.label}</dt>
          <dd className="mt-2 flex flex-wrap items-center gap-3">
            <span className="text-3xl font-semibold tracking-tight text-fg">
              {typeof item.value === "number" ? <CountUp value={item.value} format={item.format} /> : item.value}
            </span>
            {item.trend && <TrendChip {...item.trend} />}
            {item.sparkline && item.sparkline.length > 1 && <Sparkline data={item.sparkline} area label={`${item.label} trend`} className="ml-auto h-10 w-24" />}
          </dd>
          {item.hint && <p className="mt-1 text-xs text-fg-muted">{item.hint}</p>}
        </div>
      ))}
    </dl>
  );
}

export function StatGroupSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-y-5 sm:grid-cols-2 xl:grid-cols-4" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={cn("space-y-3 border-border sm:pr-6", dividerClass(i))}>
          <Skeleton className="h-4 w-24 rounded-pill" />
          <Skeleton className="h-9 w-36" />
        </div>
      ))}
    </div>
  );
}
