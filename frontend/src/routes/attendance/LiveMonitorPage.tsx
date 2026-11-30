import { useEffect, useState } from "react";
import { Pause, Play, Plus } from "lucide-react";
import { toast } from "sonner";

import { ArrivalsCard, CamerasCard, DeviceDialog, DeviceHealthCard, LiveFeedCard, LiveKpis } from "@/components/attendance/live/LiveWidgets";
import { PageHeader } from "@/components/layout/PageHeader";
import { LiveDot } from "@/components/live/Live";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { attendanceToday, useLiveAttendance, useLiveOverview, useToggleAutoMarking } from "@/hooks/attendance/useAttendance";
import { useUrlState } from "@/hooks/useUrlState";

const HEALTH_ID = "device-health";
/** How long a device opened from a link (?device=) stays highlighted. */
const FOCUS_MS = 4000;

/** Attendance › Live Monitor (design image 4). */
export function LiveMonitorPage() {
  const today = attendanceToday();
  const [state, update] = useUrlState({ device: "" });
  const [focus, setFocus] = useState<string | null>(state.device || null);
  const overview = useLiveOverview();
  const toggle = useToggleAutoMarking();
  const [adding, setAdding] = useState(false);
  const [confirmPause, setConfirmPause] = useState(false);
  const paused = overview.data?.autoMarkingPaused ?? false;
  useLiveAttendance(true);

  useEffect(() => {
    if (!state.device) return;
    setFocus(state.device);
    const t = window.setTimeout(() => {
      setFocus(null);
      update({ device: "" });
    }, FOCUS_MS);
    return () => window.clearTimeout(t);
  }, [state.device, update]);

  const setPaused = (next: boolean) =>
    toggle.mutate(next, {
      onSuccess: () => (next ? toast.warning("Auto-marking paused. Devices keep counting, but nobody is marked until you resume.") : toast.success("Auto-marking resumed.")),
      onError: () => toast.error("Couldn't change auto-marking."),
    });

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Attendance", to: "/attendance" }, { label: "Live Monitor" }]}
        title="Live Monitor"
        description="Face recognition, RFID gates and QR check-ins in real time."
        actions={
          <>
            {paused ? (
              <StatusChip tone="late" size="md" className="h-11 gap-2 px-5 text-sm">
                <LiveDot tone="warning" pulse={false} />
                Paused
              </StatusChip>
            ) : (
              <StatusChip tone="present" size="md" className="h-11 gap-2 px-5 text-sm">
                <LiveDot />
                Live
              </StatusChip>
            )}
            <Button permission="attendance.edit" variant="outline-primary" size="lg" shape="pill" onClick={() => setAdding(true)}>
              <Plus aria-hidden />
              Add Device
            </Button>
            <Button permission="attendance.edit" size="lg" shape="pill" onClick={() => (paused ? setPaused(false) : setConfirmPause(true))} loading={toggle.isPending} disabled={!overview.data}>
              {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
              {paused ? "Resume Auto-marking" : "Pause Auto-marking"}
            </Button>
          </>
        }
      />

      <Stagger className="space-y-grid">
        <LiveKpis />
        <div className="grid gap-grid xl:grid-cols-2">
          <StaggerItem>
            <LiveFeedCard />
          </StaggerItem>
          <StaggerItem>
            <CamerasCard focusId={focus} onViewAll={() => document.getElementById(HEALTH_ID)?.scrollIntoView({ behavior: "smooth", block: "start" })} />
          </StaggerItem>
        </div>
        <div className="grid gap-grid xl:grid-cols-dash-12-17">
          <StaggerItem>
            <ArrivalsCard date={today} />
          </StaggerItem>
          <StaggerItem>
            <DeviceHealthCard id={HEALTH_ID} />
          </StaggerItem>
        </div>
      </Stagger>

      <DeviceDialog open={adding} onOpenChange={setAdding} />
      <ConfirmDialog
        open={confirmPause}
        onOpenChange={setConfirmPause}
        variant="danger"
        title="Pause auto-marking?"
        description="Check-ins still arrive, but students won't be marked present, late or absent automatically until you resume."
        confirmLabel="Pause"
        cancelLabel="Keep running"
        onConfirm={() => {
          setConfirmPause(false);
          setPaused(true);
        }}
      />
    </div>
  );
}
