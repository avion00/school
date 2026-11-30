import { useState } from "react";
import { FileText, Inbox, Plus } from "lucide-react";

import {
  AddStudentLeaveDialog,
  AttachmentPreviewDialog,
  LeaveByTypeCard,
  LeaveCalendarCard,
  LeaveKpis,
  LeaveList,
  LeavePolicyDrawer,
  RejectStudentLeaveDialog,
} from "@/components/attendance/leave/LeaveWidgets";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { useLeaveStats, useStudentLeaves } from "@/hooks/attendance/useAttendance";
import { useUrlState } from "@/hooks/useUrlState";
import type { StudentLeaveRequest, StudentLeaveStatus } from "@/types/attendance";

type Tab = StudentLeaveStatus | "all";
const TABS: { value: Tab; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
];

/** Attendance › Leave Requests (design image 6): student leave from the parent app. */
export function StudentLeavePage() {
  const [state, update] = useUrlState({ status: "pending" });
  const tab = (TABS.some((t) => t.value === state.status) ? state.status : "pending") as Tab;
  // One list for every tab, so a decision animates the card out of "Pending" instead of reloading.
  const leaves = useStudentLeaves("all");
  const stats = useLeaveStats();
  const [rejecting, setRejecting] = useState<StudentLeaveRequest | null>(null);
  const [previewing, setPreviewing] = useState<StudentLeaveRequest | null>(null);
  const [adding, setAdding] = useState(false);
  const [policy, setPolicy] = useState(false);
  const rows = leaves.data ?? [];
  const shown = rows.filter((l) => tab === "all" || l.status === tab);

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Attendance", to: "/attendance" }, { label: "Leave Requests" }]}
        title="Leave Requests"
        description="Requests from the parent app — approved leave updates attendance automatically."
        actions={
          <>
            <Button variant="outline-primary" size="lg" shape="pill" onClick={() => setPolicy(true)}>
              <FileText aria-hidden />
              Leave Policy
            </Button>
            <Button permission="attendance.create" size="lg" shape="pill" onClick={() => setAdding(true)}>
              <Plus aria-hidden />
              Add Leave
            </Button>
          </>
        }
      />

      <Stagger className="space-y-grid">
        <LeaveKpis />
        <div className="grid items-start gap-grid xl:grid-cols-form-aside">
          <StaggerItem className="min-w-0 space-y-4">
            <SegmentedControl
              options={TABS.map((t) => ({ ...t, count: t.value === "pending" ? (stats.data?.counts.pending ?? null) : undefined }))}
              value={tab}
              onChange={(v) => update({ status: v })}
              size="md"
              ariaLabel="Request status"
              variant="surface"
            />
            {leaves.isError ? (
              <Card className="p-card">
                <ErrorState onRetry={() => void leaves.refetch()} />
              </Card>
            ) : !leaves.isPending && shown.length === 0 ? (
              <Card className="p-card">
                <EmptyState icon={Inbox} title={tab === "pending" ? "No requests waiting" : "No requests here"} description={tab === "pending" ? "New requests from the parent app appear here." : undefined} />
              </Card>
            ) : (
              <LeaveList status={tab} rows={rows} loading={leaves.isPending} onReject={setRejecting} onPreview={setPreviewing} />
            )}
          </StaggerItem>
          <StaggerItem className="space-y-grid">
            <LeaveCalendarCard onViewAll={() => update({ status: "all" })} />
            <LeaveByTypeCard />
          </StaggerItem>
        </div>
      </Stagger>

      <RejectStudentLeaveDialog leave={rejecting} onOpenChange={(o) => !o && setRejecting(null)} />
      <AttachmentPreviewDialog leave={previewing} onOpenChange={(o) => !o && setPreviewing(null)} />
      <AddStudentLeaveDialog open={adding} onOpenChange={setAdding} />
      <LeavePolicyDrawer open={policy} onOpenChange={setPolicy} />
    </div>
  );
}
