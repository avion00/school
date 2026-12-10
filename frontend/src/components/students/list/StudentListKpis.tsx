import { AsyncContent } from "@/components/ui/AsyncContent";
import { Card } from "@/components/ui/card";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { StaggerItem } from "@/components/ui/Stagger";
import { useStudentStats } from "@/hooks/students/useStudents";
import { formatCount, formatPercent } from "@/lib/format";

const GRID = "grid gap-grid sm:grid-cols-2 xl:grid-cols-4";

/** Total · Boys / Girls · New this month · Inactive / Left. */
export function StudentListKpis() {
  const query = useStudentStats();
  return (
    <AsyncContent
      query={query}
      skeleton={<div className={GRID}>{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>}
      frame={(n) => <Card className="p-card">{n}</Card>}
      empty={{ title: "No students yet" }}
    >
      {(s) => (
        <div className={GRID}>
          <StaggerItem>
            <KpiCard
              highlighted label="Total Students" value={s.total} format={formatCount}
              trend={s.totalChangePct === null ? undefined : { value: formatPercent(s.totalChangePct), direction: "up", suffix: "from last year" }}
              arrow={{ label: "Open the student overview", to: "/students" }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Boys / Girls"
              value={s.boys !== null && s.girls !== null ? `${formatCount(s.boys)} / ${formatCount(s.girls)}` : "—"}
              footer={s.boys !== null && s.girls !== null && s.boys + s.girls > 0 ? (
                <span className="text-body text-fg-muted">
                  {Math.round((s.boys / (s.boys + s.girls)) * 100)}% boys · {Math.round((s.girls / (s.boys + s.girls)) * 100)}% girls
                </span>
              ) : undefined}
              arrow={{ label: "Show girls", to: "/students/list?gender=Female" }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="New This Month" value={s.newThisMonth ?? "—"} format={formatCount}
              trend={s.newChangePct === null ? undefined : { value: formatPercent(s.newChangePct), direction: "up" }}
              arrow={{ label: "Show new admissions", to: "/students/list?tab=new" }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Inactive / Left" value={s.inactive} format={formatCount}
              trend={s.inactiveChangePct === null ? undefined : { value: formatPercent(s.inactiveChangePct), direction: "up", positive: "down" }}
              arrow={{ label: "Show inactive students", to: "/students/list?tab=inactive" }}
            />
          </StaggerItem>
        </div>
      )}
    </AsyncContent>
  );
}
