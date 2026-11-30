import type { ReactNode } from "react";
import { ArrowDown, ArrowRight } from "lucide-react";

import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { cn } from "@/lib/utils";

export interface SelectorField {
  key: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  placeholder?: string;
}

function Group({ title, fields }: { title: string; fields: SelectorField[] }) {
  return (
    <fieldset className="min-w-0 flex-1">
      <legend className="mb-2 text-sm font-medium text-fg">{title}</legend>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {fields.map((f) => (
          <label key={f.key} className="block rounded-control border border-border bg-surface px-3.5 pb-1 pt-2 shadow-sm">
            <span className="block text-xs text-fg-muted">{f.label}</span>
            <PremiumSelect
              value={f.value}
              onChange={f.onChange}
              options={f.options}
              placeholder={f.placeholder ?? "Select"}
              aria-label={`${title} ${f.label}`}
              className="-mx-3.5 [&>button]:h-9 [&>button]:border-0 [&>button]:bg-transparent [&>button]:shadow-none [&>button]:text-base"
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * "From [year · class · section] → To [year · class · section]" with an
 * action on the right (e.g. Load Students). Stacks vertically on small screens.
 */
export function FromToSelector({
  from,
  to,
  action,
  className,
}: {
  from: SelectorField[];
  to: SelectorField[];
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-4 xl:flex-row xl:items-end", className)}>
      <Group title="From" fields={from} />
      <span className="flex h-14 w-14 shrink-0 items-center justify-center self-center rounded-pill bg-primary text-primary-foreground shadow-card xl:mb-1" aria-hidden>
        <ArrowRight className="hidden h-6 w-6 xl:block" />
        <ArrowDown className="h-6 w-6 xl:hidden" />
      </span>
      <Group title="To" fields={to} />
      {action && <div className="shrink-0 xl:mb-2">{action}</div>}
    </div>
  );
}
