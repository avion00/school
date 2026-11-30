import { Download, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { Can } from "@/components/access/Can";
import { PageHeader } from "@/components/layout/PageHeader";
import {
  DepartmentCard,
  HubInsightsCard,
  HubKpis,
  LiveStaffCard,
  PendingActionsCard,
  QuickActionsCard,
  WeekAttendanceCard,
} from "@/components/teachers/hub/HubWidgets";
import { Button } from "@/components/ui/button";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { useTeacherOverview } from "@/hooks/teachers/useTeachers";

/** Teachers › Overview hub (design image 1). */
export function TeachersHubPage() {
  const navigate = useNavigate();
  const overview = useTeacherOverview();

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Teachers", to: "/teachers" }, { label: "Overview" }]}
        title="Teachers"
        description="Your teaching staff at a glance — most of the work runs automatically."
        actions={
          <>
            <Can permission="teachers.create">
              <Button variant="outline-primary" size="lg" shape="pill" onClick={() => toast.info("Bulk teacher import is coming soon. Add teachers one by one or from a CV for now.")}>
                <Download aria-hidden />
                Import
              </Button>
            </Can>
            <Can permission="teachers.create">
              <Button size="lg" shape="pill" onClick={() => navigate("/teachers/new")}>
                <Plus aria-hidden />
                Add Teacher
              </Button>
            </Can>
          </>
        }
      />

      <Stagger className="space-y-grid">
        <HubKpis query={overview} />

        <div className="grid gap-grid xl:grid-cols-dash-9-7">
          <StaggerItem>
            <HubInsightsCard />
          </StaggerItem>
          <StaggerItem>
            <LiveStaffCard />
          </StaggerItem>
        </div>

        <div className="grid gap-grid md:grid-cols-2 2xl:grid-cols-dash-11-10-8">
          <StaggerItem>
            <WeekAttendanceCard query={overview} />
          </StaggerItem>
          <StaggerItem>
            <DepartmentCard query={overview} />
          </StaggerItem>
          <StaggerItem className="md:col-span-2 2xl:col-span-1">
            <PendingActionsCard query={overview} />
          </StaggerItem>
        </div>

        <StaggerItem>
          <QuickActionsCard />
        </StaggerItem>
      </Stagger>
    </div>
  );
}
