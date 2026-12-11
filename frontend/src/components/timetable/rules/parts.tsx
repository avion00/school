import type { ReactNode } from "react";
import { Check } from "lucide-react";

import { NumberStepper } from "@/components/ui/NumberStepper";
import { cn } from "@/lib/utils";
import { subjectSurface } from "@/lib/timetable/subjectColors";
import type { SubjectInfo } from "@/types/timetable";

/** A rule with a number: title, plain explanation and a − n + stepper. */
export function NumberRule({ title, description, value, onChange, min, max, suffix }: { title: string; description: ReactNode; value: number; onChange: (v: number) => void; min: number; max: number; suffix?: string }) {
  return (
    <div className="flex flex-col gap-3 border-b border-border py-4 last:border-b-0 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-fg">{title}</p>
        <p className="text-xs text-fg-muted">{description}</p>
      </div>
      <NumberStepper label={title} value={value} onChange={onChange} min={min} max={max} suffix={suffix} className="self-start sm:self-auto" />
    </div>
  );
}

/** Pick subjects as chips (core subjects, lab subjects…). */
export function SubjectChips({ subjects, value, onChange, label }: { subjects: SubjectInfo[]; value: string[]; onChange: (ids: string[]) => void; label: string }) {
  const on = new Set(value);
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {subjects.map((s) => {
        const active = on.has(s.id);
        return (
          <button
            key={s.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(active ? value.filter((x) => x !== s.id) : [...value, s.id])}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-pill border pl-1.5 pr-3.5 text-sm transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
              active ? "border-primary/40 bg-primary-soft font-medium text-primary" : "border-border bg-surface text-fg hover:bg-surface-muted",
            )}
          >
            <span className={cn("grid h-6 w-6 place-items-center rounded-pill text-2xs font-semibold", active ? "bg-primary text-primary-foreground" : subjectSurface(s.colorIndex))}>
              {active ? <Check className="h-3.5 w-3.5" aria-hidden /> : s.short.slice(0, 2)}
            </span>
            {s.name}
          </button>
        );
      })}
    </div>
  );
}

/** A labelled block inside a card (title, hint, then the control). */
export function RuleBlock({ title, description, children, className }: { title: string; description?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("border-b border-border py-4 last:border-b-0", className)}>
      <p className="text-sm font-medium text-fg">{title}</p>
      {description && <p className="mb-3 text-xs text-fg-muted">{description}</p>}
      {children}
    </div>
  );
}
