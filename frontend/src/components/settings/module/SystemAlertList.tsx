import { Link } from "react-router-dom";

import { usePermissions } from "@/components/access/useAccess";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { useSystemAlerts } from "@/hooks/settings/useSystemAlerts";
import { cn } from "@/lib/utils";

/** System alerts as notes with a way to fix each (nothing when all is well). */
export function SystemAlertList({ smsCredits, className }: { smsCredits?: number | null; className?: string }) {
  const alerts = useSystemAlerts(smsCredits);
  const { canOpen } = usePermissions();
  if (!alerts.length) return null;
  return (
    <ul aria-label="Alerts" className={cn("space-y-2", className)}>
      {alerts.map((a) => (
        <li key={a.id}>
          <Callout
            tone={a.tone}
            title={a.title}
            actions={
              canOpen(a.to.split("?")[0]) ? (
                <Button asChild size="xs" variant="outline" shape="pill">
                  <Link to={a.to}>Fix this</Link>
                </Button>
              ) : undefined
            }
          >
            {a.detail}
          </Callout>
        </li>
      ))}
    </ul>
  );
}
