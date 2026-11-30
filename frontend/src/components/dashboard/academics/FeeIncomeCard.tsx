import { ChevronDown, Wallet } from "lucide-react";

import { LollipopChart } from "@/components/charts/ColumnChart";
import { RANGE_OPTIONS } from "@/components/dashboard/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dropdown } from "@/components/ui/Dropdown";
import { ChartSkeleton, Skeleton } from "@/components/ui/skeleton";
import { useFeeIncome } from "@/hooks/dashboard/useDashboard";
import { formatMoney } from "@/lib/format";
import type { TimeRange } from "@/types/dashboard";

const PERIOD: Record<TimeRange, string> = { week: "week", month: "month", year: "year" };

/** Fee income per day / week / month, with the change vs the previous period. */
export function FeeIncomeCard({ range, onRangeChange }: { range: TimeRange; onRangeChange: (r: TimeRange) => void }) {
  const query = useFeeIncome(range);
  const label = RANGE_OPTIONS.find((o) => o.value === range)?.label;
  return (
    <Card
      title="Fee Income Tracker"
      icon={Wallet}
      iconStyle="tile"
      className="h-full"
      actions={
        <Dropdown
          value={range}
          items={RANGE_OPTIONS.map(({ value, label }) => ({ value, label }))}
          onSelect={onRangeChange}
          trigger={
            <Button variant="outline" size="sm" shape="pill" aria-label={`Range: ${label}`}>
              {label}
              <ChevronDown aria-hidden />
            </Button>
          }
        />
      }
    >
      <AsyncContent
        query={query}
        compact
        skeleton={
          <div className="flex items-end gap-6">
            <div className="w-40 space-y-3">
              <Skeleton className="h-12 w-32" />
              <Skeleton className="h-3 w-40 rounded-pill" />
            </div>
            <div className="flex-1">
              <ChartSkeleton height="h-56" />
            </div>
          </div>
        }
        empty={{ title: "No fee income recorded", icon: Wallet }}
      >
        {(income) => (
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center">
            <div className="shrink-0 lg:w-44">
              {income.changePct !== null && (
                <p className="text-display font-semibold text-fg">
                  {income.changePct >= 0 ? "+" : "−"}
                  {Math.abs(income.changePct)}%
                </p>
              )}
              <p className="mt-2 max-w-[12rem] text-body text-fg-muted">
                Collection this {PERIOD[range]} is {income.changePct !== null && income.changePct < 0 ? "lower" : "higher"} than last {PERIOD[range]}
              </p>
            </div>
            <LollipopChart
              className="min-w-0 flex-1"
              title={`Fee income per ${range === "week" ? "day" : range === "month" ? "week" : "month"}`}
              data={income.points.map((p) => ({ label: p.label, fullLabel: p.fullLabel, value: p.amount }))}
              formatValue={(v) => formatMoney(v, { compact: true })}
              height={170}
            />
          </div>
        )}
      </AsyncContent>
    </Card>
  );
}
