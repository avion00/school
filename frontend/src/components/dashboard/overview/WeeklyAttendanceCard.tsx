import { useState } from "react";
import { BarChart3, CalendarX2 } from "lucide-react";

import { PillBarChart } from "@/components/charts/ColumnChart";
import { RangeTabs } from "@/components/dashboard/RangeTabs";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Card } from "@/components/ui/card";
import { ChartSkeleton } from "@/components/ui/skeleton";
import { useWeeklyAttendance } from "@/hooks/dashboard/useDashboard";
import type { TimeRange } from "@/types/dashboard";

const PERCENT_TICKS = [0, 25, 50, 75, 100];
const TITLE: Record<TimeRange, string> = { week: "Weekly Attendance", month: "Monthly Attendance", year: "Yearly Attendance" };

/** Attendance % per day / week / month as pill bars; no-school days are hatched. */
export function WeeklyAttendanceCard() {
  const [range, setRange] = useState<TimeRange>("week");
  const query = useWeeklyAttendance(range);
  return (
    <Card title={TITLE[range]} icon={BarChart3} className="h-full" actions={<RangeTabs value={range} onChange={setRange} label="Attendance range" />}>
      <AsyncContent
        query={query}
        skeleton={<ChartSkeleton height="h-60" />}
        empty={{ title: "No attendance recorded", description: "Registers taken in this period will show here.", icon: CalendarX2 }}
      >
        {(points) => (
          <PillBarChart
            title={`${TITLE[range]} (percent present)`}
            data={points.map((p) => ({ label: p.label, fullLabel: p.fullLabel, value: p.percent }))}
            max={100}
            yTicks={PERCENT_TICKS}
            formatTick={(v) => `${v}%`}
            formatValue={(v) => `${Math.round(v)}%`}
            height={170}
          />
        )}
      </AsyncContent>
    </Card>
  );
}
