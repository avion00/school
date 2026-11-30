import { BarChart3 } from "lucide-react";

import { AsyncContent } from "@/components/ui/AsyncContent";
import { Card } from "@/components/ui/card";
import { StatGroup, StatGroupSkeleton } from "@/components/ui/StatGroup";
import { usePerformanceOverview } from "@/hooks/dashboard/useDashboard";
import { formatPercent } from "@/lib/format";
import type { TimeRange } from "@/types/dashboard";

const trend = (change: number) => ({ value: formatPercent(Math.abs(change)), direction: change >= 0 ? ("up" as const) : ("down" as const) });

/** Average score, pass rate, exams and results for the selected range. */
export function PerformanceOverviewCard({ range }: { range: TimeRange }) {
  const query = usePerformanceOverview(range);
  return (
    <Card title="Performance Overview" icon={BarChart3} iconStyle="tile" arrow={{ label: "Open exam results", to: "/exams/results" }}>
      <AsyncContent query={query} compact skeleton={<StatGroupSkeleton />} empty={{ title: "No exam results yet" }}>
        {(p) => (
          <StatGroup
            className="xl:pl-[calc(theme(spacing.10)+theme(spacing.3))]"
            items={[
              { label: "Average Score", value: p.averageScore, format: (n) => formatPercent(n), trend: trend(p.averageScoreChange) },
              { label: "Pass Rate", value: p.passRate, format: (n) => formatPercent(n, 0), trend: trend(p.passRateChange) },
              { label: "Exams Conducted", value: p.examsConducted },
              { label: "Results Published", value: p.resultsPublished, trend: trend(p.resultsPublishedChange) },
            ]}
          />
        )}
      </AsyncContent>
    </Card>
  );
}
