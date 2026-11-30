import { useMemo } from "react";
import {
  AlertTriangle, CheckCircle2, Clock, Hourglass, Inbox, Loader, Timer, TrendingUp,
} from "lucide-react";

import { Reveal } from "@/components/motion";
import { MetricCard } from "@/components/ui/MetricCard";
import type { TicketStats } from "@/api/helpdesk";

function formatDuration(ms: number): string {
  const totalMinutes = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

const TONE_STYLES = {
  neutral: "bg-muted text-foreground",
  blue:    "bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300",
  amber:   "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
  purple:  "bg-purple-100 text-purple-600 dark:bg-purple-500/15 dark:text-purple-300",
  red:     "bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300",
  green:   "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
} as const;

interface StatDef {
  label: string;
  value: string;
  icon: typeof Inbox;
  tone: keyof typeof TONE_STYLES;
}

export function HelpDeskSummaryCards({ stats: summary }: { stats: TicketStats }) {
  const stats = useMemo<StatDef[]>(() => {
    const n = (s: keyof TicketStats["byStatus"]) => summary.byStatus[s] ?? 0;
    const total = summary.total;
    const open = n("Open");
    const pendingResponse = n("New") + n("Waiting for Department");
    const inProgress = n("In Progress");
    const escalated = n("Escalated");
    const resolvedToday = summary.resolvedToday;
    const overdueSla = summary.overdue;
    const avgResponseMs = (summary.avgFirstResponseHours ?? 0) * 3600_000;

    return [
      { label: "Total Tickets",        value: String(total),           icon: Inbox,          tone: "neutral" },
      { label: "Open Tickets",         value: String(open),            icon: Loader,         tone: "blue" },
      { label: "Pending Response",     value: String(pendingResponse), icon: Hourglass,      tone: "amber" },
      { label: "In Progress",          value: String(inProgress),      icon: TrendingUp,     tone: "purple" },
      { label: "Escalated",            value: String(escalated),       icon: AlertTriangle,  tone: "red" },
      { label: "Resolved Today",       value: String(resolvedToday),   icon: CheckCircle2,   tone: "green" },
      { label: "Overdue SLA",          value: String(overdueSla),      icon: Clock,          tone: "red" },
      { label: "Avg. Response Time",   value: formatDuration(avgResponseMs), icon: Timer,     tone: "neutral" },
    ];
  }, [summary]);

  return (
    <Reveal className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {stats.map((stat) => (
        <MetricCard
          key={stat.label}
          label={stat.label}
          value={stat.value}
          icon={stat.icon}
          iconCls={TONE_STYLES[stat.tone]}
        />
      ))}
    </Reveal>
  );
}
