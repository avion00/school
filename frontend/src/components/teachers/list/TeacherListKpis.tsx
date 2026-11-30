import { Briefcase, CalendarClock, Star, Users } from "lucide-react";

import { AsyncContent } from "@/components/ui/AsyncContent";
import { Card } from "@/components/ui/card";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { StaggerItem } from "@/components/ui/Stagger";
import { useTeacherStats } from "@/hooks/teachers/useTeachers";
import { formatCount } from "@/lib/format";

const GRID = "grid gap-grid sm:grid-cols-2 xl:grid-cols-4";

/** Full-time · Part-time · New this year · Contracts expiring. */
export function TeacherListKpis() {
  const query = useTeacherStats();
  return (
    <AsyncContent
      query={query}
      skeleton={<div className={GRID}>{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} tile />)}</div>}
      frame={(n) => <Card className="p-card">{n}</Card>}
      empty={{ title: "No teachers yet" }}
    >
      {(s) => (
        <div className={GRID}>
          <StaggerItem>
            <KpiCard
              label="Full-time" icon={Users} iconStyle="tile" value={s.fullTime.value} format={formatCount}
              sparkline={s.fullTime.trend} sparklineArea
              arrow={{ label: "Show full-time teachers", to: "/teachers/list?employment=full-time" }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Part-time" icon={Briefcase} iconStyle="tile" iconTone="info" value={s.partTime.value} format={formatCount}
              sparkline={s.partTime.trend} sparklineArea
              arrow={{ label: "Show part-time teachers", to: "/teachers/list?employment=part-time" }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="New This Year" icon={Star} iconStyle="tile" iconTone="success" value={s.newThisYear.value} format={formatCount}
              sparkline={s.newThisYear.trend} sparklineArea
              arrow={{ label: "Show newest teachers", to: "/teachers/list?sort=joined:desc" }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Contracts Expiring" icon={CalendarClock} iconStyle="tile" iconTone="warning" value={s.contractsExpiring.value} format={formatCount}
              footer={<span className="text-xs text-fg-muted">in the next 45 days</span>}
              sparkline={s.contractsExpiring.trend} sparklineArea
              arrow={{ label: "Show contract teachers", to: "/teachers/list?employment=contract" }}
            />
          </StaggerItem>
        </div>
      )}
    </AsyncContent>
  );
}
