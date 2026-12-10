import { useMemo } from "react";
import { AlertTriangle, Bell, ClipboardCheck, CreditCard, MailWarning, ServerCog } from "lucide-react";

import { PopNumber, Reveal } from "@/components/motion";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { NotificationCounts } from "@/api/notifications";

const TONE_STYLES = {
  neutral: "bg-muted text-foreground",
  blue:    "bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300",
  red:     "bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300",
  amber:   "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
  purple:  "bg-purple-100 text-purple-600 dark:bg-purple-500/15 dark:text-purple-300",
} as const;

export function NotificationSummaryCards({ counts }: { counts: NotificationCounts }) {
  const stats = useMemo(() => {
    return [
      { label: "Notifications",       value: String(counts.all), icon: Bell,           tone: "neutral" as const },
      { label: "Unread",               value: String(counts.unread), icon: MailWarning, tone: "blue" as const },
      { label: "Urgent",               value: String(counts.urgent), icon: AlertTriangle, tone: "red" as const },
      { label: "Approvals",            value: String(counts.approvals), icon: ClipboardCheck, tone: "amber" as const },
      { label: "Fee Alerts",           value: String(counts.fees), icon: CreditCard, tone: "purple" as const },
      { label: "System Alerts",        value: String(counts.system), icon: ServerCog, tone: "red" as const },
    ];
  }, [counts]);

  return (
    <Reveal className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {stats.map((stat) => {
        const Icon = stat.icon;
        return (
          <Card key={stat.label} className="rounded-2xl border-border/60 shadow-elevated">
            <CardContent className="flex items-start gap-3 p-4">
              <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", TONE_STYLES[stat.tone])}>
                <Icon className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="text-[0.6875rem] font-medium uppercase tracking-wide text-muted-foreground">{stat.label}</p>
                <p className="mt-0.5 font-display text-2xl font-bold tabular-nums tracking-tight text-foreground">
                  <PopNumber value={stat.value} />
                </p>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </Reveal>
  );
}
