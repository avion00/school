import { useEffect, useState } from "react";
import { useFeature } from "@/hooks/useFeature";
import { Camera, CreditCard, Gauge, MonitorCheck, MoreVertical, Pencil, QrCode, Radio, RotateCw, ScanFace, Timer, Trash2, Video, type LucideIcon } from "lucide-react";
import { toast } from "sonner";

import { PillBarChart } from "@/components/charts/ColumnChart";
import { RingChart } from "@/components/charts/RingChart";
import { DeviceTile } from "@/components/live/DeviceTile";
import { LiveBadge } from "@/components/live/Live";
import { LiveFeedList, type FeedEvent } from "@/components/live/LiveFeedList";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { PersonAvatar } from "@/components/ui/avatar";
import { BatteryIndicator } from "@/components/ui/BatteryIndicator";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SearchField } from "@/components/ui/FilterBar";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ListSkeleton } from "@/components/ui/ListItem";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ChartSkeleton, Skeleton } from "@/components/ui/skeleton";
import { StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import {
  useAddDevice,
  useArrivalsFlow,
  useDevices,
  useLiveFeed,
  useLiveOverview,
  useRemoveDevice,
  useResolveUnknown,
  useRestartDevice,
  useStudentSearch,
  useUpdateDevice,
} from "@/hooks/attendance/useAttendance";
import { formatTime } from "@/lib/attendance";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CheckInEvent, Device, DeviceInput, DeviceKind } from "@/types/attendance";

const KPI_GRID = "grid gap-grid sm:grid-cols-2 xl:grid-cols-4";

const DEVICE_KIND: Record<DeviceKind, { label: string; icon: LucideIcon }> = {
  camera: { label: "Camera", icon: Video },
  rfid: { label: "RFID gate", icon: CreditCard },
  "qr-kiosk": { label: "QR kiosk", icon: QrCode },
};

/* ── KPIs ─────────────────────────────────────────────────────────────── */

export function LiveKpis() {
  const q = useLiveOverview();
  // Face recognition is in pilot (Platform Settings → Feature Flags: face-attendance).
  const face = useFeature("face-attendance");
  return (
    <AsyncContent
      query={q}
      skeleton={<div className={KPI_GRID}>{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>}
      isEmpty={(o) => !o}
      frame={(n) => <Card className="p-card">{n}</Card>}
      empty={{ title: "No live data yet", icon: Radio }}
    >
      {(o) =>
        o && (
          <div className={face ? KPI_GRID : "grid gap-grid sm:grid-cols-3"}>
            <StaggerItem>
              <KpiCard
                highlighted
                label="Check-ins Today"
                value={o.checkIns.value}
                format={formatCount}
                sparkline={o.checkIns.trend}
                trend={{ value: `${Math.abs(o.checkIns.delta)}%`, direction: o.checkIns.delta >= 0 ? "up" : "down", suffix: "vs yesterday" }}
                arrow={{ label: "Open student attendance", to: "/attendance/students" }}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="Devices Online"
                icon={MonitorCheck}
                value={`${o.devices.online} / ${o.devices.total}`}
                aside={<MonitorCheck className="h-12 w-12 text-primary" aria-hidden />}
                trend={{ value: o.devices.delta, direction: "up", suffix: "since last hour" }}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="Avg. Check-in Time"
                icon={Timer}
                value={`${o.avgCheckInSec.value} sec`}
                sparkline={o.avgCheckInSec.trend}
                sparklineArea
                sparklineTone="late"
                trend={{ value: `${Math.abs(o.avgCheckInSec.delta)} sec`, direction: o.avgCheckInSec.delta >= 0 ? "up" : "down", positive: "down" }}
              />
            </StaggerItem>
            {face && <StaggerItem>
              <KpiCard
                label="Recognition Accuracy"
                icon={ScanFace}
                value={`${o.accuracy.value}%`}
                aside={<RingChart value={o.accuracy.value} tone="present" thickness={9} className="h-20 w-20" label={`Face recognition accuracy ${o.accuracy.value}%`} />}
                trend={{ value: `${o.accuracy.delta}%`, direction: "up" }}
              />
            </StaggerItem>}
          </div>
        )
      }
    </AsyncContent>
  );
}

/* ── Live feed ────────────────────────────────────────────────────────── */

const toFeed = (e: CheckInEvent): FeedEvent => ({
  id: e.id,
  name: e.studentName,
  photoUrl: e.photoUrl,
  classLabel: e.studentId ? e.classLabel : undefined,
  method: e.method,
  location: e.location,
  time: formatTime(e.time),
  result: e.result === "unknown" && e.resolved && e.studentId ? "on-time" : e.result,
});

export function LiveFeedCard() {
  const feed = useLiveFeed();
  const [all, setAll] = useState(false);
  const [reviewing, setReviewing] = useState<CheckInEvent | null>(null);
  const events = feed.data ?? [];
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          Live Feed
          <LiveBadge />
        </span>
      }
      icon={Radio}
      className="h-full"
      actions={
        <Button variant="link" size="sm" className="px-0" onClick={() => setAll((v) => !v)}>
          {all ? "Show fewer" : "View All"}
        </Button>
      }
    >
      <AsyncContent query={feed} skeleton={<ListSkeleton rows={5} />} empty={{ title: "No check-ins yet today", icon: Radio }}>
        {() => (
          <div className={cn(all && "max-h-[32rem] overflow-y-auto pr-1")}>
            <LiveFeedList
              events={(all ? events : events.slice(0, 6)).map(toFeed)}
              renderAction={(fe) => {
                const ev = events.find((x) => x.id === fe.id);
                if (!ev || ev.result !== "unknown" || ev.resolved) return null;
                return (
                  <Button size="sm" shape="pill" variant="soft" onClick={() => setReviewing(ev)} aria-label={`Review the unrecognised face at ${fe.location}, ${fe.time}`}>
                    Review
                  </Button>
                );
              }}
            />
          </div>
        )}
      </AsyncContent>
      <ReviewUnknownDialog event={reviewing} onOpenChange={(o) => !o && setReviewing(null)} />
    </Card>
  );
}

/** Unrecognised face: pick the right student (marks them in) or dismiss. */
function ReviewUnknownDialog({ event, onOpenChange }: { event: CheckInEvent | null; onOpenChange: (open: boolean) => void }) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const search = useStudentSearch(q, Boolean(event));
  const resolve = useResolveUnknown();
  useEffect(() => {
    if (event) {
      setQ("");
      setPicked(null);
    }
  }, [event]);
  const run = (studentId: string | null) => {
    if (!event) return;
    resolve.mutate(
      { eventId: event.id, studentId },
      {
        onSuccess: (r) => {
          toast.success(studentId ? `${r?.studentName ?? "Student"} marked ${r?.result === "late" ? "late" : "present"}.` : "Check-in dismissed.");
          onOpenChange(false);
        },
        onError: () => toast.error("Couldn't save the review."),
      },
    );
  };
  return (
    <Dialog open={Boolean(event)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle>Review unrecognised face</DialogTitle>
          <DialogDescription>
            {event ? `${event.location} · ${formatTime(event.time)} · match confidence ${Math.round((event.confidence ?? 0) * 100)}%` : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <SearchField value={q} onChange={setQ} placeholder="Search student by name…" label="Search students" />
          {search.isPending ? (
            <ListSkeleton rows={4} trailing={false} />
          ) : (
            <ul role="radiogroup" aria-label="Student" className="max-h-64 space-y-1 overflow-y-auto">
              {(search.data ?? []).map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={picked === s.id}
                    onClick={() => setPicked(s.id)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-tile border px-3 py-2 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                      picked === s.id ? "border-primary/60 bg-primary-soft" : "border-transparent hover:bg-surface-muted",
                    )}
                  >
                    <PersonAvatar name={s.name} src={s.photoUrl} size="sm" />
                    <span className="flex-1 text-sm text-fg">{s.name}</span>
                    <span className="text-xs text-fg-muted">{s.classLabel}</span>
                  </button>
                </li>
              ))}
              {search.data?.length === 0 && <li className="py-4 text-center text-body text-fg-muted">No student found.</li>}
            </ul>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button permission="attendance.edit" variant="outline" shape="pill" onClick={() => run(null)} loading={resolve.isPending && resolve.variables?.studentId === null}>
            Dismiss
          </Button>
          <Button permission="attendance.edit" shape="pill" disabled={!picked} onClick={() => run(picked)} loading={resolve.isPending && resolve.variables?.studentId !== null}>
            Assign &amp; mark in
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── Gates & cameras ──────────────────────────────────────────────────── */

export function CamerasCard({ focusId, onViewAll }: { focusId: string | null; onViewAll: () => void }) {
  const devices = useDevices();
  const restart = useRestartDevice();
  const run = (d: Device) =>
    restart.mutate(d.id, {
      onSuccess: () => toast.success(`${d.name} is back online.`),
      onError: () => toast.error(`Couldn't restart ${d.name}.`),
    });
  return (
    <Card
      title="Gates & Cameras"
      icon={Camera}
      className="h-full"
      actions={
        <Button variant="link" size="sm" className="px-0" onClick={onViewAll}>
          View All
        </Button>
      }
    >
      <AsyncContent
        query={devices}
        skeleton={<div className="grid gap-3 sm:grid-cols-2">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-36 rounded-tile" />)}</div>}
        isEmpty={(d) => !d.some((x) => x.featured)}
        empty={{ title: "No cameras yet", icon: Camera }}
      >
        {(list) => (
          <ul className="grid gap-3 sm:grid-cols-2">
            {list
              .filter((d) => d.featured || d.id === focusId)
              .map((d) => (
                <li key={d.id}>
                  <DeviceTile
                    ref={(el) => {
                      if (el && d.id === focusId) el.scrollIntoView({ block: "center", behavior: "smooth" });
                    }}
                    name={d.name}
                    count={d.countToday}
                    status={restart.isPending && restart.variables === d.id ? "restarting" : d.status}
                    onRestart={() => run(d)}
                    highlighted={d.id === focusId}
                  />
                </li>
              ))}
          </ul>
        )}
      </AsyncContent>
    </Card>
  );
}

/* ── Arrivals flow ────────────────────────────────────────────────────── */

export function ArrivalsCard({ date }: { date: string }) {
  const flow = useArrivalsFlow(date);
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          Arrivals Flow
          <LiveBadge />
        </span>
      }
      icon={Gauge}
      className="h-full"
    >
      <AsyncContent query={flow} skeleton={<ChartSkeleton bars={9} height="h-52" />} isEmpty={(d) => d.every((s) => !s.count)} empty={{ title: "No arrivals yet", icon: Gauge }}>
        {(slots) => {
          const peak = slots.reduce((best, s, i) => ((s.count ?? 0) > (slots[best].count ?? 0) ? i : best), 0);
          const top = Math.max(...slots.map((s) => s.count ?? 0), 1);
          const step = top > 200 ? 100 : top > 80 ? 50 : 20;
          const max = Math.ceil(top / step) * step;
          return (
            <PillBarChart
              title="Students arriving per 15 minutes (future slots hatched)"
              data={slots.map((s) => ({ label: s.label, value: s.count, fullLabel: `${s.label}${s.future ? " (not yet)" : ""}` }))}
              max={max}
              yTicks={Array.from({ length: max / step + 1 }, (_, i) => i * step)}
              badge={{ index: peak, label: `Peak: ${slots[peak].count ?? 0}` }}
              defaultActive={peak}
              formatValue={(v) => `${Math.round(v)} students`}
              height={200}
            />
          );
        }}
      </AsyncContent>
    </Card>
  );
}

/* ── Device health ────────────────────────────────────────────────────── */

const STATUS_TONE = { online: "present", offline: "absent", restarting: "late" } as const;
const STATUS_LABEL = { online: "Online", offline: "Offline", restarting: "Restarting" } as const;

export function DeviceHealthCard({ id }: { id?: string }) {
  const devices = useDevices();
  const restart = useRestartDevice();
  const remove = useRemoveDevice();
  const [editing, setEditing] = useState<Device | null>(null);
  const [removing, setRemoving] = useState<Device | null>(null);
  const columns: DataTableColumn<Device>[] = [
    { key: "name", header: "Device Name", sortValue: (d) => d.name, render: (d) => <span className="font-medium text-fg">{d.name}</span> },
    {
      key: "type",
      header: "Type",
      render: (d) => {
        const k = DEVICE_KIND[d.kind];
        return (
          <span className="inline-flex items-center gap-1.5 text-fg-muted" title={k.label}>
            <k.icon className="h-4 w-4" aria-hidden />
            <span className="sr-only">{k.label}</span>
          </span>
        );
      },
    },
    { key: "location", header: "Location", hideOnMobile: true, sortValue: (d) => d.location, render: (d) => d.location },
    { key: "battery", header: "Battery", sortValue: (d) => d.battery, render: (d) => <BatteryIndicator level={d.battery} /> },
    { key: "sync", header: "Last Sync", hideOnMobile: true, render: (d) => <span className="tabular">{formatTime(d.lastSync)}</span> },
    {
      key: "status",
      header: "Status",
      sortValue: (d) => d.status,
      render: (d) => {
        const st = restart.isPending && restart.variables === d.id ? "restarting" : d.status;
        return <StatusChip tone={STATUS_TONE[st]}>{STATUS_LABEL[st]}</StatusChip>;
      },
    },
  ];
  return (
    <Card id={id} title="Device Health" icon={MonitorCheck} className="h-full scroll-mt-6">
      <DataTable
        columns={columns}
        rows={devices.data ?? []}
        rowKey={(d) => d.id}
        loading={devices.isPending}
        error={devices.isError ? { onRetry: () => void devices.refetch() } : undefined}
        pageSize={6}
        density="compact"
        minWidth="min-w-[34rem]"
        empty={{ title: "No devices yet" }}
        caption="Device health"
        rowActions={(d) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton icon={MoreVertical} size="sm" label={`Actions for ${d.name}`} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onSelect={() =>
                  restart.mutate(d.id, {
                    onSuccess: () => toast.success(`${d.name} restarted.`),
                    onError: () => toast.error(`Couldn't restart ${d.name}.`),
                  })
                }
              >
                <RotateCw className="mr-2 h-4 w-4" aria-hidden />
                Restart
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setEditing(d)}>
                <Pencil className="mr-2 h-4 w-4" aria-hidden />
                Edit
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setRemoving(d)} className="text-danger focus:text-danger">
                <Trash2 className="mr-2 h-4 w-4" aria-hidden />
                Remove
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      />
      <DeviceDialog open={Boolean(editing)} device={editing} onOpenChange={(o) => !o && setEditing(null)} />
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(o) => !o && setRemoving(null)}
        variant="danger"
        title={`Remove ${removing?.name ?? "device"}?`}
        description="It stops sending check-ins. You can add it again later."
        confirmLabel="Remove"
        onConfirm={() => {
          const d = removing;
          if (!d) return;
          remove.mutate(d.id, { onSuccess: () => toast.success(`${d.name} removed.`), onError: () => toast.error("Couldn't remove the device.") });
          setRemoving(null);
        }}
      />
    </Card>
  );
}

/* ── Add / edit device ────────────────────────────────────────────────── */

const KIND_OPTIONS = (Object.keys(DEVICE_KIND) as DeviceKind[]).map((k) => ({ value: k, label: DEVICE_KIND[k].label }));

export function DeviceDialog({ open, onOpenChange, device }: { open: boolean; onOpenChange: (open: boolean) => void; device?: Device | null }) {
  const add = useAddDevice();
  const edit = useUpdateDevice();
  const [form, setForm] = useState<DeviceInput>({ name: "", kind: "camera", location: "" });
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!open) return;
    setForm(device ? { name: device.name, kind: device.kind, location: device.location } : { name: "", kind: "camera", location: "" });
    setTouched(false);
  }, [open, device]);
  const valid = form.name.trim() && form.location.trim();
  const submit = () => {
    setTouched(true);
    if (!valid) return;
    const input = { name: form.name.trim(), kind: form.kind, location: form.location.trim() };
    const done = {
      onSuccess: () => {
        toast.success(device ? `${input.name} updated.` : `${input.name} added and online.`);
        onOpenChange(false);
      },
      onError: () => toast.error("Couldn't save the device."),
    };
    if (device) edit.mutate({ id: device.id, input }, done);
    else add.mutate(input, done);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle>{device ? "Edit device" : "Add device"}</DialogTitle>
          <DialogDescription>Cameras, RFID gates and QR kiosks send check-ins automatically.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <FormField label="Name" required error={touched && !form.name.trim() ? "Enter a name" : undefined}>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. North Gate Camera" />
          </FormField>
          <FormField label="Type" required>
            <SegmentedControl options={KIND_OPTIONS} value={form.kind} onChange={(kind) => setForm({ ...form, kind })} semantics="radio" ariaLabel="Device type" size="sm" stretch />
          </FormField>
          <FormField label="Location" required error={touched && !form.location.trim() ? "Enter where it is" : undefined}>
            <Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="e.g. North Gate" />
          </FormField>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button permission="attendance.edit" shape="pill" onClick={submit} loading={add.isPending || edit.isPending}>
            {device ? "Save" : "Add Device"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
