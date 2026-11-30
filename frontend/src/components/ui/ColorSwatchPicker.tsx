import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

export interface Swatch {
  id: string;
  label: string;
  hex: string;
}

/**
 * Round color swatches as a radio group, with an optional "Custom" color
 * input. Swatch backgrounds show the swatch's own color (data, not styling).
 */
export function ColorSwatchPicker({
  swatches,
  value,
  onChange,
  allowCustom,
  ariaLabel,
  size = "md",
  className,
}: {
  swatches: Swatch[];
  value: string;
  onChange: (hex: string) => void;
  allowCustom?: boolean;
  ariaLabel: string;
  size?: "md" | "lg";
  className?: string;
}) {
  const isPreset = swatches.some((s) => s.hex.toLowerCase() === value.toLowerCase());
  const dim = size === "lg" ? "h-10 w-10" : "h-9 w-9";
  return (
    <div role="radiogroup" aria-label={ariaLabel} className={cn("flex flex-wrap items-center gap-2.5", className)}>
      {swatches.map((s) => {
        const active = s.hex.toLowerCase() === value.toLowerCase();
        return (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={s.label}
            title={s.label}
            onClick={() => onChange(s.hex)}
            className={cn(
              "flex shrink-0 items-center justify-center rounded-pill ring-offset-2 ring-offset-surface transition-transform duration-fast ease-out hover:scale-110",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg",
              dim,
              active && "ring-2 ring-fg",
            )}
            style={{ background: s.hex }}
          >
            {active && <Check className="h-4 w-4 text-primary-foreground" aria-hidden />}
          </button>
        );
      })}
      {allowCustom && (
        <label
          className={cn(
            "relative flex h-9 cursor-pointer items-center gap-2 rounded-pill border border-border px-3 text-body text-fg hover:bg-surface-muted",
            !isPreset && "ring-2 ring-fg ring-offset-2 ring-offset-surface",
          )}
        >
          <span aria-hidden className="h-4 w-4 rounded-pill" style={{ background: value }} />
          Custom
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label={`${ariaLabel}: custom`} />
        </label>
      )}
    </div>
  );
}
