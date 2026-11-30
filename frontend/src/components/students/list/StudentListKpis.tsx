import { AlertCircle, CalendarDays, Smile, Users } from "lucide-react";

import { AsyncContent } from "@/components/ui/AsyncContent";
import { Card } from "@/components/ui/card";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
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
      skeleton={<div className={GRID}>{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} tile />)}</div>}
      frame={(n) => <Card className="p-card">{n}</Card>}
      empty={{ title: "No students yet" }}
    >
      {(s) => (
        <div className={GRID}>
          <StaggerItem>
            <KpiCard
              highlighted label="Total Students" icon={Users} iconStyle="tile" value={s.total} format={formatCount}
              trend={s.totalChangePct === null ? undefined : { value: formatPercent(s.totalChangePct), direction: "up", suffix: "from last year" }}
              arrow={{ label: "Open the student overview", to: "/students" }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Boys / Girls" icon={Smile} iconStyle="tile" iconTone="info"
              value={s.boys !== null && s.girls !== null ? `${formatCount(s.boys)} / ${formatCount(s.girls)}` : "—"}
              footer={s.boys !== null && s.girls !== null && s.boys + s.girls > 0 ? (
                <ProgressBar value={s.boys} max={s.boys + s.girls} track="default" label={`${s.boys} boys and ${s.girls} girls`} />
              ) : undefined}
              arrow={{ label: "Show girls", to: "/students/list?gender=Female" }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="New This Month" icon={CalendarDays} iconStyle="tile" value={s.newThisMonth ?? "—"} format={formatCount}
              trend={s.newChangePct === null ? undefined : { value: formatPercent(s.newChangePct), direction: "up" }}
              arrow={{ label: "Show new admissions", to: "/students/list?tab=new" }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Inactive / Left" icon={AlertCircle} iconStyle="tile" iconTone="danger" value={s.inactive} format={formatCount}
              trend={s.inactiveChangePct === null ? undefined : { value: formatPercent(s.inactiveChangePct), direction: "up", positive: "down" }}
              arrow={{ label: "Show inactive students", to: "/students/list?tab=inactive" }}
            />
          </StaggerItem>
        </div>
      )}
    </AsyncContent>
  );
}
