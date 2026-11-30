import { Trophy } from "lucide-react";

import { PillBarChart } from "@/components/charts/ColumnChart";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Card } from "@/components/ui/card";
import { ChartSkeleton } from "@/components/ui/skeleton";
import { useClassPerformance } from "@/hooks/dashboard/useDashboard";
import type { ClassLevel, ClassPerformance } from "@/types/dashboard";

const PRIMARY_MAX = 5;

const classNumber = (c: ClassPerformance) => Number(c.className.replace(/\D/g, ""));

function byLevel(rows: ClassPerformance[], level: ClassLevel) {
  if (level === "all") return rows;
  return rows.filter((r) => (level === "primary" ? classNumber(r) <= PRIMARY_MAX : classNumber(r) > PRIMARY_MAX));
}

/** Average score per class; the best class is marked "Top", classes with pending results are hatched. */
export function ClassPerformanceCard({ level }: { level: ClassLevel }) {
  const query = useClassPerformance();
  return (
    <Card title="Class Performance" icon={Trophy} iconStyle="tile" className="h-full">
      <AsyncContent query={query} compact skeleton={<ChartSkeleton bars={10} height="h-56" />} empty={{ title: "No class results yet", icon: Trophy }}>
        {(all) => {
          const rows = byLevel(all, level);
          const top = rows.reduce((best, r, i) => (r.averagePct > rows[best].averagePct ? i : best), 0);
          return (
            <PillBarChart
              title="Average score by class (percent)"
              data={rows.map((r) => ({ label: r.className, value: r.averagePct, hatched: r.resultsPending }))}
              max={100}
              valueLabels
              badge={{ index: top, label: "Top" }}
              defaultActive={top}
              tone={() => "light"}
              formatValue={(v) => `${Math.round(v)}%`}
              height={130}
            />
          );
        }}
      </AsyncContent>
    </Card>
  );
}
