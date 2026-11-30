import { FileText } from "lucide-react";

import { BarcodeStat } from "@/components/charts/BarcodeStat";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Card } from "@/components/ui/card";
import { Divider } from "@/components/ui/Divider";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdmissionProgress } from "@/hooks/dashboard/useDashboard";

/** Admission funnel: applications → entrance tests → admitted. */
export function AdmissionProgressCard() {
  const query = useAdmissionProgress();
  return (
    <Card title="Admission Progress" icon={FileText} iconStyle="tile" className="h-full" bodyClassName="flex">
      <AsyncContent
        query={query}
        compact
        className="flex-1"
        skeleton={
          <div className="grid h-full grid-cols-3 gap-4">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="space-y-3">
                <Skeleton className="h-3 w-20 rounded-pill" />
                <Skeleton className="h-8 w-12" />
                <Skeleton className="mt-6 h-14 w-full" />
              </div>
            ))}
          </div>
        }
        empty={{ title: "No applications this term", icon: FileText }}
      >
        {(f) => (
          <div className="flex h-full gap-4">
            <BarcodeStat className="flex-1" label="Applications" value={f.applications} tone="neutral" />
            <Divider orientation="vertical" />
            <BarcodeStat
              className="flex-1"
              label="Entrance Tests"
              value={f.entranceTests}
              tone="mixed"
              ratio={f.entranceTests ? f.admitted / f.entranceTests : 0}
            />
            <Divider orientation="vertical" />
            <BarcodeStat className="flex-1" label="Admitted" value={f.admitted} tone="solid" />
          </div>
        )}
      </AsyncContent>
    </Card>
  );
}
