import { useId, type CSSProperties } from "react";

import { cn } from "@/lib/utils";

/**
 * Labelled slider for a threshold ("At-risk below 75%") with the value in a
 * chip at the end. A native range input: arrow keys, Page Up/Down, Home/End.
 */
export function ThresholdSlider({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  format = (v) => `${v}%`,
  className,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  format?: (value: number) => string;
  className?: string;
}) {
  const id = useId();
  const fill = ((value - min) / Math.max(1, max - min)) * 100;
  return (
    <div className={cn("flex items-center gap-4", className)}>
      <label htmlFor={id} className="shrink-0 text-sm font-medium text-fg">
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={format(value)}
        className="range-token min-w-0 flex-1"
        style={{ "--range-fill": `${fill}%` } as CSSProperties}
      />
      <output htmlFor={id} className="w-14 shrink-0 rounded-pill bg-surface-muted py-1 text-center text-sm font-semibold tabular text-fg">
        {format(value)}
      </output>
    </div>
  );
}
