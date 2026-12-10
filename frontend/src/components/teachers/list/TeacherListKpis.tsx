import { AsyncContent } from "@/components/ui/AsyncContent";
import { Card } from "@/components/ui/card";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { StaggerItem } from "@/components/ui/Stagger";
import { useTeacherStats } from "@/hooks/teachers/useTeachers";
import { formatCount } from "@/lib/format";

const GRID = "grid gap-grid sm:grid-cols-2 xl:grid-cols-4";

/** Total · Full-time (with part-time) · New this year · Contracts expiring. */
export function TeacherListKpis() {
  const query = useTeacherStats();
  return (
    <AsyncContent
      query={query}
      skeleton={<div className={GRID}>{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>}
      frame={(n) => <Card className="p-card">{n}</Card>}
      empty={{ title: "No teachers yet" }}
    >
      {(s) => {
        const share = (n: number) => (s.total ? `${Math.round((n / s.total) * 100)}% of staff` : undefined);
        const caption = (text?: string) => (text ? <span className="text-body text-fg-muted">{text}</span> : undefined);
        return (
          <div className={GRID}>
            <StaggerItem>
              <KpiCard
                highlighted label="Total Teachers" value={s.total} format={formatCount}
                footer={<span className="text-body text-primary-foreground/80">Across {formatCount(s.departments)} departments</span>}
                arrow={{ label: "Open the teacher overview", to: "/teachers" }}
              />
            </StaggerItem>
            <StaggerItem>
              {/* Part-time is the rest of the staff: it rides along here instead of taking a card. */}
              <KpiCard
                label="Full-time" value={s.fullTime.value} format={formatCount}
                footer={caption([share(s.fullTime.value), s.partTime.value ? `${formatCount(s.partTime.value)} part-time` : undefined].filter(Boolean).join(" · ") || undefined)}
                arrow={{ label: "Show full-time teachers", to: "/teachers/list?employment=full-time" }}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="New This Year" value={s.newThisYear.value} format={formatCount} footer={caption("Joined this academic year")}
                arrow={{ label: "Show newest teachers", to: "/teachers/list?sort=joined:desc" }}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="Contracts Expiring" value={s.contractsExpiring.value} format={formatCount} footer={caption("In the next 45 days")}
                arrow={{ label: "Show contract teachers", to: "/teachers/list?employment=contract" }}
              />
            </StaggerItem>
          </div>
        );
      }}
    </AsyncContent>
  );
}
