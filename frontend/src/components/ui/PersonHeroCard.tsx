import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { PersonAvatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { KeyValueGrid } from "@/components/ui/InfoItem";
import { PatternBackground } from "@/components/ui/PatternBackground";
import { Skeleton } from "@/components/ui/skeleton";
import type { ChipTone } from "@/components/ui/StatusChip";
import { cn } from "@/lib/utils";

const RING: Partial<Record<ChipTone, string>> = { success: "ring-success", warning: "ring-warning", danger: "ring-danger", info: "ring-info", neutral: "ring-border", brand: "ring-primary" };

export interface HeroStat {
  icon: LucideIcon;
  /** "4.7" */
  value: ReactNode;
  /** "rating" */
  label: string;
}

/**
 * Profile header for any person (students, teachers…): big avatar with a
 * status dot, optional live status above the name, chips (class, department,
 * role), a row of key facts, and optional floating "glass" stat chips
 * (rating, attendance, workload) over a faint wave pattern.
 */
export function PersonHeroCard({
  name,
  photoUrl,
  online,
  status,
  chips,
  facts,
  stats,
  className,
  layout = "row",
  ring,
  footer,
  media,
}: {
  /** Replaces the avatar (row layout), for records that aren't a person, such as a class. */
  media?: ReactNode;
  name: string;
  photoUrl?: string | null;
  /** Green dot on the avatar (e.g. active, present). */
  online?: boolean;
  /** Small element above the name (e.g. a live presence chip). */
  status?: ReactNode;
  chips?: ReactNode;
  facts: { icon?: LucideIcon; label: string; value: ReactNode }[];
  /** Glass chips in the top-right corner ("★ 4.7 rating"). */
  stats?: HeroStat[];
  className?: string;
  /** stacked: a narrow profile column (avatar on top, facts underneath). */
  layout?: "row" | "stacked";
  /** Stacked: a status ring around the avatar. */
  ring?: ChipTone;
  /** Stacked: lines and links under the facts. */
  footer?: ReactNode;
}) {
  if (layout === "stacked") {
    return (
      <Card className={cn("h-full overflow-hidden", className)}>
        <PatternBackground variant="waves" className="-z-10 text-primary-mid opacity-60" />
        <div className="flex flex-col items-center gap-4 p-card text-center">
          <span className={cn("rounded-pill p-1 ring-4", ring ? RING[ring] : "ring-transparent")}>
            <PersonAvatar name={name} src={photoUrl} size="2xl" className="h-24 w-24" />
          </span>
          <div className="min-w-0 space-y-2">
            {status && <div className="flex justify-center">{status}</div>}
            <h2 className="break-words text-2xl font-semibold tracking-tight text-fg">{name}</h2>
            {chips && <div className="flex flex-wrap justify-center gap-2">{chips}</div>}
          </div>
          <dl className="w-full space-y-3 border-t border-border/60 pt-4 text-left">
            {facts.map((f) => (
              <div key={f.label} className="flex items-start gap-3">
                {f.icon && <f.icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />}
                <div className="min-w-0">
                  <dt className="text-2xs text-fg-muted">{f.label}</dt>
                  <dd className="break-words text-sm font-medium text-fg">{f.value}</dd>
                </div>
              </div>
            ))}
          </dl>
          {footer && <div className="w-full space-y-2 border-t border-border/60 pt-4 text-left">{footer}</div>}
        </div>
      </Card>
    );
  }
  return (
    <Card className={cn("overflow-hidden", className)}>
      <PatternBackground variant="waves" className="-z-10 text-primary-mid opacity-60" />
      <div className="flex flex-col gap-5 p-card sm:flex-row sm:items-center sm:gap-8">
        <div className="relative mx-auto shrink-0 sm:mx-0">
          {media ?? <PersonAvatar name={name} src={photoUrl} size="2xl" className="h-28 w-28 sm:h-36 sm:w-36" />}
          {online && <span aria-hidden className="absolute bottom-2 right-2 h-5 w-5 rounded-pill bg-success ring-4 ring-surface" />}
        </div>
        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
            <div className="min-w-0">
              {status && <div className="mb-2 flex justify-center sm:justify-start">{status}</div>}
              <h2 className="text-center text-3xl font-semibold tracking-tight text-fg sm:text-left md:text-display">{name}</h2>
              {chips && <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">{chips}</div>}
            </div>
            {stats && stats.length > 0 && (
              <ul className="flex flex-wrap justify-center gap-2 sm:justify-start xl:justify-end" aria-label="Key figures">
                {stats.map((s) => (
                  <li
                    key={s.label}
                    className="inline-flex h-10 items-center gap-2 rounded-pill border border-border/60 bg-surface/70 px-4 text-sm shadow-card backdrop-blur"
                  >
                    <s.icon className="h-4 w-4 text-primary" aria-hidden />
                    <span className="font-semibold text-fg">{s.value}</span>
                    <span className="text-xs text-fg-muted">{s.label}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <KeyValueGrid items={facts} columns={5} className={facts.length > 3 ? undefined : "flex flex-wrap gap-x-10"} />
        </div>
      </div>
    </Card>
  );
}

export function PersonHeroSkeleton() {
  return (
    <Card>
      <div className="flex flex-col gap-6 p-card sm:flex-row sm:items-center">
        <Skeleton className="mx-auto h-28 w-28 shrink-0 rounded-pill sm:mx-0 sm:h-36 sm:w-36" />
        <div className="flex-1 space-y-4">
          <Skeleton className="h-10 w-64" />
          <div className="flex gap-2">
            <Skeleton className="h-9 w-40 rounded-pill" />
            <Skeleton className="h-9 w-20 rounded-pill" />
            <Skeleton className="h-9 w-24 rounded-pill" />
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}
