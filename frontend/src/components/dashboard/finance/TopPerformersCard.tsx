import { Medal, Trophy } from "lucide-react";

import { AsyncContent } from "@/components/ui/AsyncContent";
import { PersonAvatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Skeleton, SkeletonCircle } from "@/components/ui/skeleton";
import { useTopPerformers } from "@/hooks/dashboard/useDashboard";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TopPerformer } from "@/types/dashboard";

const RANK_BADGE: Record<TopPerformer["rank"], string> = {
  1: "bg-accent-gold text-fg",
  2: "bg-fg-muted text-surface",
  3: "bg-accent-orange text-primary-foreground",
};

/** The three best students this term, podium style. */
export function TopPerformersCard() {
  const query = useTopPerformers();
  return (
    <Card title="Top Performers" icon={Trophy} className="h-full">
      <AsyncContent
        query={query}
        compact
        skeleton={
          <div className="grid grid-cols-3 gap-4">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="flex flex-col items-center gap-3">
                <SkeletonCircle className="h-16 w-16" />
                <Skeleton className="h-3.5 w-20 rounded-pill" />
                <Skeleton className="h-6 w-14" />
              </div>
            ))}
          </div>
        }
        empty={{ title: "Results not published yet", icon: Medal }}
      >
        {(rows) => (
          <ol className="grid grid-cols-3 divide-x divide-border">
            {rows.map((p) => (
              <li key={p.id} className="flex min-w-0 flex-col items-center px-2 text-center">
                <div className="relative">
                  <span
                    className={cn(
                      "absolute -left-1 -top-1 z-10 flex h-6 w-6 items-center justify-center rounded-pill text-xs font-semibold ring-2 ring-surface",
                      RANK_BADGE[p.rank],
                    )}
                    aria-label={`Rank ${p.rank}`}
                  >
                    {p.rank}
                  </span>
                  <PersonAvatar name={p.name} size="xl" />
                </div>
                <p className="mt-3 w-full truncate text-body font-medium text-fg">{p.name}</p>
                <p className="text-xs text-fg-muted">{p.className}</p>
                <p className="mt-3 text-xl font-semibold text-fg">{formatPercent(p.scorePct)}</p>
                <ProgressBar className="mt-2 max-w-[6.5rem]" value={p.scorePct} size="xs" label={`${p.name}: ${formatPercent(p.scorePct)}`} />
              </li>
            ))}
          </ol>
        )}
      </AsyncContent>
    </Card>
  );
}
