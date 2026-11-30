import { WidgetGrid, type DashboardWidget } from "@/components/dashboard/WidgetGrid";
import { CollectionCard } from "@/components/dashboard/finance/CollectionCard";
import { FeeDefaultersCard } from "@/components/dashboard/finance/FeeDefaultersCard";
import { NoticeBoardCard } from "@/components/dashboard/finance/NoticeBoardCard";
import { PendingApprovalsCard } from "@/components/dashboard/finance/PendingApprovalsCard";
import { QuickActionsCard } from "@/components/dashboard/finance/QuickActionsCard";
import { RecentActivityCard } from "@/components/dashboard/finance/RecentActivityCard";
import { RecentPaymentsCard } from "@/components/dashboard/finance/RecentPaymentsCard";
import { TopPerformersCard } from "@/components/dashboard/finance/TopPerformersCard";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import type { MethodFilter, TimeRange } from "@/types/dashboard";

/** Dashboard › Finance & Activity (design image 3). */
export function FinanceTab({ range, method }: { range: TimeRange; method: MethodFilter }) {
  const widgets: DashboardWidget[] = [
    { id: "approvals", node: <PendingApprovalsCard /> },
    { id: "defaulters", node: <FeeDefaultersCard /> },
    { id: "collection", node: <CollectionCard range={range} /> },
    { id: "payments", span: 2, node: <RecentPaymentsCard method={method} /> },
    { id: "performers", node: <TopPerformersCard /> },
    { id: "activity", node: <RecentActivityCard /> },
    { id: "notices", node: <NoticeBoardCard /> },
    { id: "quick-actions", span: 2, node: <QuickActionsCard /> },
  ];
  return (
    <WidgetGrid widgets={widgets}>
      <Stagger className="space-y-grid">
        <div className="grid gap-grid md:grid-cols-2 xl:grid-cols-dash-11-10-8">
          <StaggerItem>
            <PendingApprovalsCard />
          </StaggerItem>
          <StaggerItem>
            <FeeDefaultersCard />
          </StaggerItem>
          <StaggerItem className="md:col-span-2 xl:col-span-1">
            <CollectionCard range={range} />
          </StaggerItem>
        </div>
        <div className="grid gap-grid md:grid-cols-2 2xl:grid-cols-dash-12-10-7">
          <StaggerItem className="md:col-span-2 2xl:col-span-1">
            <RecentPaymentsCard method={method} />
          </StaggerItem>
          <StaggerItem>
            <TopPerformersCard />
          </StaggerItem>
          <StaggerItem>
            <RecentActivityCard />
          </StaggerItem>
        </div>
        <div className="grid gap-grid xl:grid-cols-dash-12-17">
          <StaggerItem>
            <NoticeBoardCard />
          </StaggerItem>
          <StaggerItem>
            <QuickActionsCard />
          </StaggerItem>
        </div>
      </Stagger>
    </WidgetGrid>
  );
}
