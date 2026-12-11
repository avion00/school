/** House forms: edit a house, auto-assign, assign the rest, award points. */
import { useEffect, useState } from "react";
import { X } from "lucide-react";

import { ActionDialog, PreviewList } from "@/components/academics/shared";
import { HOUSE_BG, report } from "@/components/academics/state";
import type { HouseBoard, HouseView } from "@/components/academics/HouseCards";
import { Button } from "@/components/ui/button";
import { ColorSwatchPicker } from "@/components/ui/ColorSwatchPicker";
import { DateInput } from "@/components/ui/DateInput";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { Skeleton } from "@/components/ui/skeleton";
import { useAcademicsWrite, useAcademicTeachers, useAutoHousePreview } from "@/hooks/academics";
import { useFormat } from "@/hooks/useFormat";
import { cn } from "@/lib/utils";
import { academicsHousesService, type HouseInput, type PointsInput } from "@/services/academicsLearningService";
import type { HouseColor } from "@/types/academics";

const COLOURS: HouseColor[] = ["series-1", "series-2", "series-3", "series-4", "series-5"];
const SWATCHES = COLOURS.map((c, i) => ({ id: c, label: `House colour ${i + 1}`, hex: `hsl(var(--color-house-${i + 1}))` }));

/** Chosen people as removable chips, and a search to add more. */
function PeoplePicker({ label, options, value, onChange }: { label: string; options: { id: string; name: string; hint?: string }[]; value: string[]; onChange: (ids: string[]) => void }) {
  const [q, setQ] = useState("");
  const text = q.trim().toLowerCase();
  const matches = text ? options.filter((o) => !value.includes(o.id) && o.name.toLowerCase().includes(text)).slice(0, 6) : [];
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-fg">{label}</legend>
      {value.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {value.map((id) => {
            const name = options.find((o) => o.id === id)?.name ?? id;
            return (
              <li key={id} className="inline-flex items-center gap-1 rounded-pill bg-surface-muted py-1 pl-2.5 pr-1 text-sm text-fg">
                {name}
                <button type="button" aria-label={`Remove ${name}`} onClick={() => onChange(value.filter((v) => v !== id))} className="rounded-pill p-0.5 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50">
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a name to add" aria-label={`Search to add to ${label}`} />
      {matches.length > 0 && (
        <ul className="mt-1 divide-y divide-border rounded-tile border border-border">
          {matches.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                className="flex w-full justify-between gap-3 px-3 py-1.5 text-left text-sm text-fg hover:bg-surface-muted"
                onClick={() => {
                  onChange([...value, o.id]);
                  setQ("");
                }}
              >
                {o.name}
                <span className="text-fg-muted">{o.hint}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}

export function HouseDrawer({ open, house, students, onClose }: { open: boolean; house: HouseView | null; students: HouseBoard["students"]; onClose: () => void }) {
  const blank = (): HouseInput => ({
    id: house?.id,
    name: house?.name ?? "",
    colorToken: house?.colorToken ?? "series-1",
    motto: house?.motto ?? "",
    houseMasterIds: house?.houseMasterIds ?? [],
    captainIds: house?.captainIds ?? [],
    viceCaptainIds: house?.viceCaptainIds ?? [],
  });
  const [form, setForm] = useState<HouseInput>(blank);
  useEffect(() => {
    if (open) setForm(blank());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, house?.id]);
  const teachers = useAcademicTeachers();
  const save = useAcademicsWrite(academicsHousesService.saveHouse);
  const set = (patch: Partial<HouseInput>) => setForm((f) => ({ ...f, ...patch }));
  const members = students.filter((s) => house && s.houseId === house.id).map((s) => ({ id: s.id, name: s.name, hint: s.section }));
  const submit = async () => {
    if ((await report(save.mutateAsync(form), `${form.name} saved`)) !== undefined) onClose();
  };
  return (
    <Drawer
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={house ? `Edit ${house.name}` : "Add house"}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={save.isPending || form.name.trim().length < 2}>
            Save house
          </Button>
        </div>
      }
    >
      <div className="space-y-4 p-5">
        <FormField label="Name" required>
          <Input value={form.name} onChange={(e) => set({ name: e.target.value })} />
        </FormField>
        <FormField label="Motto">
          <Input value={form.motto ?? ""} onChange={(e) => set({ motto: e.target.value })} />
        </FormField>
        <div>
          <p className="mb-1.5 text-sm font-medium text-fg">Colour</p>
          <ColorSwatchPicker swatches={SWATCHES} value={`hsl(var(--color-house-${COLOURS.indexOf(form.colorToken) + 1}))`} onChange={(hex) => set({ colorToken: SWATCHES.find((s) => s.hex === hex)!.id })} ariaLabel="House colour" />
        </div>
        <PeoplePicker label="House masters" options={(teachers.data ?? []).map((t) => ({ id: t.id, name: t.name }))} value={form.houseMasterIds} onChange={(houseMasterIds) => set({ houseMasterIds })} />
        {house ? (
          <>
            <PeoplePicker label="Captains" options={members} value={form.captainIds} onChange={(captainIds) => set({ captainIds })} />
            <PeoplePicker label="Vice-captains" options={members} value={form.viceCaptainIds} onChange={(viceCaptainIds) => set({ viceCaptainIds })} />
          </>
        ) : (
          <p className="text-sm text-fg-muted">Captains can be chosen once the house has members.</p>
        )}
      </div>
    </Drawer>
  );
}

export function AutoAssignDialog({ open, houses, onClose }: { open: boolean; houses: HouseView[]; onClose: () => void }) {
  const format = useFormat();
  const preview = useAutoHousePreview(open);
  const run = useAcademicsWrite(() => academicsHousesService.applyAutoAssign());
  const rows = preview.data ?? [];
  const submit = async () => {
    if ((await report(run.mutateAsync(undefined), (n) => `${format.number(n)} students assigned`)) !== undefined) onClose();
  };
  return (
    <ActionDialog open={open} onClose={onClose} title="Auto-assign students" description="Balanced by class and gender; brothers and sisters go to the same house. Students who already have a house stay in it." confirm="Assign" onConfirm={() => void submit()} disabled={!rows.length} busy={run.isPending}>
      {preview.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <>
          {rows.length > 0 && (
            <ul className="grid grid-cols-2 gap-2">
              {houses.map((h) => {
                const added = rows.filter((r) => r.houseId === h.id).length;
                return (
                  <li key={h.id} className="rounded-tile border border-border px-3 py-2 text-sm">
                    <span className="flex items-center gap-2 text-fg">
                      <span aria-hidden className={cn("h-2.5 w-2.5 rounded-pill", HOUSE_BG[h.colorToken])} />
                      {h.name}
                    </span>
                    <span className="tabular text-fg-muted">
                      {format.number(h.members)} → {format.number(h.members + added)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <PreviewList empty="Everyone already has a house." items={rows.slice(0, 40).map((r) => ({ id: r.studentId, content: <span className="flex justify-between gap-3"><span className="truncate">{r.name} ({r.section})</span><span className="text-fg-muted">{r.house}</span></span> }))} />
          {rows.length > 40 && <p className="text-xs text-fg-muted">And {format.number(rows.length - 40)} more.</p>}
        </>
      )}
    </ActionDialog>
  );
}

export function AssignDialog({ open, houses, unassigned, onClose }: { open: boolean; houses: HouseView[]; unassigned: HouseBoard["unassigned"]; onClose: () => void }) {
  const [chosen, setChosen] = useState<string[]>([]);
  const [houseId, setHouse] = useState("");
  useEffect(() => {
    setChosen([]);
    setHouse("");
  }, [open]);
  const run = useAcademicsWrite(() => academicsHousesService.assignHouse(chosen, houseId));
  const submit = async () => {
    if ((await report(run.mutateAsync(undefined), (n) => `${n} assigned`)) !== undefined) onClose();
  };
  return (
    <ActionDialog open={open} onClose={onClose} title="Assign students to a house" confirm="Assign" onConfirm={() => void submit()} disabled={!chosen.length || !houseId} busy={run.isPending}>
      <FormField label="House">
        <PremiumSelect value={houseId} onChange={setHouse} placeholder="Choose a house" options={houses.map((h) => ({ value: h.id, label: h.name }))} />
      </FormField>
      <label className="flex items-center gap-2 text-sm font-medium text-fg">
        <input type="checkbox" className="h-4 w-4 accent-primary" checked={chosen.length === unassigned.length && unassigned.length > 0} onChange={(e) => setChosen(e.target.checked ? unassigned.map((s) => s.id) : [])} />
        All {unassigned.length} without a house
      </label>
      <ul className="max-h-56 divide-y divide-border overflow-y-auto rounded-tile border border-border">
        {unassigned.map((s) => (
          <li key={s.id}>
            <label className="flex items-center gap-2 px-3 py-1.5 text-sm text-fg">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={chosen.includes(s.id)} onChange={(e) => setChosen((c) => (e.target.checked ? [...c, s.id] : c.filter((id) => id !== s.id)))} />
              <span className="flex-1">{s.name}</span>
              <span className="text-fg-muted">{s.section}</span>
            </label>
          </li>
        ))}
      </ul>
    </ActionDialog>
  );
}

export function AwardDialog({ open, houses, events, today, houseId, onClose }: { open: boolean; houses: HouseView[]; events: HouseBoard["events"]; today: string; /** Chosen up front when opened from a house. */ houseId?: string; onClose: () => void }) {
  const blank = (): PointsInput => ({ houseId: houseId ?? "", points: 0, reason: "", eventId: null, date: today });
  const [form, setForm] = useState<PointsInput>(blank);
  useEffect(() => {
    if (open) setForm(blank());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const run = useAcademicsWrite(academicsHousesService.awardPoints);
  const set = (patch: Partial<PointsInput>) => setForm((f) => ({ ...f, ...patch }));
  const submit = async () => {
    if ((await report(run.mutateAsync(form), "Points recorded")) !== undefined) onClose();
  };
  return (
    <ActionDialog open={open} onClose={onClose} title="Award points" description="Entries can't be edited later. To correct a mistake, add an entry with minus points." confirm="Record points" onConfirm={() => void submit()} disabled={!form.houseId || !form.points || form.reason.trim().length < 3} busy={run.isPending}>
      <FormField label="House" required>
        <PremiumSelect value={form.houseId} onChange={(houseId) => set({ houseId })} placeholder="Choose a house" options={houses.map((h) => ({ value: h.id, label: h.name }))} />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Points" required hint="Use a minus sign to take points away.">
          <Input type="number" min={-500} max={500} value={form.points || ""} onChange={(e) => set({ points: Math.trunc(Number(e.target.value)) })} />
        </FormField>
        <FormField label="Date">
          <DateInput value={form.date} max={today} onChange={(e) => set({ date: e.target.value })} />
        </FormField>
      </div>
      <FormField label="Reason" required>
        <Input value={form.reason} onChange={(e) => set({ reason: e.target.value })} placeholder="Such as: Relay, first place" />
      </FormField>
      <FormField label="Event">
        <PremiumSelect value={form.eventId ?? ""} onChange={(v) => set({ eventId: v || null })} options={[{ value: "", label: "Not linked to an event" }, ...events.map((e) => ({ value: e.id, label: e.title }))]} />
      </FormField>
    </ActionDialog>
  );
}
