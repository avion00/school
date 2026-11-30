import type { LucideIcon } from "lucide-react";

import { ChartLegend, type LegendSwatch } from "@/components/charts/ChartLegend";
import { GaugeChart, type GaugeSegment, type GaugeSegmentKind } from "@/components/charts/GaugeChart";
import { Card, type CardArrowAction } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const LEGEND_SWATCH: Record<GaugeSegmentKind, LegendSwatch> = { primary: "primary", light: "light", hatch: "hatch" };

/** Gauge + legend, without card chrome (for cards that load their data). */
export function GaugePanel({
  title,
  segments,
  value,
  caption,
}: {
  title: string;
  segments: GaugeSegment[];
  value: string;
  caption?: string;
}) {
  const summary = `${title}: ${value} ${caption ?? ""}. ${segments.map((s) => `${s.label} ${s.value}`).join(", ")}`;
  return (
    <div className="flex h-full flex-col justify-between gap-5">
      <GaugeChart segments={segments} value={value} caption={caption} label={summary} />
      <ChartLegend items={segments.map((s) => ({ label: s.label, swatch: LEGEND_SWATCH[s.kind] }))} />
    </div>
  );
}

/** Card with a semicircle gauge and its legend ("Fee Collection Progress"). */
export function GaugeCard({
  title,
  icon,
  segments,
  value,
  caption,
  arrow,
  className,
}: {
  title: string;
  icon?: LucideIcon;
  segments: GaugeSegment[];
  value: string;
  caption?: string;
  arrow?: CardArrowAction;
  className?: string;
}) {
  return (
    <Card title={title} icon={icon} arrow={arrow} className={cn("h-full", className)}>
      <GaugePanel title={title} segments={segments} value={value} caption={caption} />
    </Card>
  );
}

export function GaugeSkeleton() {
  return (
    <div className="flex h-full flex-col items-center justify-between gap-5" aria-hidden>
      <Skeleton className="aspect-[2/1] w-full max-w-[15rem] rounded-t-full" />
      <div className="flex gap-4">
        <Skeleton className="h-4 w-20 rounded-pill" />
        <Skeleton className="h-4 w-16 rounded-pill" />
        <Skeleton className="h-4 w-16 rounded-pill" />
      </div>
    </div>
  );
}
