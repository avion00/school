import { useMemo, useState } from "react";
import { Building2, FlaskConical, Monitor, Pencil, Plus, Trash2, Trees, BookOpen, Landmark } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";

import { ActionDialog } from "@/components/academics/shared";
import { Button } from "@/components/ui/button";
import { Card, CardMenu } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { SearchField } from "@/components/ui/FilterBar";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { useDeleteRoom, useRooms, useSaveRoom } from "@/hooks/timetable/useTimetable";
import { cn } from "@/lib/utils";
import { timetableService } from "@/services/timetableService";
import type { Room, RoomType, SubjectInfo } from "@/types/timetable";

const ROOM_TYPE: Record<RoomType, { label: string; icon: LucideIcon; tile: string }> = {
  classroom: { label: "Classroom", icon: Building2, tile: "bg-surface-muted text-fg-muted" },
  lab: { label: "Science lab", icon: FlaskConical, tile: "bg-success-soft text-success" },
  "computer-lab": { label: "Computer lab", icon: Monitor, tile: "bg-info-soft text-info" },
  library: { label: "Library", icon: BookOpen, tile: "bg-warning-soft text-warning" },
  hall: { label: "Hall", icon: Landmark, tile: "bg-accent-violet-soft text-accent-violet" },
  ground: { label: "Ground", icon: Trees, tile: "bg-accent-orange-soft text-accent-orange" },
};

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

function RoomDialog({ room, open, onClose, subjects }: { room: Room | null; open: boolean; onClose: () => void; subjects: SubjectInfo[] }) {
  const save = useSaveRoom();
  const [name, setName] = useState(room?.name ?? "");
  const [type, setType] = useState<RoomType>(room?.type ?? "classroom");
  const [capacity, setCapacity] = useState(room?.capacity ?? 40);
  const [requiredFor, setRequiredFor] = useState<string[]>(room?.requiredFor ?? []);
  const submit = () =>
    save.mutate(
      { ...(room ?? { id: "", features: [], requiredFor: [] }), name, type, capacity, requiredFor },
      {
        onSuccess: () => {
          toast.success(room ? `${name.trim()} updated.` : `${name.trim()} added.`, { description: "The generator uses it from now on." });
          onClose();
        },
        onError: (e) => toast.error(errorText(e)),
      },
    );
  return (
    <ActionDialog open={open} onClose={onClose} title={room ? `Edit ${room.name}` : "New room"} description="Rooms, labs and spaces the timetable can use." confirm={room ? "Save room" : "Add room"} busy={save.isPending} disabled={name.trim().length < 2} onConfirm={submit}>
      <div className="space-y-4">
        <FormField label="Name">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Physics Lab" autoFocus />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <FormField label="Type">
            <PremiumSelect aria-label="Type" value={type} onChange={(v) => setType(v as RoomType)} options={(Object.keys(ROOM_TYPE) as RoomType[]).map((t) => ({ value: t, label: ROOM_TYPE[t].label }))} />
          </FormField>
          <FormField label="Seats">
            <NumberStepper label="Seats" value={capacity} onChange={setCapacity} min={5} max={500} step={5} className="h-11" />
          </FormField>
        </div>
        <FormField label="Only for these subjects" hint="Optional. Leave empty for any lesson.">
          <PremiumSelect
            aria-label="Only for these subjects"
            value={requiredFor[0] ?? ""}
            onChange={(v) => setRequiredFor(v ? [v] : [])}
            options={[{ value: "", label: "Any subject" }, ...subjects.map((s) => ({ value: s.id, label: s.name }))]}
          />
        </FormField>
      </div>
    </ActionDialog>
  );
}

/** Rules › Rooms: every room and lab, with how much the timetable uses it. */
export function RoomsTab({ subjects, canEdit }: { subjects: SubjectInfo[]; canEdit: boolean }) {
  const rooms = useRooms();
  const remove = useDeleteRoom();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<"all" | RoomType>("all");
  const [editing, setEditing] = useState<Room | null | "new">(null);
  const [removing, setRemoving] = useState<Room | null>(null);
  const list = rooms.data ?? [];
  const load = useMemo(() => (rooms.data ? timetableService.roomLoad() : {}), [rooms.data]);
  const types = (Object.keys(ROOM_TYPE) as RoomType[]).filter((t) => list.some((r) => r.type === t));
  const shown = list.filter((r) => (kind === "all" || r.type === kind) && r.name.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name, undefined, { numeric: true }));
  const subjectName = (id: string) => subjects.find((s) => s.id === id)?.name ?? id;
  const weekly = 40;

  return (
    <Card
      title="Rooms & Labs"
      subtitle={`${list.length} rooms · the generator books labs only for the subjects that need them`}
      actions={
        canEdit ? (
          <Button size="sm" shape="pill" onClick={() => setEditing("new")}>
            <Plus aria-hidden />
            Add Room
          </Button>
        ) : undefined
      }
      bodyClassName="p-0"
    >
      <div className="flex flex-col gap-3 border-b border-border px-card pb-4 md:flex-row md:items-center">
        <div className="scrollbar-none min-w-0 overflow-x-auto">
          <SegmentedControl ariaLabel="Room type" variant="surface" size="sm" countStyle="badge" value={kind} onChange={(v) => setKind(v as typeof kind)} options={[{ value: "all", label: "All", count: list.length }, ...types.map((t) => ({ value: t, label: ROOM_TYPE[t].label, count: list.filter((r) => r.type === t).length }))]} />
        </div>
        <SearchField value={q} onChange={setQ} placeholder="Find a room…" label="Find a room" delay={0} className="md:ml-auto md:w-64" />
      </div>
      {rooms.isPending ? (
        <div className="space-y-2 p-card">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-12 w-full rounded-tile" />)}</div>
      ) : shown.length ? (
        <ul className="divide-y divide-border">
          {shown.map((r) => {
            const t = ROOM_TYPE[r.type];
            const used = load[r.id] ?? 0;
            const pct = Math.min(100, Math.round((used / weekly) * 100));
            return (
              <li key={r.id} className="grid items-center gap-x-5 gap-y-2 px-card py-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto]">
                <div className="flex min-w-0 items-center gap-3">
                  <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-tile", t.tile)}>
                    <t.icon className="h-4 w-4" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-medium text-fg">{r.name}</p>
                    <p className="truncate text-xs text-fg-muted">
                      {t.label} · {r.capacity} seats{r.requiredFor.length ? ` · ${r.requiredFor.map(subjectName).join(", ")} only` : ""}
                    </p>
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-fg-muted">Used</span>
                    <span className="font-medium text-fg tabular">{used} periods/week</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-pill bg-surface-muted">
                    <div className={cn("h-full rounded-pill transition-[width] duration-slow", pct >= 85 ? "bg-warning" : "bg-primary")} style={{ width: `${pct}%` }} />
                  </div>
                </div>
                {canEdit ? (
                  <CardMenu
                    label={`More for ${r.name}`}
                    items={[
                      { label: "Edit room", icon: Pencil, onSelect: () => setEditing(r) },
                      { label: "Remove room", icon: Trash2, tone: "danger", onSelect: () => setRemoving(r) },
                    ]}
                  />
                ) : (
                  <span />
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState icon={Building2} title="No rooms match" description="Try another type or search." />
      )}

      {editing && <RoomDialog key={editing === "new" ? "new" : editing.id} room={editing === "new" ? null : editing} open onClose={() => setEditing(null)} subjects={subjects} />}
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.name ?? "room"}?`}
        description="Rooms that lessons still use can't be removed. Move those lessons first."
        confirmLabel="Remove"
        variant="danger"
        loading={remove.isPending}
        onConfirm={() =>
          removing &&
          remove.mutate(removing.id, {
            onSuccess: () => {
              toast.success(`${removing.name} removed.`);
              setRemoving(null);
            },
            onError: (e) => {
              toast.error(errorText(e));
              setRemoving(null);
            },
          })
        }
      />
    </Card>
  );
}
