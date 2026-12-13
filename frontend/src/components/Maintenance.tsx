/**
 * Maintenance mode (Settings › System): people outside the allowed roles see a
 * full page; those who can still work see a reminder that it is on.
 */
import { Clock3, LogOut, RefreshCw, Wrench } from "lucide-react";
import { Link } from "react-router-dom";

import { usePermissions } from "@/components/access/useAccess";
import { Button } from "@/components/ui/button";
import { SystemPage } from "@/components/system/SystemPage";
import { useSchoolSetting } from "@/hooks/settings/useSettings";
import { useFormat } from "@/hooks/useFormat";
import { useMaintenance } from "@/hooks/useMaintenance";

export function MaintenanceScreen({ onLogout }: { onLogout: () => void }) {
  const { message, until } = useMaintenance();
  const support = useSchoolSetting("system.supportPhone");
  const format = useFormat();
  return (
    <SystemPage
      standalone
      alert
      icon={Wrench}
      title="Down for maintenance"
      description={support ? `${message} Need help? Call ${support}.` : message}
      actions={
        <>
          <Button shape="pill" size="lg" onClick={() => window.location.reload()}>
            <RefreshCw aria-hidden />
            Check again
          </Button>
          <Button variant="outline-primary" shape="pill" size="lg" onClick={onLogout}>
            <LogOut aria-hidden />
            Sign out
          </Button>
        </>
      }
    >
      {until ? (
        <p className="flex items-center justify-center gap-2 text-sm text-fg">
          <Clock3 aria-hidden className="h-4 w-4 text-primary" />
          Expected back {format.dateTime(until)}
        </p>
      ) : undefined}
    </SystemPage>
  );
}

export function MaintenanceBanner() {
  const { on, byPlatform } = useMaintenance();
  const { canOpen } = usePermissions();
  if (!on) return null;
  return (
    <div role="status" className="mx-4 mt-2 flex flex-wrap items-center gap-3 rounded-tile border border-warning/40 bg-warning-soft px-4 py-2 text-sm text-fg md:mx-6 print:hidden">
      <Wrench aria-hidden className="h-4 w-4 text-warning" />
      <span className="min-w-0 flex-1">{byPlatform ? "Platform maintenance is on. Most people can't use the app right now." : "Maintenance mode is on. Most people can't use the app right now."}</span>
      {!byPlatform && canOpen("/settings/system") && (
        <Link to="/settings/system?field=system.maintenance" className="font-medium text-primary hover:underline">
          Manage
        </Link>
      )}
    </div>
  );
}
