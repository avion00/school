import { useState, useSyncExternalStore } from "react";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";

import { withTwoStep } from "@/components/access/twoStep";
import { usePermissions, useSession } from "@/components/access/useAccess";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconTile } from "@/components/ui/IconTile";
import { StatusChip } from "@/components/ui/StatusChip";
import { useFormat } from "@/hooks/useFormat";
import { permissionLabel } from "@/lib/access/permissions";
import { accessRequestService, durationText, mayDecide } from "@/services/accessRequestService";
import { USE_MOCKS } from "@/services/source";
import type { AccessRequest } from "@/types/accessRequest";

const STATUS = { pending: { tone: "warning", label: "Waiting" }, approved: { tone: "success", label: "Approved" }, denied: { tone: "danger", label: "Refused" } } as const;

/** Users & Access › a person: what they asked for, and the answers. */
export function AccessRequestsCard({ userId }: { userId: string }) {
  useSyncExternalStore(accessRequestService.subscribe, accessRequestService.version);
  const format = useFormat();
  const { check } = usePermissions();
  const { user } = useSession();
  const [busy, setBusy] = useState("");
  if (!USE_MOCKS) return null;
  const list = accessRequestService.list(userId);
  const mayAnswer = (r: AccessRequest) => r.status === "pending" && r.userId !== user.id && check("access.approve") && mayDecide(r.permission, user.roles.map((x) => x.roleId));

  const decide = (r: AccessRequest, approve: boolean) => {
    const run = async () => {
      setBusy(r.id);
      try {
        await accessRequestService.decide(r.id, approve);
        toast.success(approve ? "Access given." : "Request refused.");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "That didn't work.");
      } finally {
        setBusy("");
      }
    };
    if (approve) withTwoStep("access.approve", () => void run());
    else void run();
  };

  return (
    <Card title="Access requests" icon={KeyRound} subtitle="Extra access this person asked for">
      {list.length ? (
        <ul className="space-y-3">
          {list.map((r) => (
            <li key={r.id} className="flex gap-3">
              <IconTile icon={KeyRound} tone={STATUS[r.status].tone} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-fg">
                  {permissionLabel(r.permission)}
                  <StatusChip tone={STATUS[r.status].tone}>{STATUS[r.status].label}</StatusChip>
                </p>
                <p className="text-xs text-fg-muted">
                  {durationText(r)} · asked {format.dateTime(r.requestedAt)}
                  {r.decidedBy && ` · ${STATUS[r.status].label.toLowerCase()} by ${r.decidedBy}`}
                </p>
                <p className="mt-0.5 text-xs text-fg-muted">“{r.reason}”</p>
                {mayAnswer(r) && (
                  <div className="mt-2 flex gap-2">
                    <Button size="xs" shape="pill" loading={busy === r.id} onClick={() => decide(r, true)}>
                      Approve
                    </Button>
                    <Button size="xs" shape="pill" variant="outline" disabled={busy === r.id} onClick={() => decide(r, false)}>
                      Deny
                    </Button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={KeyRound} title="No requests" description="Requests for extra access appear here." compact />
      )}
    </Card>
  );
}
