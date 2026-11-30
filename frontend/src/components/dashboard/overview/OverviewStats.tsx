import { Users } from "lucide-react";

import { usePermissions } from "@/components/access/useAccess";
import { Card } from "@/components/ui/card";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { StaggerItem } from "@/components/ui/Stagger";
import { TrendChip } from "@/components/ui/StatusChip";
import { useDashboardStats } from "@/hooks/dashboard/useDashboard";
import { formatMoney, formatCount, formatPercent } from "@/lib/format";

const GRID = "grid gap-grid sm:grid-cols-2";
/** Columns for the number of cards this user gets. */
const WIDE: Record<number, string> = { 2: "xl:grid-cols-2", 3: "xl:grid-cols-3", 4: "xl:grid-cols-4" };

/** The four headline KPIs at the top of the overview. */
export function OverviewStats() {
  const query = useDashboardStats();
  const { meets, canOpen } = usePermissions();
  const teachers = meets({ permission: "teachers.view", level: "school" });
  const fees = meets({ permission: "fees.view", level: "school" });
  const grid = `${GRID} ${WIDE[2 + Number(teachers) + Number(fees)]}`;
  const open = (label: string, to: string) => (canOpen(to) ? { label, to } : undefined);
  return (
    <AsyncContent
      query={query}
      skeleton={
        <div className={grid}>
          {Array.from({ length: 2 + Number(teachers) + Number(fees) }, (_, i) => (
            <KpiCardSkeleton key={i} />
          ))}
        </div>
      }
      frame={(node) => <Card className="p-card">{node}</Card>}
      empty={{ title: "No school statistics yet", description: "Figures appear once students and staff are added." }}
    >
      {(s) => {
        const targetPct = s.feesCollectedThisMonth !== null && s.monthlyFeeTarget ? (s.feesCollectedThisMonth / s.monthlyFeeTarget) * 100 : null;
        return (
          <div className={grid}>
            <StaggerItem>
              <KpiCard
                highlighted
                label="Total Students"
                value={s.totalStudents}
                format={formatCount}
                arrow={open("Open students", "/students") ?? open("Open students", "/students/list")}
                trend={
                  s.studentsChangePct === null
                    ? undefined
                    : { value: `${Math.abs(s.studentsChangePct)}%`, direction: s.studentsChangePct >= 0 ? "up" : "down", suffix: "from last year" }
                }
              />
            </StaggerItem>
            {teachers && <StaggerItem>
              <KpiCard
                label="Total Teachers"
                value={s.totalTeachers}
                format={formatCount}
                arrow={{ label: "Open teachers", to: "/teachers" }}
                footer={
                  s.newTeachersThisTerm ? <TrendChip value={s.newTeachersThisTerm} direction="up" suffix="new this term" /> : undefined
                }
              />
            </StaggerItem>}
            <StaggerItem>
              <KpiCard
                label="Today's Attendance"
                value={s.attendanceTodayPct ?? "—"}
                format={(n) => formatPercent(n)}
                arrow={open("Open attendance", "/attendance")}
                footer={
                  <span className="inline-flex h-7 items-center gap-2 rounded-pill bg-surface-muted px-3 text-body text-fg">
                    <Users className="h-4 w-4 text-primary" aria-hidden />
                    {s.attendanceTodayPct === null
                      ? "No registers taken yet"
                      : `${formatCount(s.presentToday)} of ${formatCount(s.totalStudents)} present`}
                  </span>
                }
              />
            </StaggerItem>
            {fees && <StaggerItem>
              <KpiCard
                label="Fees Collected"
                value={s.feesCollectedThisMonth ?? "—"}
                format={(n) => formatMoney(n, { compact: true })}
                arrow={{ label: "Open fees", to: "/finance" }}
                footer={
                  targetPct === null ? undefined : (
                    <div className="space-y-2">
                      <ProgressBar value={targetPct} label={`${Math.round(targetPct)}% of monthly target`} />
                      <p className="text-xs font-medium text-primary">{Math.round(targetPct)}% of monthly target</p>
                    </div>
                  )
                }
              />
            </StaggerItem>}
          </div>
        );
      }}
    </AsyncContent>
  );
}
