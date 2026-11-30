import { BarChart3, CalendarCheck, CalendarPlus, IndianRupee, LayoutGrid, Megaphone, UserPlus, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";

import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

const ACTIONS: { label: string; icon: LucideIcon; to: string; perm: string }[] = [
  { label: "Add Student", icon: UserPlus, to: "/students/new", perm: "student.create" },
  { label: "Take Attendance", icon: CalendarCheck, to: "/attendance/daily", perm: "attendance.create" },
  { label: "Collect Fee", icon: IndianRupee, to: "/finance/collect", perm: "fee.collect" },
  { label: "Create Notice", icon: Megaphone, to: "/notices/new", perm: "notice.manage" },
  { label: "Schedule Exam", icon: CalendarPlus, to: "/exams/schedule/new", perm: "superuser" },
  { label: "Generate Report", icon: BarChart3, to: "/finance/reports", perm: "fee.view" },
];

/** Shortcuts to the most common tasks (only those the user may do). */
export function QuickActionsCard() {
  const { hasPermission } = useAuth();
  const actions = ACTIONS.filter((a) => hasPermission(a.perm));
  return (
    <Card title="Quick Actions" icon={LayoutGrid} className="h-full">
      {actions.length === 0 ? (
        <EmptyState compact title="No quick actions for your role" />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-6">
          {actions.map(({ label, icon: Icon, to }) => (
            <li key={to + label}>
              <Link
                to={to}
                className={cn(
                  "group flex h-full flex-col items-center justify-center gap-3 rounded-tile border border-border bg-surface px-2 py-5 text-center",
                  "transition-[transform,border-color,background-color] duration-normal ease-out hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary-soft/50 active:scale-[0.97]",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                )}
              >
                <Icon className="h-7 w-7 text-primary transition-transform duration-normal ease-out group-hover:scale-110" strokeWidth={1.75} aria-hidden />
                <span className="text-body font-medium text-fg">{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
