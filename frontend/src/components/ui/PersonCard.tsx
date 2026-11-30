import type { ReactNode } from "react";

import { PersonAvatar } from "@/components/ui/avatar";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton, SkeletonCircle } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Person in grid view (students, teachers, parents): avatar, name, subtitle,
 * chips, small stats and actions. Clicking the card opens the person; the
 * checkbox (optional) selects it without navigating.
 */
export function PersonCard({
  name,
  subtitle,
  photoUrl,
  chips,
  stats,
  actions,
  selected,
  onSelectedChange,
  onOpen,
  className,
}: {
  name: string;
  subtitle?: ReactNode;
  photoUrl?: string | null;
  chips?: ReactNode;
  /** Label/value pairs under the chips. */
  stats?: { label: string; value: ReactNode }[];
  actions?: ReactNode;
  selected?: boolean;
  onSelectedChange?: (selected: boolean) => void;
  onOpen?: () => void;
  className?: string;
}) {
  return (
    <article
      className={cn(
        "group relative flex flex-col items-center rounded-card border bg-surface p-5 text-center shadow-card",
        "transition-[transform,border-color] duration-normal ease-out hover:-translate-y-0.5",
        selected ? "border-primary/60 ring-2 ring-primary/20" : "border-border/60",
        className,
      )}
    >
      {onSelectedChange && (
        <Checkbox
          checked={!!selected}
          onCheckedChange={(v) => onSelectedChange(v === true)}
          aria-label={`Select ${name}`}
          className="absolute left-4 top-4 z-10"
        />
      )}
      <button
        type="button"
        onClick={onOpen}
        className="flex flex-col items-center rounded-tile focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
      >
        <PersonAvatar name={name} src={photoUrl} size="xl" />
        <span className="mt-3 block max-w-full truncate text-sm font-semibold text-fg">{name}</span>
        {subtitle && <span className="block max-w-full truncate text-xs text-fg-muted">{subtitle}</span>}
      </button>
      {chips && <div className="mt-3 flex flex-wrap justify-center gap-1.5">{chips}</div>}
      {stats && stats.length > 0 && (
        <dl className="mt-4 grid w-full grid-cols-2 gap-2 border-t border-border pt-3">
          {stats.map((s) => (
            <div key={s.label}>
              <dt className="text-2xs text-fg-muted">{s.label}</dt>
              <dd className="text-body font-medium text-fg">{s.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {actions && <div className="mt-3 flex justify-center gap-1">{actions}</div>}
    </article>
  );
}

export function PersonCardSkeleton() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-border/60 bg-surface p-5 shadow-card" aria-hidden>
      <SkeletonCircle className="h-14 w-14" />
      <Skeleton className="h-4 w-28 rounded-pill" />
      <Skeleton className="h-3 w-20 rounded-pill" />
      <Skeleton className="mt-2 h-6 w-32 rounded-pill" />
    </div>
  );
}
