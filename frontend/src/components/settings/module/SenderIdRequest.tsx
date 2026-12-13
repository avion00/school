/** Settings › Messaging: ask the platform to register a new SMS sender ID (gateways must approve it). */
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusChip } from "@/components/ui/StatusChip";
import { useTenant } from "@/hooks/useTenant";
import { requestSenderId } from "@/services/platform/platformOpsService";
import { opsState, opsVersion, subscribeOps } from "@/services/platform/platformOpsStore";

export function SenderIdRequest() {
  useSyncExternalStore(subscribeOps, opsVersion, opsVersion);
  const { schoolId } = useTenant();
  const [id, setId] = useState("");
  const latest = opsState().senderIds.find((r) => r.schoolId === schoolId);
  const ask = () => {
    try {
      requestSenderId(schoolId, id, "Requested from Settings › Messaging");
      toast.success("Request sent. You'll be told when it's approved.");
      setId("");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div className="min-w-0">
        <p className="text-sm font-medium text-fg">Ask for a new sender ID</p>
        <p className="text-xs text-fg-muted">
          {latest ? (
            <>
              Last request: <span className="font-mono text-fg">{latest.senderId}</span>{" "}
              <StatusChip tone={latest.status === "approved" ? "success" : latest.status === "pending" ? "warning" : "neutral"} dot>
                {latest.status === "approved" ? "Approved" : latest.status === "pending" ? "Waiting" : "Rejected"}
              </StatusChip>
            </>
          ) : (
            "The SMS gateway must approve a new name. It usually takes a day."
          )}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Input aria-label="New sender ID" value={id} onChange={(e) => setId(e.target.value.toUpperCase())} placeholder="SCHOOLNAME" maxLength={11} className="w-40 font-mono" />
        <Button variant="outline" size="sm" onClick={ask} disabled={id.trim().length < 3}>
          Ask
        </Button>
      </div>
    </div>
  );
}
