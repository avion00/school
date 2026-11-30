import { CreditCard, Filter, FileSpreadsheet, TrendingUp, Upload, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";

import {
  AdmissionsOverviewCard,
  ClassStrengthCard,
  HubActivityCard,
  HubFeeCard,
  HubKpis,
  StudentPortalCard,
} from "@/components/students/hub/HubWidgets";
import { PageHeader } from "@/components/layout/PageHeader";
import { PlanLimitWarning } from "@/components/tenancy/TenantNotices";
import { Button } from "@/components/ui/button";
import { Dropdown } from "@/components/ui/Dropdown";
import { ModuleActionCard } from "@/components/ui/ModuleActionCard";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { useStudentAcademics, useStudentOverview } from "@/hooks/students/useStudents";
import { useUrlState } from "@/hooks/useUrlState";
import { studentService } from "@/services/student";
import type { OverviewScope } from "@/types/student";

const SCOPES = [
  { value: "all" as const, label: "All" },
  { value: "active" as const, label: "Active" },
  { value: "inactive" as const, label: "Inactive" },
];

const QUICK_LINKS = [
  { to: "/students/list", icon: Users, title: "All Students", description: "Search, filter and manage" },
  { to: "/students/new", icon: UserPlus, title: "Add Student", description: "New admission form" },
  { to: "/students/import", icon: FileSpreadsheet, title: "Bulk Import", description: "From Excel or CSV" },
  { to: "/students/promotion", icon: TrendingUp, title: "Promotion", description: "Move to the next class" },
  { to: "/students/id-cards", icon: CreditCard, title: "ID Cards", description: "Design and print" },
];

const DEFAULTS = { scope: "active", class: "" };

/** Students › Student Management hub (design image 1). */
export function StudentsHubPage() {
  const [state, update] = useUrlState(DEFAULTS);
  const scope = (SCOPES.some((s) => s.value === state.scope) ? state.scope : "active") as OverviewScope;
  const classId = state.class || undefined;
  const overview = useStudentOverview(scope, classId);
  const academics = useStudentAcademics();
  const classes = academics.data?.classes ?? [];

  const exportCsv = async () => {
    await studentService.exportStudents({ page: 1, pageSize: 1, classId, tab: scope === "all" ? "all" : scope });
    toast.success("Student list exported.");
  };

  return (
    <div className="space-y-6">
      <PlanLimitWarning kind="students" />
      <PageHeader
        size="display"
        title="Student Management"
        description="Manage student records, admissions and academic progress."
        actions={
          <>
            <SegmentedControl options={SCOPES} value={scope} onChange={(v) => update({ scope: v })} size="md" variant="surface" ariaLabel="Students to include" />
            <span aria-hidden className="hidden h-8 w-px bg-border sm:block" />
            <Dropdown
              label="Class"
              value={state.class || "all"}
              items={[{ value: "all", label: "All classes" }, ...classes.map((c) => ({ value: c.id, label: c.name }))]}
              onSelect={(v) => update({ class: v === "all" ? "" : v })}
              trigger={
                <Button variant={classId ? "soft" : "outline"} size="lg" shape="pill">
                  <Filter aria-hidden />
                  {classId ? classes.find((c) => c.id === classId)?.name ?? "Filter" : "Filter"}
                </Button>
              }
            />
            <Button permission="students.export" variant="outline" size="lg" shape="pill" onClick={() => void exportCsv()}>
              <Upload aria-hidden />
              Export
            </Button>
          </>
        }
      />

      <Stagger className="space-y-grid">
        <nav aria-label="Student tools" className="grid gap-grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          {QUICK_LINKS.map((q) => (
            <StaggerItem key={q.to}>
              <ModuleActionCard {...q} />
            </StaggerItem>
          ))}
        </nav>

        <HubKpis query={overview} />

        <div className="grid gap-grid xl:grid-cols-dash-3-2">
          <StaggerItem>
            <ClassStrengthCard query={overview} />
          </StaggerItem>
          <StaggerItem>
            <HubActivityCard query={overview} />
          </StaggerItem>
        </div>

        <div className="grid gap-grid md:grid-cols-2 2xl:grid-cols-dash-4-3-3">
          <StaggerItem className="md:col-span-2 2xl:col-span-1">
            <AdmissionsOverviewCard query={overview} />
          </StaggerItem>
          <StaggerItem>
            <HubFeeCard query={overview} />
          </StaggerItem>
          <StaggerItem>
            <StudentPortalCard />
          </StaggerItem>
        </div>
      </Stagger>
    </div>
  );
}
