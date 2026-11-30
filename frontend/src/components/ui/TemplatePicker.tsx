import type { ReactNode } from "react";
import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

export interface TemplateOption<T extends string> {
  id: T;
  label: string;
}

/**
 * Pick a template by its live thumbnail (radio group). Used by ID cards and
 * report cards; `renderThumb` draws each option's preview.
 */
export function TemplatePicker<T extends string>({
  options,
  value,
  onChange,
  renderThumb,
  label,
  showLabels = false,
  optionLabel = (name) => `${name} template`,
  className,
}: {
  options: TemplateOption<T>[];
  value: T;
  onChange: (id: T) => void;
  renderThumb: (id: T) => ReactNode;
  /** Accessible name of the group, e.g. "Card template". */
  label: string;
  /** Show the option name under each thumbnail. */
  showLabels?: boolean;
  /** Accessible name of an option ("Classic template" by default). */
  optionLabel?: (label: string) => string;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex flex-wrap gap-3", className)}>
      {options.map((t) => {
        const on = value === t.id;
        return (
          <div key={t.id} className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={optionLabel(t.label)}
              onClick={() => onChange(t.id)}
              className={cn(
                "relative overflow-hidden rounded-tile border-2 p-1 transition-[border-color,transform] duration-fast ease-out hover:-translate-y-0.5",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                on ? "border-primary" : "border-border",
              )}
            >
              <span className="pointer-events-none block">{renderThumb(t.id)}</span>
              {on && (
                <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-pill bg-primary text-primary-foreground">
                  <Check className="h-3.5 w-3.5" aria-hidden />
                </span>
              )}
            </button>
            {showLabels && <span className={cn("text-xs", on ? "font-semibold text-fg" : "text-fg-muted")}>{t.label}</span>}
          </div>
        );
      })}
    </div>
  );
}
