import { BarChart3 } from "lucide-react";

import { EmptyState } from "@/components/ui/EmptyState";

/** What every chart shows when there is nothing to plot. */
export function ChartEmpty({ title }: { title: string }) {
  return <EmptyState compact icon={BarChart3} title="No data to show" description={`${title}: figures appear here once there are records for this period.`} />;
}
