import { useMemo } from "react";
import {
  AlertOctagon, BookMarked, Bug, Building2, CalendarCheck, ClipboardList,
  GraduationCap, ScrollText, UserRound, Users, Wallet, type LucideIcon,
} from "lucide-react";

import { Reveal } from "@/components/motion";
import { PremiumCard } from "@/components/ui/PremiumCard";
import type { TicketStats } from "@/api/helpdesk";
import type { TicketCategory } from "@/api/types/helpdesk";

interface CategoryGroup {
  label: string;
  icon: LucideIcon;
  categories: TicketCategory[];
}

const GROUPS: CategoryGroup[] = [
  { label: "Students",   icon: GraduationCap, categories: ["Student Issue"] },
  { label: "Parents",    icon: UserRound,     categories: ["Parent Issue"] },
  { label: "Teachers",   icon: Users,         categories: ["Teacher Complaint"] },
  { label: "Attendance", icon: CalendarCheck, categories: ["Attendance Problem"] },
  { label: "Fees",       icon: Wallet,        categories: ["Fee / Payment Problem"] },
  { label: "Exams",      icon: ScrollText,    categories: ["Exam / Result Problem"] },
  { label: "Library",    icon: BookMarked,    categories: ["Library Issue"] },
  { label: "Transport",  icon: ClipboardList, categories: ["Transport Issue"] },
  { label: "Hostel",     icon: Building2,     categories: ["Hostel Issue"] },
  { label: "Technical",  icon: Bug,           categories: ["Technical Bug", "Account/Login Issue"] },
  { label: "Emergency",  icon: AlertOctagon,  categories: ["Emergency / Safety"] },
];

function formatDuration(ms: number): string {
  const totalMinutes = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function TicketCategoryCards({ stats }: { stats: TicketStats }) {
  const rows = useMemo(() => GROUPS.map((g) => {
    const parts = g.categories.map((c) => stats.byCategory[c]).filter((x): x is NonNullable<typeof x> => !!x);
    const total = parts.reduce((s, p) => s + p.total, 0);
    const timed = parts.filter((p) => p.avgHours !== null && p.total > 0);
    const weight = timed.reduce((s, p) => s + p.total, 0);
    const avgHours = weight ? timed.reduce((s, p) => s + (p.avgHours ?? 0) * p.total, 0) / weight : 0;
    return {
      ...g, total, open: parts.reduce((s, p) => s + p.open, 0), resolved: parts.reduce((s, p) => s + p.resolved, 0),
      avg: formatDuration(avgHours * 3600_000),
    };
  }), [stats]);

  return (
    <Reveal className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {rows.map((row) => {
        const Icon = row.icon;
        return (
          <PremiumCard key={row.label} hoverable className="p-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                <Icon className="h-4 w-4 text-primary" />
              </span>
              <p className="text-[0.8125rem] font-semibold text-foreground">{row.label}</p>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-1 text-center">
              <div>
                <p className="text-[0.9375rem] font-semibold tabular-nums text-foreground">{row.total}</p>
                <p className="text-[0.625rem] text-muted-foreground">Total</p>
              </div>
              <div>
                <p className="text-[0.9375rem] font-semibold tabular-nums text-blue-600 dark:text-blue-400">{row.open}</p>
                <p className="text-[0.625rem] text-muted-foreground">Open</p>
              </div>
              <div>
                <p className="text-[0.9375rem] font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">{row.resolved}</p>
                <p className="text-[0.625rem] text-muted-foreground">Resolved</p>
              </div>
            </div>
            <p className="mt-2.5 border-t border-border/50 pt-2 text-[0.6875rem] text-muted-foreground">
              Avg. response: <span className="font-medium text-foreground">{row.avg}</span>
            </p>
          </PremiumCard>
        );
      })}
    </Reveal>
  );
}
