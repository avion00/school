import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/** Label over value with an optional icon ("Admission No. / A2025-1032"). */
export function InfoItem({
  icon: Icon,
  label,
  value,
  size = "md",
  className,
  wrap,
}: {
  icon?: LucideIcon;
  label: string;
  value: ReactNode;
  /** md: profile hero · lg: big summary values (Admission No.). */
  size?: "md" | "lg";
  className?: string;
  /** Let a long value take more lines instead of being cut off. */
  wrap?: boolean;
}) {
  return (
    <div className={cn("flex min-w-0 items-start gap-3", className)}>
      {Icon && size === "md" && <Icon className="mt-1.5 h-5 w-5 shrink-0 text-fg-muted" strokeWidth={1.75} aria-hidden />}
      <dl className="min-w-0">
        <dt className="truncate text-xs text-fg-muted">{label}</dt>
        <dd className={cn("mt-0.5 flex items-center gap-2 font-medium text-fg", size === "lg" ? "min-w-0 text-xl leading-tight 2xl:text-2xl" : cn(wrap ? "break-words" : "truncate", "text-body sm:text-sm"))}>
          {Icon && size === "lg" && <Icon className="h-5 w-5 shrink-0 text-fg-muted" strokeWidth={1.75} aria-hidden />}
          {value}
        </dd>
      </dl>
    </div>
  );
}

/**
 * Row (or grid) of InfoItems separated by hairlines. `columns` sets how many
 * per row on wide screens; it wraps on small ones.
 */
export function KeyValueGrid({ items, columns = 5, size = "md", className }: {
  items: { icon?: LucideIcon; label: string; value: ReactNode }[];
  columns?: 2 | 3 | 4 | 5;
  size?: "md" | "lg";
  className?: string;
}) {
  const cols = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-2 xl:grid-cols-4", 5: "sm:grid-cols-3 xl:grid-cols-5" }[columns];
  return (
    <div className={cn("grid grid-cols-2 gap-x-6 gap-y-4", cols, className)}>
      {items.map((item, i) => (
        <InfoItem
          key={item.label}
          {...item}
          size={size}
          // Hairlines only when every item sits on one row (xl); wrapped rows stay clean.
          className={cn(i > 0 && columns >= 4 && "xl:border-l xl:border-border xl:pl-6")}
        />
      ))}
    </div>
  );
}
