import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip as RTooltip } from "recharts";

import { ChartCard } from "@/components/charts/ChartCard";
import { ChartTooltip } from "@/components/charts/ChartTooltip";
import { seriesColor, SERIES_SLOTS } from "@/components/charts/series";
import { formatNumber } from "@/lib/format";
import { ChartEmpty } from "./ChartEmpty";

export interface DonutSlice {
  label: string;
  value: number;
  color?: string;
}

/**
 * Donut chart for a composition breakdown (fee status mix, check-in methods…).
 * Slices take the validated series colours in fixed order (max 5; fold the
 * rest into "Other"). `bare` drops the card and legend so the donut can sit
 * inside another card next to a custom legend; `center` labels the hole.
 */
export function DonutChart({
  data,
  title,
  subtitle,
  height = 224,
  valueFormatter = (v) => formatNumber(v),
  centerLabel,
  center,
  bare,
}: {
  data: DonutSlice[];
  title: string;
  subtitle?: string;
  height?: number;
  valueFormatter?: (v: number) => string;
  /** Legacy: shows the total with this caption in the hole. */
  centerLabel?: string;
  /** Custom text in the hole ("45%" / "Biometric"). */
  center?: { value: string; label: string };
  bare?: boolean;
}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  const hole = center ?? (centerLabel ? { value: valueFormatter(total), label: centerLabel } : null);
  const chart = (
    <figure className="relative" style={{ height }} aria-label={title}>
      <div aria-hidden className="h-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie animationDuration={700} rootTabIndex={-1} data={data} dataKey="value" nameKey="label" innerRadius="66%" outerRadius="92%" paddingAngle={2} strokeWidth={2} stroke="hsl(var(--color-surface))">
              {data.map((slice, i) => (
                <Cell key={slice.label} fill={slice.color ?? seriesColor(Math.min(i, SERIES_SLOTS - 1))} />
              ))}
            </Pie>
            <RTooltip content={<ChartTooltip valueFormatter={valueFormatter} />} />
            {!bare && (
              <Legend
                verticalAlign="bottom"
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: "0.75rem" }}
                formatter={(v) => <span className="text-fg-muted">{v}</span>}
              />
            )}
          </PieChart>
        </ResponsiveContainer>
      </div>
      {hole && (
        <div aria-hidden className={`pointer-events-none absolute inset-0 flex flex-col items-center justify-center ${bare ? "" : "pb-8"}`}>
          <p className="text-2xl font-semibold text-fg">{hole.value}</p>
          <p className="text-xs text-fg-muted">{hole.label}</p>
        </div>
      )}
      {/* Wrapped: a table ignores the 1px box of sr-only and would stretch the page. */}
      <div className="sr-only">
        <table>
          <caption>{title}</caption>
          <tbody>
            {data.map((d) => (
              <tr key={d.label}>
                <th scope="row">{d.label}</th>
                <td>{valueFormatter(d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
  if (!data.length || total === 0) return <ChartEmpty title={title} />;
  if (bare) return chart;
  return (
    <ChartCard title={title} subtitle={subtitle}>
      {chart}
    </ChartCard>
  );
}
