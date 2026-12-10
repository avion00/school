import { AsyncContent } from "@/components/ui/AsyncContent";
import { Card } from "@/components/ui/card";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { StaggerItem } from "@/components/ui/Stagger";
import { useParentsOverview } from "@/hooks/parents/useParents";
import { useFormat } from "@/hooks/useFormat";
import type { ParentTab } from "@/types/parents";

const GRID = "grid gap-grid sm:grid-cols-2 xl:grid-cols-4";

/** Parents & Guardians · On the Parent App · Reachable · Families with Dues. Each card opens its list. */
export function ParentListKpis({ onTab }: { onTab: (tab: ParentTab) => void }) {
  const query = useParentsOverview();
  const format = useFormat();
  return (
    <AsyncContent
      query={query}
      skeleton={<div className={GRID}>{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>}
      frame={(n) => <Card className="p-card">{n}</Card>}
    >
      {(o) => (
        <div className={GRID}>
          <StaggerItem>
            <KpiCard
              highlighted
              label="Parents & Guardians"
              value={o.guardians}
              format={format.number}
              footer={<span className="inline-flex rounded-pill bg-primary-foreground/15 px-3 py-1 text-xs font-medium text-primary-foreground">{format.number(o.families)} families</span>}
              arrow={{ label: "Show all parents", onClick: () => onTab("all") }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="On the Parent App"
              value={`${Math.round(o.app.pct)}%`}
              footer={
                <div className="w-full space-y-1.5">
                  <ProgressBar value={o.app.pct} max={100} tone="brand" label={`On the parent app: ${Math.round(o.app.pct)}%`} />
                  <p className="text-body text-fg-muted">{format.number(o.app.accounts)} accounts</p>
                </div>
              }
              arrow={{ label: "Show parents not on the app", onClick: () => onTab("not-on-app") }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Reachable"
              value={`${Math.round(o.reachable.pct)}%`}
              footer={<p className="text-body text-fg-muted">{format.number(o.reachable.unreachable)} without a verified phone</p>}
              arrow={{ label: "Show parents with missing contact", onClick: () => onTab("missing-contact") }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Families with Dues"
              value={o.familiesWithDues}
              format={format.number}
              tone={o.familiesWithDues ? "danger" : "default"}
              footer={<p className="text-body text-fg-muted">fees still owed this year</p>}
              arrow={{ label: "Show parents with dues", onClick: () => onTab("with-dues") }}
            />
          </StaggerItem>
        </div>
      )}
    </AsyncContent>
  );
}
