import { useId, useState, type KeyboardEvent } from "react";
import { useReducedMotion } from "framer-motion";
import { Bar, BarChart, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { ChartTooltipPill, TOOLTIP_PILL_HEADROOM } from "@/components/charts/ChartTooltipPill";
import { HatchPattern, hatchFill } from "@/components/charts/HatchPattern";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/format";
import { ChartEmpty } from "./ChartEmpty";

/** Brand ladder, plus `warning` to flag one column (e.g. the lowest class). */
export type ColumnTone = "dark" | "primary" | "mid" | "light" | "warning";

export interface ColumnDatum {
  label: string;
  /** null = no data (holiday, weekend, not yet collected): drawn as a full hatched pill. */
  value: number | null;
  /** Hatch this column even though it has a value (e.g. "below target", "results pending"). */
  hatched?: boolean;
  /** Longer name for screen readers / the data table (e.g. "Monday"). */
  fullLabel?: string;
  /**
   * Pill variant: split the column into stacked segments (bottom first), each
   * with its own fill class (e.g. subjects of a day). Segments are separated by
   * a 2px surface gap; the data table lists them.
   */
  stack?: { key: string; label: string; value: number; fillClassName: string }[];
  /** Overrides the tone with a token fill class (e.g. a grade colour). */
  fillClassName?: string;
}

export interface ColumnChartProps {
  data: ColumnDatum[];
  /** Accessible title of the chart, e.g. "Weekly attendance". */
  title: string;
  variant?: "pill" | "lollipop";
  /** Plot height in px; the x-axis band is added on top of it. */
  height?: number;
  /** Upper bound of the value axis (defaults to the data max). */
  max?: number;
  /** Index highlighted when nothing is hovered (defaults to the highest value). */
  defaultActive?: number;
  formatValue?: (v: number) => string;
  /** Value-axis ticks; omit to hide the axis. */
  yTicks?: number[];
  formatTick?: (v: number) => string;
  /** Print the value above every column (then the hover pill is not shown). */
  valueLabels?: boolean;
  /** A badge above one column, e.g. { index: 4, label: "Top" }. */
  badge?: { index: number; label: string };
  /** Lollipop only: "pill" (wide bar, default) or "dot" (thin brand stem + dot) for the active column. */
  activeStyle?: "pill" | "dot";
  /** Tone for non-active columns. Default: a value ladder (higher = darker). */
  tone?: (d: ColumnDatum, index: number, max: number) => ColumnTone;
  /** A dashed line across the plot with its label at the end ("Avg 3.2"). */
  reference?: { value: number; label: string };
  /** Pill variant: corner radius in px (default: fully rounded). */
  radius?: number;
  /** Widest a pill column grows (px). */
  maxBarSize?: number;
  /** Clicking a column (or Enter on the highlighted one) opens its records. */
  onSelect?: (index: number) => void;
  className?: string;
}

const FILL: Record<ColumnTone, string> = {
  dark: "fill-primary-dark",
  primary: "fill-primary",
  mid: "fill-primary-mid",
  light: "fill-primary-light",
  warning: "fill-attendance-late",
};

const X_AXIS_HEIGHT = 28;
const REFERENCE_LABEL_WIDTH = 64;
const TWO_LINE_AXIS_HEIGHT = 44;
const LINE_HEIGHT_EM = 1.25;

/** Axis label; "Class 10" wraps to two lines ("Class" / "10") so long category names never collide. */
function axisTick({ x, y, payload }: { x: number; y: number; payload: { value: string } }) {
  const parts = String(payload.value).split(" ");
  const lines = parts.length > 1 ? [parts.slice(0, -1).join(" "), parts[parts.length - 1]] : parts;
  return (
    <text x={x} y={y} textAnchor="middle" className="fill-fg text-body font-medium">
      {lines.map((line, i) => (
        <tspan key={line} x={x} dy={i === 0 ? "0.9em" : `${LINE_HEIGHT_EM}em`}>
          {line}
        </tspan>
      ))}
    </text>
  );
}
const LOLLIPOP = { dot: 6, stem: 2, activeWidth: 28 } as const;
const ANIMATION_MS = 700;
/** Hatched "no data" columns are drawn to this share of the axis height. */
const EMPTY_HEIGHT_RATIO = 0.92;

/** Default ladder: ≥90% of max → primary, ≥75% → mid, else light. */
function valueLadder(d: ColumnDatum, _i: number, max: number): ColumnTone {
  if (d.value === null) return "light";
  const r = d.value / max;
  return r >= 0.9 ? "primary" : r >= 0.75 ? "mid" : "light";
}

interface ShapeProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  index?: number;
}

/**
 * Category column chart in the dashboard style, built on Recharts.
 *  - pill: fully rounded bars (Weekly Attendance, Class Performance)
 *  - lollipop: thin stems with dots; the active column becomes a wide pill (Fee Income)
 * Hover anywhere in a column's band (or use ←/→ when focused) to move the
 * highlight; the value pill follows. A visually hidden table carries every value.
 */
export function ColumnChart({
  data,
  title,
  variant = "pill",
  height = 180,
  max,
  defaultActive,
  formatValue = (v) => formatNumber(v),
  yTicks,
  formatTick = (v) => String(v),
  valueLabels,
  badge,
  activeStyle = "pill",
  tone = valueLadder,
  reference,
  radius,
  maxBarSize = 48,
  onSelect,
  className,
}: ColumnChartProps) {
  const id = useId();
  const hatchId = `${id}-hatch`;
  const reduce = useReducedMotion();

  const values = data.map((d) => d.value ?? 0);
  const domainMax = max ?? Math.max(1, ...values);
  const fallbackActive = defaultActive ?? values.indexOf(Math.max(...values));
  const [hovered, setHovered] = useState<number | null>(null);
  // Bars grow in once; later data updates (live refreshes) redraw in place so
  // value labels and badges never disappear while an animation replays.
  const [grown, setGrown] = useState(false);
  const active = hovered ?? fallbackActive;

  const rows = data.map((d) => ({ ...d, plot: d.value ?? domainMax * EMPTY_HEIGHT_RATIO }));
  const axisHeight = data.some((d) => d.label.includes(" ")) ? TWO_LINE_AXIS_HEIGHT : X_AXIS_HEIGHT;
  const showPill = !valueLabels;
  const labelHeadroom = valueLabels || badge ? TOOLTIP_PILL_HEADROOM : 0;

  const onKeyDown = (e: KeyboardEvent) => {
    if (onSelect && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      onSelect(active);
      return;
    }
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const step = e.key === "ArrowRight" ? 1 : -1;
    setHovered((data.length + active + step) % data.length);
  };

  const columnFill = (d: ColumnDatum, i: number) =>
    d.value === null || d.hatched ? undefined : (d.fillClassName ?? (i === active ? FILL.dark : FILL[tone(d, i, domainMax)]));

  // Render functions (not nested components) so hover updates reconcile instead of remounting.
  const pillShape = ({ x = 0, y = 0, width = 0, height: h = 0, index = 0 }: ShapeProps) => {
    const d = data[index];
    const r = Math.min(radius ?? width / 2, width / 2, h / 2);
    const hatched = d.value === null || d.hatched;
    const isActive = index === active && !hatched;
    if (d.stack?.length && !hatched && h > 0) {
      const total = d.stack.reduce((n, seg) => n + seg.value, 0) || 1;
      const clip = `${id}-stack-${index}`;
      let bottom = y + h;
      return (
        <g>
          <defs>
            <clipPath id={clip}>
              <rect x={x} y={y} width={width} height={h} rx={r} />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clip})`} className={cn("transition-opacity duration-fast", !isActive && hovered !== null && "opacity-70")}>
            {d.stack.map((seg) => {
              const sh = (seg.value / total) * h;
              bottom -= sh;
              return <rect key={seg.key} x={x} y={bottom} width={width} height={Math.max(0, sh - 2)} className={seg.fillClassName} />;
            })}
          </g>
        </g>
      );
    }
    return (
      <g>
        <rect
          x={x}
          y={y}
          width={width}
          height={Math.max(h, 0)}
          rx={r}
          fill={hatched ? hatchFill(hatchId) : undefined}
          className={cn(columnFill(d, index), "transition-[fill] duration-fast ease-out")}
        />
        {isActive && showPill && <circle cx={x + width / 2} cy={y + 6} r={4} className="fill-surface stroke-primary-dark" strokeWidth={2} />}
      </g>
    );
  };

  const lollipopShape = ({ x = 0, y = 0, width = 0, height: h = 0, index = 0 }: ShapeProps) => {
    const cx = x + width / 2;
    if (index === active && activeStyle === "dot") {
      return (
        <g>
          <line x1={cx} x2={cx} y1={y} y2={y + h} strokeWidth={LOLLIPOP.stem} className="stroke-primary" />
          <circle cx={cx} cy={y} r={LOLLIPOP.dot} className="fill-primary stroke-surface" strokeWidth={2} />
        </g>
      );
    }
    if (index === active) {
      const w = Math.min(width, LOLLIPOP.activeWidth);
      return (
        <g>
          <rect x={cx - w / 2} y={y} width={w} height={Math.max(h, w)} rx={w / 2} className="fill-primary-dark" />
          <circle cx={cx} cy={y + w / 2} r={w / 2 - 4} className="fill-primary-mid" />
        </g>
      );
    }
    return (
      <g className="transition-opacity duration-fast">
        <line x1={cx} x2={cx} y1={y} y2={y + h} strokeWidth={LOLLIPOP.stem} className="stroke-border" />
        <circle cx={cx} cy={y} r={LOLLIPOP.dot} className={cn(activeStyle === "dot" ? "fill-fg-muted/50" : "fill-primary-mid", "stroke-surface")} strokeWidth={2} />
      </g>
    );
  };

  const topLayer = ({ x = 0, y = 0, width = 0, index = 0 }: ShapeProps) => {
    const d = data[index];
    const cx = Number(x) + Number(width) / 2;
    if (badge?.index === index) return <ChartTooltipPill cx={cx} top={Number(y)} text={badge.label} tone="brand" />;
    if (valueLabels && d.value !== null) {
      return (
        <text x={cx} y={Number(y) - 10} textAnchor="middle" className="fill-fg text-body font-medium">
          {formatValue(d.value)}
        </text>
      );
    }
    if (showPill && index === active && d.value !== null) {
      return <ChartTooltipPill cx={cx} top={Number(y) + (variant === "pill" ? 6 : 0)} text={formatValue(d.value)} />;
    }
    return null;
  };

  if (!data.length) return <ChartEmpty title={title} />;
  return (
    <div
      role="group"
      tabIndex={0}
      aria-label={`${title}. Use left and right arrow keys to read values.`}
      onKeyDown={onKeyDown}
      onBlur={() => setHovered(null)}
      className={cn("rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60", onSelect && "cursor-pointer", className)}
    >
      <div style={{ height: height + axisHeight + (showPill ? TOOLTIP_PILL_HEADROOM : labelHeadroom) }} aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            margin={{ top: showPill ? TOOLTIP_PILL_HEADROOM : labelHeadroom, right: reference ? REFERENCE_LABEL_WIDTH : 4, bottom: 0, left: 0 }}
            barCategoryGap={variant === "pill" ? "26%" : "20%"}
            onMouseMove={(s) => {
              if (typeof s?.activeTooltipIndex === "number") setHovered(s.activeTooltipIndex);
            }}
            onMouseLeave={() => setHovered(null)}
            onClick={(s) => {
              if (onSelect && typeof s?.activeTooltipIndex === "number") onSelect(s.activeTooltipIndex);
            }}
          >
            <defs>
              <HatchPattern id={hatchId} />
            </defs>
            <Tooltip content={() => null} cursor={false} isAnimationActive={false} />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              height={axisHeight}
              interval={0}
              tick={(p: { x: number; y: number; payload: { value: string } }) => axisTick(p)}
              tickMargin={6}
            />
            <YAxis
              hide={!yTicks}
              domain={[0, domainMax]}
              ticks={yTicks}
              tickFormatter={formatTick}
              axisLine={false}
              tickLine={false}
              width={yTicks ? 48 : 0}
              tick={{ className: "fill-fg-muted text-body" }}
            />
            {variant === "lollipop" && <ReferenceLine y={0} className="stroke-border" strokeWidth={1} ifOverflow="extendDomain" />}
            <Bar
              dataKey="plot"
              shape={(p: unknown) => (variant === "pill" ? pillShape(p as ShapeProps) : lollipopShape(p as ShapeProps))}
              maxBarSize={variant === "pill" ? maxBarSize : 40}
              isAnimationActive={!reduce && !grown}
              onAnimationEnd={() => setGrown(true)}
              animationDuration={ANIMATION_MS}
              animationEasing="ease-out"
            >
              <LabelList dataKey="plot" content={(p) => topLayer(p as ShapeProps)} />
            </Bar>
            {reference && (
              <ReferenceLine y={reference.value} className="[&_line]:stroke-primary-mid" strokeDasharray="5 4" ifOverflow="extendDomain" label={{ value: reference.label, position: "right", className: "fill-fg text-xs font-semibold" }} />
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Wrapped: a table ignores the 1px box of sr-only and would stretch the page. */}
      <div className="sr-only">
        <table>
          <caption>{title}</caption>
          <tbody>
            {reference && (
              <tr>
                <th scope="row">{reference.label}</th>
                <td>{formatValue(reference.value)}</td>
              </tr>
            )}
            {data.map((d, i) => (
              <tr key={`${i}-${d.label}`}>
                <th scope="row">{d.fullLabel ?? d.label}</th>
                <td>
                  {d.value === null ? "No data" : formatValue(d.value)}
                  {d.stack?.length ? ` (${d.stack.map((seg) => `${seg.label} ${formatValue(seg.value)}`).join(", ")})` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Rounded pill bars (attendance, class performance). */
export function PillBarChart(props: Omit<ColumnChartProps, "variant">) {
  return <ColumnChart {...props} variant="pill" />;
}

/** Stems with dots; the active column is a wide pill with its value above (fee income). */
export function LollipopChart(props: Omit<ColumnChartProps, "variant">) {
  return <ColumnChart {...props} variant="lollipop" />;
}
