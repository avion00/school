import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";

import { Card, ArrowButton, type CardArrowAction } from "@/components/ui/card";
import { CountUp } from "@/components/ui/CountUp";
import { IconTile } from "@/components/ui/IconTile";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendChip, type ChipTone } from "@/components/ui/StatusChip";
import { Sparkline, type SparklineTone } from "@/components/charts/Sparkline";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/format";

export interface KpiTrend {
  value: ReactNode;
  direction: "up" | "down";
  suffix?: ReactNode;
  positive?: "up" | "down";
}

export type KpiTone = "default" | "success" | "warning" | "danger";

export interface KpiCardProps {
  label: string;
  /** Numbers count up on mount; strings render as-is. Omit for a card that is only its visual and label. */
  value?: number | string;
  /** Small unit after the value ("46 tests"). */
  unit?: string;
  format?: (n: number) => string;
  icon?: LucideIcon;
  /** plain: icon before the label (dashboard) · tile: tinted tile left of label + value (student pages). */
  iconStyle?: "plain" | "tile";
  /** Tone of the icon tile (default brand). */
  iconTone?: ChipTone;
  /** Tile layout: a visual that replaces the icon tile (ring, avatar). */
  leading?: ReactNode;
  /** Tile layout: circular icon tile. */
  iconRound?: boolean;
  /** Solid brand card with waves. */
  highlighted?: boolean;
  /** Softly tinted card (e.g. "Retain / Repeat", "Transfer / Leave"). */
  tone?: KpiTone;
  trend?: KpiTrend;
  /** Anything below the value when there's no trend (progress bar, "1,150 of 1,245 present"…). */
  footer?: ReactNode;
  arrow?: CardArrowAction;
  /** Small element right of the label, before the ↗ (e.g. a "● Live" badge). */
  headerAside?: ReactNode;
  sparkline?: number[];
  /** Fill the sparkline area (gradient under the line). */
  sparklineArea?: boolean;
  /** Sparkline colour (brand by default; e.g. "late" / "absent" for attendance trends). */
  sparklineTone?: SparklineTone;
  /** Visual on the right of the value (ring chart, avatar…). Replaces the sparkline. */
  aside?: ReactNode;
  /** Short text right under the value ("periods/week"). */
  valueCaption?: ReactNode;
  /** kpi: big number (default) · lg: a step down · xl: for names ("Second Terminal Exam") · md: smaller. */
  valueSize?: "kpi" | "lg" | "xl" | "md";
  /** Custom content in place of the value row (two stats, ring + figure). */
  body?: ReactNode;
  /** Let a long label take a second line instead of being cut off. */
  wrapLabel?: boolean;
  /** Makes the whole card a link (for cards without an arrow). */
  link?: { to: string; label: string };
  /** Right after the label (an ⓘ "How is this calculated?" button). */
  info?: ReactNode;
  /** Makes the big number a link to the records behind it. */
  valueTo?: string;
  className?: string;
}

const VALUE_CLASS = { kpi: "whitespace-nowrap text-kpi", lg: "whitespace-nowrap text-3xl", xl: "line-clamp-2 text-xl leading-tight min-[1500px]:text-2xl", md: "line-clamp-2 text-xl leading-tight" } as const;

/** Characters that fit a card at the headline size, and the class for longer figures. */
const LONG_FIGURE = 12;
const LONG_VALUE_CLASS = "whitespace-nowrap text-2xl";

const TONE_CLASS: Record<KpiTone, string> = {
  default: "",
  success: "border-success/20 bg-success-soft/60",
  warning: "border-warning/20 bg-warning-soft",
  danger: "border-danger/20 bg-danger-soft",
};

/** Headline metric card: label + ↗, big number, trend chip or custom footer, optional visual aside. */
export function KpiCard({
  label,
  value,
  unit,
  format,
  icon: Icon,
  iconStyle = "plain",
  iconTone,
  leading,
  iconRound,
  highlighted,
  tone = "default",
  trend,
  footer,
  arrow,
  headerAside,
  sparkline,
  sparklineArea,
  sparklineTone,
  aside,
  valueCaption,
  valueSize = "kpi",
  body,
  link,
  wrapLabel,
  info,
  valueTo,
  className,
}: KpiCardProps) {
  const inverse = Boolean(highlighted);
  const tile = iconStyle === "tile" && (Icon || leading);
  const figure = typeof value === "number" ? <CountUp value={value} format={format} /> : value;
  // Long amounts ("NPR 1,845,600") take a step down so they stay inside the card;
  // beside an icon tile there is less room, so they take the smallest step.
  const text = typeof value === "number" ? (format ?? formatNumber)(value) : typeof value === "string" ? value : "";
  const long = (valueSize === "kpi" || valueSize === "lg") && text.length + (unit ? unit.length : 0) > LONG_FIGURE;
  const sizeClass = !long ? VALUE_CLASS[valueSize] : !tile && valueSize === "kpi" ? VALUE_CLASS.lg : LONG_VALUE_CLASS;
  const valueNode =
    value === undefined ? null : (
      <p className={cn(sizeClass, "font-semibold tracking-tight", inverse ? "text-primary-foreground" : "text-fg")}>
        {valueTo ? (
          <Link to={valueTo} className="rounded-control hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current">
            {figure}
          </Link>
        ) : (
          figure
        )}
        {unit && <span className="ml-1.5 text-lg font-medium">{unit}</span>}
      </p>
    );
  const valueBlock = valueCaption ? (
    <div>
      {valueNode}
      <p className={cn("mt-1 text-sm", inverse ? "text-primary-foreground/80" : "text-fg-muted")}>{valueCaption}</p>
    </div>
  ) : (
    valueNode
  );
  const bottom = trend ? <TrendChip {...trend} inverse={inverse} /> : footer;
  const visual =
    aside ??
    (sparkline && sparkline.length > 1 ? (
      <Sparkline data={sparkline} inverse={inverse} tone={sparklineTone} area={sparklineArea} className="h-12 w-24" label={`${label} trend`} />
    ) : null);

  const header = (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        {Icon && !tile && <Icon className={cn("h-5 w-5 shrink-0", inverse ? "text-primary-foreground" : "text-primary")} aria-hidden />}
        <h3 className={cn(wrapLabel ? "line-clamp-2 leading-tight" : "truncate", "font-medium tracking-tight", tile ? "pt-1 text-base" : "text-lg", inverse ? "text-primary-foreground" : "text-fg")}>
          {label}
        </h3>
        {info}
      </div>
      {(headerAside || arrow) && (
        <div className="flex shrink-0 items-center gap-2">
          {headerAside}
          {arrow && <ArrowButton {...arrow} tone={inverse ? "inverse" : "default"} />}
        </div>
      )}
    </div>
  );

  return (
    <Card variant={highlighted ? "highlighted" : "default"} interactive className={cn("h-full", TONE_CLASS[tone], className)}>
      {link && <Link to={link.to} aria-label={link.label} className="absolute inset-0 z-10 rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />}
      {tile ? (
        // Student pages: icon tile on the left, label / value / footer stacked beside it.
        <div className="flex h-full gap-4 p-card">
          {leading ?? (
            <IconTile
              icon={Icon as LucideIcon}
              tone={iconTone ?? (tone === "warning" ? "warning" : tone === "danger" ? "danger" : "brand")}
              size="lg"
              round={iconRound}
              className={cn(inverse && "bg-surface/15 text-primary-foreground", tone !== "default" && "bg-surface/70")}
            />
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            {header}
            {/* A figure too wide for the card pushes the visual to the next line instead of under it. */}
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <div className={cn(valueSize === "md" && "min-w-0 flex-1")}>{valueNode}</div>
              {visual && <div className="shrink-0">{visual}</div>}
            </div>
            {valueCaption && <p className={cn("-mt-1 text-sm", inverse ? "text-primary-foreground/80" : "text-fg-muted")}>{valueCaption}</p>}
            {bottom && <div className="mt-auto">{bottom}</div>}
          </div>
        </div>
      ) : (
        // Dashboard layout: label row, big value (+ visual), footer pinned to the bottom.
        <div className="flex h-full flex-col gap-card-body p-card">
          {header}
          {body ?? (
            <div className="flex items-end justify-between gap-3">
              {valueBlock}
              {visual && <div className="mb-1 shrink-0">{visual}</div>}
            </div>
          )}
          <div className="mt-auto">{bottom}</div>
        </div>
      )}
    </Card>
  );
}

export function KpiCardSkeleton({ className, tile }: { className?: string; tile?: boolean }) {
  return (
    <Card className={cn("h-full", className)}>
      <div className={cn("flex h-full p-card", tile ? "gap-4" : "flex-col gap-4")}>
        {tile && <Skeleton className="h-12 w-12 shrink-0 rounded-tile" />}
        <div className="flex flex-1 flex-col gap-4">
          <div className="flex items-start justify-between">
            <Skeleton className="h-5 w-32 rounded-pill" />
            <Skeleton className="h-8 w-8 rounded-pill" />
          </div>
          <Skeleton className="h-10 w-28" />
          <Skeleton className="mt-auto h-6 w-36 rounded-pill" />
        </div>
      </div>
    </Card>
  );
}
