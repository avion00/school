import { Activity, Zap } from "lucide-react";

import { ACTIVITY_KIND } from "@/components/dashboard/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Card } from "@/components/ui/card";
import { ActivityList, TimelineSkeleton } from "@/components/ui/Timeline";
import { useRecentActivity } from "@/hooks/dashboard/useDashboard";
import { timeAgo } from "@/lib/format";

/** What just happened around school, newest first. */
export function RecentActivityCard() {
  const query = useRecentActivity();
  return (
    <Card title="Recent Activity" icon={Zap} className="h-full">
      <AsyncContent query={query} compact skeleton={<TimelineSkeleton rows={4} />} empty={{ title: "No activity yet", icon: Activity }}>
        {(rows) => (
          <ActivityList
            items={rows.map((a) => ({
              id: a.id,
              message: a.message,
              time: timeAgo(a.at),
              icon: ACTIVITY_KIND[a.kind].icon,
              tone: ACTIVITY_KIND[a.kind].tone,
            }))}
          />
        )}
      </AsyncContent>
    </Card>
  );
}
