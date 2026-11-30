import { ArrowRight, CalendarCheck2, CalendarDays, Clock } from "lucide-react";
import { Link } from "react-router-dom";

import { AsyncContent } from "@/components/ui/AsyncContent";
import { illustrationFor } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { useTodayHighlight } from "@/hooks/dashboard/useDashboard";
import { formatTimeRange } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Today's main event with a call to action and an illustration. */
export function TodayHighlightCard() {
  const query = useTodayHighlight();
  return (
    <Card title="Today's Highlight" icon={CalendarDays} className="h-full overflow-hidden" bodyClassName="relative">
      <AsyncContent
        query={query}
        compact
        skeleton={
          <div className="space-y-4">
            <SkeletonText lines={2} className="w-3/4" />
            <Skeleton className="mt-10 h-11 w-36 rounded-pill" />
          </div>
        }
        empty={{ title: "Nothing scheduled today", icon: CalendarCheck2 }}
      >
        {(h) => (
          <div className="flex h-full min-h-[13rem] flex-col">
            <div className="relative z-10">
              <p className="text-lg font-semibold leading-snug tracking-tight text-fg">{h.title}</p>
              <p className="mt-2 flex items-center gap-2 text-body text-fg-muted">
                <Clock className="h-4 w-4 shrink-0" aria-hidden />
                <span>
                  Time: <span className="lowercase">{formatTimeRange(h.startsAt, h.endsAt)}</span>
                </span>
              </p>
            </div>
            <Link to="/notices" className={cn(buttonVariants({ shape: "pill", size: "lg" }), "relative z-10 mt-auto w-fit gap-2 px-5")}>
              View Details
              <ArrowRight aria-hidden />
            </Link>
            {/* Decorative illustration, bottom-right. */}
            <div aria-hidden className="pointer-events-none absolute -bottom-card -right-card h-44 w-44">
              <div className="absolute inset-4 rounded-pill bg-primary-soft" />
              <img src={h.illustrationUrl ?? illustrationFor("highlight-teacher")} alt="" className="relative h-full w-full object-contain" />
            </div>
          </div>
        )}
      </AsyncContent>
    </Card>
  );
}
