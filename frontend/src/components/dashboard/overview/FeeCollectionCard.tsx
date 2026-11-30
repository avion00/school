import { CreditCard, Wallet } from "lucide-react";

import { AsyncContent } from "@/components/ui/AsyncContent";
import { Card } from "@/components/ui/card";
import { GaugePanel, GaugeSkeleton } from "@/components/ui/GaugeCard";
import { useFeeCollectionProgress } from "@/hooks/dashboard/useDashboard";
import { formatMoney } from "@/lib/format";

/** Semicircle gauge of collected / partially paid / pending fees this month. */
export function FeeCollectionCard() {
  const query = useFeeCollectionProgress();
  return (
    <Card title="Fee Collection Progress" icon={CreditCard} className="h-full">
      <AsyncContent
        query={query}
        compact
        skeleton={<GaugeSkeleton />}
        isEmpty={(p) => p === null || p.collected + p.partial + p.pending === 0}
        empty={{ title: "No fees billed this month", icon: Wallet }}
      >
        {(p) => {
          const total = p.collected + p.partial + p.pending;
          const pct = Math.round((p.collected / total) * 100);
          return (
            <GaugePanel
              title="Fee collection"
              value={`${pct}%`}
              caption="Collected"
              segments={[
                { label: "Collected", value: p.collected, kind: "primary" },
                { label: "Partial", value: p.partial, kind: "light" },
                { label: "Pending", value: p.pending, kind: "hatch" },
              ]}
            />
          );
        }}
      </AsyncContent>
      <p className="sr-only">
        {query.data ? `Collected ${formatMoney(query.data.collected)}, partial ${formatMoney(query.data.partial)}, pending ${formatMoney(query.data.pending)}.` : ""}
      </p>
    </Card>
  );
}
