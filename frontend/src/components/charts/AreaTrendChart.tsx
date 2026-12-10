import { useId } from "react";
import { useReducedMotion } from "framer-motion";
import { Area, Bar, CartesianGrid, ComposedChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { ChartLegendSeries } from "@/components/charts/ChartLegendSeries";
import { ChartTooltipCard } from "@/components/charts/ChartTooltipCard";
import { HatchPattern, hatchFill } from "@/components/charts/HatchPattern";
import { AXIS_TICK, seriesColor, type SeriesDef } from "@/components/charts/series";
import { ChartEmpty } from "./ChartEmpty";

const LINE_WIDTH = 2;
const FILL_TOP_OPACITY = 0.22;
const REF_PILL = { height: 22, padX: 10, charWidth: 6.6 } as const;
/** Data key of the hidden band series (weekends / holidays). */
const BAND_KEY = "__band";

interface RefLabelProps {
  viewBox?: { x?: number; y?: number };
  value?: string;
}

/** Pill label on top of the reference line ("School starts 9:00"). */
function ReferencePill({ viewBox, value = "" }: RefLabelProps) {
  const x = viewBox?.x ?? 0;
  const y = viewBox?.y ?? 0;
  const width = value.length * REF_PILL.charWidth + REF_PILL.padX * 2;
  return (
    <g>
      <rect x={x - width / 2} y={y - REF_PILL.height - 2} width={width} height={REF_PILL.height} rx={REF_PILL.height / 2} stroke="none" className="fill-primary" />
      <text x={x} y={y - REF_PILL.height / 2 - 2} textAnchor="middle" dominantBaseline="central" stroke="none" className="fill-primary-foreground text-xs font-medium">
        {value}
      </text>
    </g>
  );
}

/**
 * Change over time: 2px lines with a soft gradient fill, crosshair + one
 * tooltip listing every series at that point, legend for ≥2 series.
 * Optional: a labelled reference line (`reference`), hatched day bands for
 * weekends / holidays (`bandKey` marks the rows), dots on points, line-only.
 */
export function AreaTrendChart<T extends Record<string, string | number | boolean | null>>({
  data,
  xKey,
  series,
  title,
  height = 260,
  formatValue,
  reference,
  bandKey,
  yDomain,
  yTicks,
  xTicks,
  dots,
  fill = true,
}: {
  data: T[];
  xKey: keyof T & string;
  series: SeriesDef<keyof T & string>[];
  title: string;
  height?: number;
  formatValue?: (v: number) => string;
  /** Dashed vertical marker with a pill label, at an x value. */
  reference?: { x: string; label: string };
  /** Boolean key: rows where it is true get a hatched background band (no data). */
  bandKey?: keyof T & string;
  yDomain?: [number, number];
  yTicks?: number[];
  /** Only these x values get a tick label. */
  xTicks?: string[];
  /** Dot on every point (short series). */
  dots?: boolean;
  /** Gradient under the lines (default) or lines only. */
  fill?: boolean;
}) {
  const id = useId();
  const reduce = useReducedMotion();
  const hatchId = `${id}-hatch`;
  const top = yDomain?.[1];
  const rows = bandKey ? data.map((d) => ({ ...d, [BAND_KEY]: d[bandKey] ? (top ?? 100) : null })) : data;
  if (!data.length) return <ChartEmpty title={title} />;
  return (
    <figure className="w-full" aria-label={title}>
      {series.length > 1 && <ChartLegendSeries series={series} className="mb-3" />}
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: reference ? 30 : 4, right: xTicks ? 36 : 4, bottom: 0, left: 0 }} barCategoryGap={bandKey ? "8%" : undefined}>
            <defs>
              {bandKey && <HatchPattern id={hatchId} />}
              {series.map((s, i) => (
                <linearGradient key={s.key} id={`${id}-${i}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={seriesColor(i)} stopOpacity={fill ? FILL_TOP_OPACITY : 0} />
                  <stop offset="100%" stopColor={seriesColor(i)} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} className="stroke-border" />
            <XAxis dataKey={xKey} axisLine={false} tickLine={false} tick={AXIS_TICK} tickMargin={8} ticks={xTicks} interval={xTicks ? 0 : "preserveEnd"} />
            <YAxis axisLine={false} tickLine={false} tick={AXIS_TICK} width={48} tickFormatter={formatValue} domain={yDomain} ticks={yTicks} />
            {bandKey && <Bar dataKey={BAND_KEY} fill={hatchFill(hatchId)} isAnimationActive={false} tooltipType="none" legendType="none" radius={4} />}
            <Tooltip cursor={{ className: "stroke-fg-muted", strokeWidth: 1 }} content={<ChartTooltipCard formatValue={formatValue} />} />
            {reference && (
              <ReferenceLine x={reference.x} strokeDasharray="4 4" stroke="hsl(var(--color-primary))" strokeWidth={1.5} label={<ReferencePill value={reference.label} />} ifOverflow="extendDomain" />
            )}
            {series.map((s, i) => (
              <Area
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                // A dashed "previous period" line takes the colour of the series it compares with.
                stroke={seriesColor(s.dashed ?? i)}
                strokeWidth={s.dashed === undefined ? LINE_WIDTH : 1.5}
                strokeDasharray={s.dashed === undefined ? undefined : "5 5"}
                strokeOpacity={s.dashed === undefined ? 1 : 0.55}
                fill={s.dashed === undefined ? `url(#${id}-${i})` : "none"}
                dot={dots && s.dashed === undefined ? { r: 3, strokeWidth: 0, fill: seriesColor(i) } : false}
                activeDot={{ r: 5, strokeWidth: 2, className: "stroke-surface" }}
                connectNulls
                isAnimationActive={!reduce}
                animationDuration={700}
              />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
