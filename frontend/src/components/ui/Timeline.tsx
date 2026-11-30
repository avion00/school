import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { IconTile } from "@/components/ui/IconTile";
import { Skeleton } from "@/components/ui/skeleton";
import type { ChipTone } from "@/components/ui/StatusChip";
import { cn } from "@/lib/utils";

const DOT: Record<ChipTone, string> = {
  brand: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  info: "bg-info",
  neutral: "bg-fg-muted",
  violet: "bg-accent-violet",
  orange: "bg-accent-orange",
  ai: "bg-ai",
  present: "bg-attendance-present",
  late: "bg-attendance-late",
  absent: "bg-attendance-absent",
  excused: "bg-attendance-excused",
  holiday: "bg-attendance-holiday",
};

export interface TimelineItem {
  id: string;
  title: ReactNode;
  description?: ReactNode;
  /** Color of the dot on the line. */
  tone?: ChipTone;
  /** Content left of the line (e.g. a date tile). */
  aside?: ReactNode;
  /** Optional icon shown between the line and the text. */
  icon?: LucideIcon;
  /** Right-aligned detail (e.g. "Today, 9:02 AM"). */
  meta?: ReactNode;
}

/**
 * Vertical timeline: [aside] · dot on a connecting line · [icon] · text.
 * Used for upcoming events (date tiles in `aside`) and activity feeds.
 */
export function Timeline({ items, className }: { items: TimelineItem[]; className?: string }) {
  return (
    <ol className={cn("relative", className)}>
      {items.map((item, i) => {
        const tone = item.tone ?? "brand";
        const last = i === items.length - 1;
        return (
          <li key={item.id} className="relative flex gap-4">
            {item.aside && <div className="shrink-0 pb-3">{item.aside}</div>}
            <div className="relative flex w-3 shrink-0 justify-center">
              {!last && <span aria-hidden className="absolute bottom-0 top-3 w-px bg-border" />}
              {i > 0 && <span aria-hidden className="absolute top-0 h-3 w-px bg-border" />}
              <span aria-hidden className={cn("relative z-10 mt-1.5 h-2.5 w-2.5 rounded-pill ring-4 ring-surface", DOT[tone])} />
            </div>
            <div className={cn("flex min-w-0 flex-1 gap-3", last ? "pb-0" : "pb-5")}>
              {item.icon && <IconTile icon={item.icon} tone={tone} size="sm" round />}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-fg">{item.title}</p>
                {item.description && <p className="mt-0.5 text-xs text-fg-muted">{item.description}</p>}
              </div>
              {item.meta && <div className="shrink-0 text-right text-xs text-fg-muted tabular">{item.meta}</div>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Activity feed: icon + message + time, on a timeline. */
export function ActivityList({
  items,
  className,
}: {
  items: { id: string; message: ReactNode; time: ReactNode; icon: LucideIcon; tone?: ChipTone }[];
  className?: string;
}) {
  return (
    <Timeline
      className={className}
      items={items.map((a) => ({ id: a.id, title: a.message, description: a.time, icon: a.icon, tone: a.tone }))}
    />
  );
}

export function TimelineSkeleton({ rows = 3, aside }: { rows?: number; aside?: boolean }) {
  return (
    <div className="space-y-5" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4">
          {aside && <Skeleton className="h-14 w-12 rounded-tile" />}
          <Skeleton className="h-2.5 w-2.5 rounded-pill" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/3 rounded-pill" />
            <Skeleton className="h-3 w-1/2 rounded-pill" />
          </div>
        </div>
      ))}
    </div>
  );
}
