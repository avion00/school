import { IndianRupee } from "lucide-react";

import { AsyncContent } from "@/components/ui/AsyncContent";
import { Card, CardHeading } from "@/components/ui/card";
import { CountUp } from "@/components/ui/CountUp";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Skeleton } from "@/components/ui/skeleton";
import { useCollection } from "@/hooks/dashboard/useDashboard";
import { formatMoney } from "@/lib/format";
import type { TimeRange } from "@/types/dashboard";

const TITLE: Record<TimeRange, string> = { week: "Weekly Collection", month: "Monthly Collection", year: "Yearly Collection" };

/** Collected vs target for the selected range, on the dark brand card. */
export function CollectionCard({ range }: { range: TimeRange }) {
  const query = useCollection(range);
  return (
    <Card variant="dark-pattern" className="h-full">
      <div className="flex h-full flex-col p-card">
        <CardHeading title={TITLE[range]} icon={IndianRupee} iconStyle="tile" tone="inverse" arrow={{ label: "Open finance", to: "/finance" }} />
        <AsyncContent
          query={query}
          compact
          inverse
          className="mt-5 text-primary-foreground"
          skeleton={
            <div className="space-y-4 opacity-60">
              <Skeleton className="h-10 w-56 bg-primary-foreground/15" />
              <Skeleton className="h-4 w-40 rounded-pill bg-primary-foreground/15" />
              <Skeleton className="h-3 w-full rounded-pill bg-primary-foreground/15" />
            </div>
          }
          empty={{ title: "No fees billed yet" }}
        >
          {(c) => {
            const pct = c.target ? Math.round((c.collected / c.target) * 100) : 0;
            return (
              <div className="flex h-full flex-col">
                <p className="text-kpi font-semibold">
                  <CountUp value={c.collected} format={(n) => formatMoney(Math.round(n / 100) * 100)} />
                </p>
                <p className="mt-2 text-lg text-primary-foreground/85">of {formatMoney(c.target)} target</p>
                <div className="mt-auto flex items-center gap-4 pt-5">
                  <ProgressBar value={pct} tone="inverse" track="inverse" size="md" label={`${pct}% of target collected`} />
                  <span className="text-lg font-medium">{pct}%</span>
                </div>
              </div>
            );
          }}
        </AsyncContent>
      </div>
    </Card>
  );
}
