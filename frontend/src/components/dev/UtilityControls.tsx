/** Development: force the situations the utility pages handle. */
import { useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Wrench } from "lucide-react";
import { toast } from "sonner";

import { setSimulation, simulationOn } from "@/components/notifications/simulation";
import { useSession } from "@/components/access/useAccess";
import { Button } from "@/components/ui/button";
import { useOnline } from "@/hooks/useOnline";
import { loadNotifications } from "@/hooks/notifications/useNotifications";
import { auditService } from "@/services/auditService";
import { isForcedOffline, setForcedOffline, subscribeConnectivity } from "@/services/connectivity";
import { expireSession } from "@/services/sessionExpiry";

import { requestThrow } from "./throwStore";

export function UtilityControls() {
  useOnline();
  const qc = useQueryClient();
  const studentId = useSession().user.links?.studentId ?? null;
  const checkHomework = async () => {
    const { devCheckLatest } = await import("@/services/homeworkService");
    const title = devCheckLatest(studentId!);
    if (!title) return toast.info("No sent homework is waiting to be checked.");
    void qc.invalidateQueries({ queryKey: ["student-app"] });
    toast.success(`Teacher checked “${title}”.`);
  };
  const offline = useSyncExternalStore(subscribeConnectivity, isForcedOffline);
  const [simulated, setSimulated] = useState(simulationOn);

  const tamper = () => {
    // The second-newest entry, so there are sealed entries after it too.
    const target = auditService.newest()[1];
    if (target && auditService.tamper(target.id)) toast.info(`Altered ${target.id}. Run Verify Integrity in the Audit Log.`);
  };

  return (
    <div className="space-y-2 border-t border-border pt-4">
      <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-fg-muted">
        <Wrench className="h-3.5 w-3.5" aria-hidden />
        Test situations
      </p>
      <div className="flex flex-wrap gap-1.5">
        <Button size="xs" variant={offline ? "soft" : "outline"} aria-pressed={offline} onClick={() => setForcedOffline(!offline)}>
          Offline
        </Button>
        <Button size="xs" variant="outline" onClick={() => expireSession(`${window.location.pathname}${window.location.search}`)}>
          Expire session
        </Button>
        <Button size="xs" variant="outline" onClick={requestThrow}>
          Page error
        </Button>
        {studentId && (
          <Button size="xs" variant="outline" onClick={() => void checkHomework()}>
            Teacher checks homework
          </Button>
        )}
        <Button size="xs" variant="outline" onClick={() => void loadNotifications().then((s) => s.advance(31)).then((n) => toast.info(`31 minutes later: ${n} escalations.`))}>
          +31 min
        </Button>
        <Button size="xs" variant="outline" onClick={() => void loadNotifications().then((s) => s.advance(25 * 60)).then((n) => toast.info(`25 hours later: ${n} escalations.`))}>
          +25 h
        </Button>
        <Button size="xs" variant="outline" onClick={() => void import("@/services/notificationStream").then((m) => m.simulateOne())}>
          New notice
        </Button>
        <Button
          size="xs"
          variant={simulated ? "soft" : "outline"}
          aria-pressed={simulated}
          onClick={() => {
            setSimulation(!simulated);
            setSimulated(!simulated);
          }}
        >
          Live stream
        </Button>
        <Button size="xs" variant="outline" onClick={tamper}>
          Tamper log
        </Button>
      </div>
    </div>
  );
}
