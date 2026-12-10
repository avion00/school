import { useId } from "react";
import { useReducedMotion } from "framer-motion";
import { Bar, CartesianGrid, Cell, LabelList, BarChart as RBarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { ChartLegendSeries } from "@/components/charts/ChartLegendSeries";
import { ChartTooltipCard } from "@/components/charts/ChartTooltipCard";
import { HatchPattern, hatchFill } from "@/components/charts/HatchPattern";
import { AXIS_TICK, seriesColor, type SeriesDef } from "@/components/charts/series";
import { ChartEmpty } from "./ChartEmpty";

const BAR_RADIUS = 4;
const BAR_GAP = 2;
const GHOST_OPACITY = 0.3;
const GHOST_DELAY_MS = 250;

/**
 * Grouped (or stacked) bars for comparing categories, one or more series.
 * Thin bars with 4px rounded ends, a 2px gap between bars, hairline
 * horizontal grid, legend for ≥2 series, hover tooltip on each category.
 */
export function BarChart<T extends Record<string, string | number>>({
  data,
  xKey,
  series,
  title,
  stacked,
  height = 260,
  formatValue,
  valueLabels,
  badge,
  barSize = 28,
  cellClassName,
  onSelect,
}: {
  data: T[];
  xKey: keyof T & string;
  series: SeriesDef<keyof T & string>[];
  title: string;
  stacked?: boolean;
  height?: number;
  formatValue?: (v: number) => string;
  /** Print the value above each bar (ghost bars stay unlabelled). */
  valueLabels?: boolean;
  /** A short word above one category's first bar ("Lowest"). */
  badge?: { index: number; label: string };
  /** Widest a bar grows (px). */
  barSize?: number;
  /** A token fill class for one bar (flags a category); undefined keeps the series colour. */
  cellClassName?: (row: T, seriesKey: string) => string | undefined;
  /** Clicking a category opens its records. */
  onSelect?: (index: number) => void;
}) {
  const reduce = useReducedMotion();
  const hatchId = `bar-hatch-${useId().replace(/:/g, "")}`;
  if (!data.length) return <ChartEmpty title={title} />;
  return (
    <figure className="w-full" aria-label={title}>
      {series.length > 1 && <ChartLegendSeries series={series} className="mb-3" />}
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <RBarChart
            data={data}
            barGap={BAR_GAP}
            margin={{ top: valueLabels || badge ? 22 : 4, right: 4, bottom: 0, left: 0 }}
            className={onSelect ? "cursor-pointer" : undefined}
            onClick={(s) => {
              if (onSelect && typeof s?.activeTooltipIndex === "number") onSelect(s.activeTooltipIndex);
            }}
          >
            {series.some((s) => s.hatched) && (
              <defs>
                <HatchPattern id={hatchId} />
              </defs>
            )}
            <CartesianGrid vertical={false} className="stroke-border" />
            <XAxis dataKey={xKey} axisLine={false} tickLine={false} tick={AXIS_TICK} tickMargin={8} />
            <YAxis axisLine={false} tickLine={false} tick={AXIS_TICK} width={48} tickFormatter={formatValue} />
            <Tooltip cursor={{ className: "fill-surface-muted" }} content={<ChartTooltipCard formatValue={formatValue} />} />
            {series.map((s, i) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.label}
                fill={s.hatched ? hatchFill(hatchId) : s.color ?? seriesColor(s.ghost ? 0 : i)}
                fillOpacity={s.ghost ? GHOST_OPACITY : 1}
                stackId={stacked ? "stack" : undefined}
                radius={stacked && i < series.length - 1 ? 0 : [BAR_RADIUS, BAR_RADIUS, 0, 0]}
                maxBarSize={barSize}
                // Current bars grow from the baseline; the ghosts of the earlier period follow.
                animationBegin={s.ghost ? GHOST_DELAY_MS : 0}
                isAnimationActive={!reduce}
                animationDuration={700}
              >
                {cellClassName &&
                  data.map((row, r) => {
                    // A class beats the fill attribute, so only flagged bars change colour.
                    return <Cell key={r} className={cellClassName(row, s.key)} />;
                  })}
                {valueLabels && !s.ghost && !stacked && (
                  <LabelList dataKey={s.key} position="top" className="fill-fg text-xs font-medium" formatter={formatValue} />
                )}
                {badge && i === 0 && (
                  <LabelList
                    dataKey={s.key}
                    content={({ x, y, width, index }) =>
                      index === badge.index ? (
                        <text x={Number(x) + Number(width) / 2} y={Number(y) - (valueLabels ? 18 : 6)} textAnchor="middle" className="fill-danger text-2xs font-semibold">
                          {badge.label}
                        </text>
                      ) : null
                    }
                  />
                )}
              </Bar>
            ))}
          </RBarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
