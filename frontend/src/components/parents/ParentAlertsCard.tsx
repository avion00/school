import { Link } from "react-router-dom";
import { Ban, UserX, UsersRound } from "lucide-react";

import { Reveal } from "@/components/motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ParentStats } from "@/api/types/parents";
import { cn } from "@/lib/utils";

export function ParentAlertsCard({ stats }: { stats: ParentStats }) {
  const { inactive = 0, blocked = 0 } = stats.by_status;
  const withMultiple = stats.with_multiple_children;

  const alerts = [
    {
      label: "Inactive Parents", count: inactive, sub: "Review contact details",
      icon: UserX, cls: "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
    },
    {
      label: "Blocked Parents", count: blocked, sub: "Pending account review",
      icon: Ban, cls: "bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300",
    },
    {
      label: "Multiple Children Linked", count: withMultiple, sub: "Verify sibling records",
      icon: UsersRound, cls: "bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
    },
  ];

  return (
    <Reveal className="h-full">
      <Card className="h-full rounded-2xl border-border/60 shadow-elevated">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="font-display text-[0.9375rem] font-semibold">Parent Alerts</CardTitle>
          <Link to="/parents" className="text-[0.78125rem] font-medium text-primary hover:underline">
            View All
          </Link>
        </CardHeader>
        <CardContent className="space-y-1">
          {alerts.map((a) => (
            <div key={a.label} className="flex items-center gap-3 rounded-xl px-1 py-2 transition-colors hover:bg-muted/40">
              <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", a.cls)}>
                <a.icon className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[0.8125rem] font-semibold text-foreground">
                  {a.label} <span className="tabular-nums">· {a.count}</span>
                </p>
                <p className="truncate text-[0.71875rem] text-muted-foreground">{a.sub}</p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </Reveal>
  );
}
