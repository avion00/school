/**
 * Manage (Super Admin) or open as support, and suspend / reactivate: shared by
 * the schools list and a school's page.
 */
import { useState, useSyncExternalStore } from "react";
import { LifeBuoy, Settings2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { useEnterSchool } from "@/components/platform/useEnterSchool";
import { usePlatformActions } from "@/hooks/usePlatform";
import { platformCan } from "@/lib/access/platform";
import { getMockSession, platformUserOf } from "@/services/platform/authSession";
import { platformVersion, subscribePlatform } from "@/services/platform/platformStore";
import { openSupport, supportSessions } from "@/services/platform/supportService";
import type { School, SupportMode } from "@/types/tenancy";

const message = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong.");

function SupportDialog({ school, onClose }: { school: School; onClose: () => void }) {
  const navigate = useNavigate();
  const { support } = usePlatformActions();
  const [mode, setMode] = useState<SupportMode>("read-only");
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const missing = !reason.trim();

  const open = () => {
    setTried(true);
    if (missing) return;
    // Awaited, not `onSuccess`: going into the school redraws the screen, and this dialog with it.
    support.mutateAsync({ schoolId: school.id, mode, reason }).then(
      (session) => {
        onClose();
        if (session.status === "active") navigate("/");
        else toast.info(`Waiting for ${school.name}'s School Admin to approve full access.`);
      },
      (error: unknown) => toast.error(message(error)),
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle>Open {school.name} as support</DialogTitle>
        <DialogDescription>The session lasts one hour. Everything you do is written to the school's audit log and the platform's.</DialogDescription>
        <SegmentedControl
          ariaLabel="Access"
          semantics="radio"
          stretch
          value={mode}
          onChange={(v) => setMode(v as SupportMode)}
          options={[
            { value: "read-only", label: "Read-only" },
            { value: "full", label: "Full access" },
          ]}
        />
        <p className="text-xs text-fg-muted">{mode === "read-only" ? "Starts now. Nothing can be changed." : "Needs a School Admin's approval unless the school allows it."}</p>
        <FormField label="Reason" required error={tried && missing ? "Give the reason for the support session." : undefined}>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="Ticket number or what you are looking into" />
        </FormField>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" shape="pill" onClick={onClose}>
            Cancel
          </Button>
          <Button shape="pill" loading={support.isPending} onClick={open}>
            <LifeBuoy aria-hidden />
            {mode === "read-only" ? "Start session" : "Request access"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function SchoolActions({ school, size = "xs" }: { school: School; size?: "xs" | "default" }) {
  const { suspend, reactivate } = usePlatformActions();
  const [supporting, setSupporting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const navigate = useNavigate();
  useSyncExternalStore(subscribePlatform, platformVersion);
  const me = getMockSession()?.identityId;
  const roles = platformUserOf(me)?.platformRoles ?? [];
  const suspended = school.status === "suspended";
  const change = suspended ? reactivate : suspend;
  const superAdmin = platformCan(roles, "platform.schools.manage");
  const { enter: manageIn, entering } = useEnterSchool();
  // My session for this school: approved and running, or still waiting for the school.
  const mine = supportSessions().find((s) => s.schoolId === school.id && s.platformUserId === me && (s.status === "active" || s.status === "pending"));

  const enter = (sessionId: string) => {
    try {
      openSupport(sessionId);
      navigate("/");
    } catch (error) {
      toast.error(message(error));
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
      {superAdmin && (
        <Button size={size} shape="pill" loading={entering === school.id} onClick={() => void manageIn(school.id)}>
          <Settings2 aria-hidden />
          Manage
        </Button>
      )}
      {!superAdmin && mine?.status === "active" && (
        <Button size={size} shape="pill" onClick={() => enter(mine.id)}>
          Enter session
        </Button>
      )}
      {mine?.status === "pending" && <StatusChip tone="warning">Waiting for approval</StatusChip>}
      {!superAdmin && mine?.status !== "active" && platformCan(roles, "platform.support.access") && school.status !== "archived" && (
        <Button size={size} variant="outline-primary" shape="pill" onClick={() => setSupporting(true)}>
          Open as support
        </Button>
      )}
      {platformCan(roles, "platform.schools.suspend") && school.status !== "archived" && (
        <Button size={size} variant={suspended ? "soft" : "outline"} shape="pill" onClick={() => setConfirming(true)}>
          {suspended ? "Reactivate" : "Suspend"}
        </Button>
      )}
      {supporting && <SupportDialog school={school} onClose={() => setSupporting(false)} />}
      {/* Two steps: confirm, and for a suspension type the school's code. */}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        variant={suspended ? "default" : "danger"}
        title={suspended ? `Reactivate ${school.name}?` : `Suspend ${school.name}?`}
        description={suspended ? "Its people can sign in and work again." : `Nobody in the school can use it until it is reactivated. Type ${school.code} to confirm.`}
        confirmText={school.code}
        confirmLabel={suspended ? "Reactivate" : "Suspend school"}
        loading={change.isPending}
        onConfirm={() =>
          change.mutate(school.id, {
            onSuccess: () => {
              setConfirming(false);
              toast.success(`${school.name} ${suspended ? "reactivated" : "suspended"}.`);
            },
            onError: (error) => toast.error(message(error)),
          })
        }
      />
    </div>
  );
}
