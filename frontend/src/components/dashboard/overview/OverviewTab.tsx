import { usePermissions } from "@/components/access/useAccess";
import { WidgetGrid, type DashboardWidget } from "@/components/dashboard/WidgetGrid";
import { ExamCountdownCard } from "@/components/dashboard/overview/ExamCountdownCard";
import { FeeCollectionCard } from "@/components/dashboard/overview/FeeCollectionCard";
import { OverviewStats } from "@/components/dashboard/overview/OverviewStats";
import { TeachersTodayCard } from "@/components/dashboard/overview/TeachersTodayCard";
import { TodayHighlightCard } from "@/components/dashboard/overview/TodayHighlightCard";
import { UpcomingEventsCard } from "@/components/dashboard/overview/UpcomingEventsCard";
import { WeeklyAttendanceCard } from "@/components/dashboard/overview/WeeklyAttendanceCard";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";

/** Dashboard › Overview (design image 1). */
export function OverviewTab() {
  const { meets, check } = usePermissions();
  const teachers = meets({ permission: "teachers.view", level: "school" });
  const fees = meets({ permission: "fees.view", level: "school" });
  const exams = check("exams.view");
  const shown = [teachers, fees, exams].filter(Boolean).length;
  const widgets: DashboardWidget[] = [
    { id: "stats", span: 3, node: <OverviewStats /> },
    { id: "attendance", span: 2, node: <WeeklyAttendanceCard /> },
    { id: "today", node: <TodayHighlightCard /> },
    { id: "events", node: <UpcomingEventsCard /> },
    ...(teachers ? [{ id: "teachers", node: <TeachersTodayCard /> }] : []),
    ...(fees ? [{ id: "fees", node: <FeeCollectionCard /> }] : []),
    ...(exams ? [{ id: "exams", node: <ExamCountdownCard /> }] : []),
  ];
  return (
    <WidgetGrid widgets={widgets}>
      <Stagger className="space-y-grid">
        <OverviewStats />
        <div className="grid gap-grid md:grid-cols-2 2xl:grid-cols-dash-2-1-1">
          <StaggerItem className="md:col-span-2 2xl:col-span-1">
            <WeeklyAttendanceCard />
          </StaggerItem>
          <StaggerItem>
            <TodayHighlightCard />
          </StaggerItem>
          <StaggerItem>
            <UpcomingEventsCard />
          </StaggerItem>
        </div>
        <div className={shown === 3 ? "grid gap-grid md:grid-cols-2 2xl:grid-cols-dash-10-7-7" : shown === 2 ? "grid gap-grid md:grid-cols-2" : "grid gap-grid"}>
          {teachers && (
            <StaggerItem className={shown === 3 ? "md:col-span-2 2xl:col-span-1" : undefined}>
              <TeachersTodayCard />
            </StaggerItem>
          )}
          {fees && (
            <StaggerItem>
              <FeeCollectionCard />
            </StaggerItem>
          )}
          {exams && (
            <StaggerItem>
              <ExamCountdownCard />
            </StaggerItem>
          )}
        </div>
      </Stagger>
    </WidgetGrid>
  );
}
