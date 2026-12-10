import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart as ReRadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

import { ChartTooltipCard } from "@/components/charts/ChartTooltipCard";
import { cn } from "@/lib/utils";
import { ChartEmpty } from "./ChartEmpty";

export interface RadarDatum {
  axis: string;
  value: number;
  /** Optional comparison (e.g. school average or last term). */
  compare?: number;
}

/**
 * Score profile over several axes (0–100), one filled brand shape with an
 * optional dashed comparison outline. Renders a visually hidden table, so no
 * value is tooltip-only.
 */
export function RadarChart({
  data,
  title,
  valueLabel = "Score",
  compareLabel = "Average",
  height = 260,
  className,
}: {
  data: RadarDatum[];
  title: string;
  valueLabel?: string;
  compareLabel?: string;
  height?: number;
  className?: string;
}) {
  const hasCompare = data.some((d) => d.compare !== undefined);
  if (!data.length) return <ChartEmpty title={title} />;
  return (
    <figure className={cn("w-full", className)} aria-label={title}>
      <div aria-hidden style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ReRadarChart data={data} outerRadius="68%" margin={{ top: 8, right: 24, bottom: 8, left: 24 }}>
            <PolarGrid stroke="hsl(var(--color-border))" />
            <PolarAngleAxis dataKey="axis" tick={{ className: "fill-fg-muted text-xs" }} />
            <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
            {hasCompare && (
              <Radar
                name={compareLabel}
                dataKey="compare"
                stroke="hsl(var(--color-text-muted))"
                strokeDasharray="4 4"
                fill="transparent"
                isAnimationActive
                animationDuration={700}
              />
            )}
            <Radar
              name={valueLabel}
              dataKey="value"
              stroke="hsl(var(--color-primary))"
              strokeWidth={2}
              fill="hsl(var(--color-primary))"
              fillOpacity={0.18}
              dot={{ r: 4, fill: "hsl(var(--color-primary))", strokeWidth: 0 }}
              isAnimationActive
              animationDuration={700}
            />
            <Tooltip cursor={false} content={<ChartTooltipCard />} />
          </ReRadarChart>
        </ResponsiveContainer>
      </div>
      {/* Wrapped: a table ignores the 1px box of sr-only and would stretch the page. */}
      <div className="sr-only">
        <table>
          <caption>{title}</caption>
          <thead>
            <tr>
              <th>Area</th>
              <th>{valueLabel}</th>
              {hasCompare && <th>{compareLabel}</th>}
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.axis}>
                <td>{d.axis}</td>
                <td>{d.value}</td>
                {hasCompare && <td>{d.compare ?? "—"}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
