import { usePermissions } from "@/components/access/useAccess";
import { WidgetGrid, type DashboardWidget } from "@/components/dashboard/WidgetGrid";
import { AdmissionProgressCard } from "@/components/dashboard/academics/AdmissionProgressCard";
import { ClassPerformanceCard } from "@/components/dashboard/academics/ClassPerformanceCard";
import { ExamScheduleCard } from "@/components/dashboard/academics/ExamScheduleCard";
import { FeeIncomeCard } from "@/components/dashboard/academics/FeeIncomeCard";
import { PerformanceOverviewCard } from "@/components/dashboard/academics/PerformanceOverviewCard";
import { RecentAdmissionsCard } from "@/components/dashboard/academics/RecentAdmissionsCard";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import type { ClassLevel, TimeRange } from "@/types/dashboard";

/** Dashboard › Academics & Admissions (design image 2). */
export function AcademicsTab({
  range,
  onRangeChange,
  level,
}: {
  range: TimeRange;
  onRangeChange: (range: TimeRange) => void;
  level: ClassLevel;
}) {
  const { meets } = usePermissions();
  const fees = meets({ permission: "fees.view", level: "school" });
  const widgets: DashboardWidget[] = [
    { id: "performance", span: 3, node: <PerformanceOverviewCard range={range} /> },
    ...(fees ? [{ id: "fee-income", span: 2 as const, node: <FeeIncomeCard range={range} onRangeChange={onRangeChange} /> }] : []),
    { id: "recent-admissions", node: <RecentAdmissionsCard /> },
    { id: "class-performance", node: <ClassPerformanceCard level={level} /> },
    { id: "admission-progress", node: <AdmissionProgressCard /> },
    { id: "exam-schedule", node: <ExamScheduleCard /> },
  ];
  return (
    <WidgetGrid widgets={widgets}>
      <Stagger className="space-y-grid">
        <StaggerItem>
          <PerformanceOverviewCard range={range} />
        </StaggerItem>
        <div className={fees ? "grid gap-grid xl:grid-cols-dash-9-7" : "grid gap-grid"}>
          {fees && (
            <StaggerItem>
              <FeeIncomeCard range={range} onRangeChange={onRangeChange} />
            </StaggerItem>
          )}
          <StaggerItem>
            <RecentAdmissionsCard />
          </StaggerItem>
        </div>
        <div className="grid gap-grid md:grid-cols-2 2xl:grid-cols-dash-4-3-3">
          <StaggerItem className="md:col-span-2 2xl:col-span-1">
            <ClassPerformanceCard level={level} />
          </StaggerItem>
          <StaggerItem>
            <AdmissionProgressCard />
          </StaggerItem>
          <StaggerItem>
            <ExamScheduleCard />
          </StaggerItem>
        </div>
      </Stagger>
    </WidgetGrid>
  );
}
