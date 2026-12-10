import { WidgetGrid, type DashboardWidget } from "@/components/dashboard/WidgetGrid";
import { CollectionCard } from "@/components/dashboard/finance/CollectionCard";
import { FeeDefaultersCard } from "@/components/dashboard/finance/FeeDefaultersCard";
import { NoticeBoardCard } from "@/components/dashboard/finance/NoticeBoardCard";
import { PendingApprovalsCard } from "@/components/dashboard/finance/PendingApprovalsCard";
import { RecentActivityCard } from "@/components/dashboard/finance/RecentActivityCard";
import { RecentPaymentsCard } from "@/components/dashboard/finance/RecentPaymentsCard";
import { TopPerformersCard } from "@/components/dashboard/finance/TopPerformersCard";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import type { MethodFilter, TimeRange } from "@/types/dashboard";

/** Dashboard › Finance & Activity (design image 3). */
export function FinanceTab({ range, method }: { range: TimeRange; method: MethodFilter }) {
  const widgets: DashboardWidget[] = [
    { id: "collection", node: <CollectionCard range={range} /> },
    { id: "approvals", node: <PendingApprovalsCard /> },
    { id: "defaulters", node: <FeeDefaultersCard /> },
    { id: "payments", span: 2, node: <RecentPaymentsCard method={method} /> },
    { id: "activity", node: <RecentActivityCard /> },
    { id: "performers", node: <TopPerformersCard /> },
    { id: "notices", span: 2, node: <NoticeBoardCard /> },
  ];
  return (
    <WidgetGrid widgets={widgets}>
      {/* Two columns on laptops, three on wide screens; dense flow fills the gap beside the defaulters. */}
      <Stagger className="grid grid-flow-row-dense gap-grid lg:grid-cols-2 2xl:grid-cols-3">
        <StaggerItem>
          <CollectionCard range={range} />
        </StaggerItem>
        <StaggerItem>
          <PendingApprovalsCard />
        </StaggerItem>
        <StaggerItem>
          <FeeDefaultersCard />
        </StaggerItem>
        <StaggerItem className="lg:col-span-2">
          <RecentPaymentsCard method={method} />
        </StaggerItem>
        <StaggerItem>
          <RecentActivityCard />
        </StaggerItem>
        <StaggerItem>
          <TopPerformersCard />
        </StaggerItem>
        <StaggerItem className="2xl:col-span-2">
          <NoticeBoardCard />
        </StaggerItem>
      </Stagger>
    </WidgetGrid>
  );
}
