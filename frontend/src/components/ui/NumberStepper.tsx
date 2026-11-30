import { Minus, Plus } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * − value + control for small whole numbers (days, marks, periods). Arrow
 * keys step, PageUp / PageDown step by 5, Home / End jump to min / max.
 */
export function NumberStepper({
  value,
  onChange,
  min = 0,
  max = 999,
  step = 1,
  suffix,
  label,
  disabled,
  className,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** "days", "%"… shown after the number. */
  suffix?: string;
  /** Accessible name. */
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v / step) * step)));
  const btn = "flex h-8 w-8 items-center justify-center rounded-pill text-fg-muted transition-colors duration-fast hover:bg-surface-muted hover:text-fg disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";
  return (
    <div className={cn("inline-flex items-center gap-1 rounded-pill border border-border bg-surface p-0.5", disabled && "opacity-60", className)}>
      <button type="button" className={btn} onClick={() => set(value - step)} disabled={disabled || value <= min} aria-label={`Decrease ${label}`}>
        <Minus className="h-3.5 w-3.5" aria-hidden />
      </button>
      <span
        role="spinbutton"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={suffix ? `${value} ${suffix}` : String(value)}
        onKeyDown={(e) => {
          const keys: Record<string, number> = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step, PageUp: step * 5, PageDown: -step * 5 };
          if (keys[e.key] !== undefined) set(value + keys[e.key]);
          else if (e.key === "Home") set(min);
          else if (e.key === "End") set(max);
          else return;
          e.preventDefault();
        }}
        className="min-w-[3.5rem] rounded-control px-1 text-center text-sm font-semibold tabular text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
      >
        {value}
        {suffix && <span className="ml-0.5 font-normal text-fg-muted">{suffix}</span>}
      </span>
      <button type="button" className={btn} onClick={() => set(value + step)} disabled={disabled || value >= max} aria-label={`Increase ${label}`}>
        <Plus className="h-3.5 w-3.5" aria-hidden />
      </button>
    </div>
  );
}
