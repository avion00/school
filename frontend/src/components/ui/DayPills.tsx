import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

/** Toggle pills for days (working days): on = soft green with ✓, off = hatched. Each pill is a toggle button. */
export function DayPills<T extends string>({
  days,
  value,
  onChange,
  label,
  className,
}: {
  days: { value: T; label: string }[];
  value: T[];
  onChange: (value: T[]) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap gap-2", className)}>
      {days.map((d) => {
        const on = value.includes(d.value);
        return (
          <button
            key={d.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((v) => v !== d.value) : [...value, d.value])}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-pill px-3.5 text-sm font-medium transition-transform duration-fast active:scale-[0.97]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
              on ? "bg-attendance-present-soft text-attendance-present" : "bg-hatch bg-surface-muted text-fg-muted",
            )}
          >
            <Check className={cn("h-3.5 w-3.5", !on && "opacity-40")} aria-hidden />
            {d.label}
          </button>
        );
      })}
    </div>
  );
}
