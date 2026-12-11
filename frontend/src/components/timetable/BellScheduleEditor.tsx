/**
 * Bell schedule editor (drawer): every row of a schedule — arrival / assembly,
 * periods, breaks, lunch — with start and end times, plus the weekdays it runs
 * on. Changing a time shifts the rows after it (optional) so the day stays in
 * sequence. Saves through `timetableService.saveBellSchedule`.
 */
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, Coffee, Plus, Trash2, Utensils } from "lucide-react";
import { toast } from "sonner";

import { DAY_SHORT } from "@/components/timetable/meta";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { TimeSelect } from "@/components/ui/TimeSelect";
import { useBellSchedules, useSaveBellSchedule } from "@/hooks/timetable/useTimetable";
import { formatTime, fromMinutes, toMinutes } from "@/lib/attendance";
import { SCHOOL_DAYS } from "@/lib/timetable/week";
import { cn } from "@/lib/utils";
import type { BellSchedule, SchoolDay, Slot, SlotType } from "@/types/timetable";

const TYPE_OPTIONS: { value: SlotType; label: string }[] = [
  { value: "class", label: "Period" },
  { value: "break", label: "Break" },
  { value: "lunch", label: "Lunch" },
  { value: "assembly", label: "Arrival / Assembly" },
];
const DEFAULT_NAME: Record<SlotType, string> = { class: "Period", break: "Short Break", lunch: "Lunch", assembly: "Assembly", zero: "Zero Period" };

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't save. Please try again.");
const minutes = (s: Pick<Slot, "start" | "end">) => toMinutes(s.end) - toMinutes(s.start);

/** Problems per row (index → message). */
function problemsOf(slots: Slot[]): Map<number, string> {
  const out = new Map<number, string>();
  slots.forEach((s, i) => {
    if (minutes(s) <= 0) out.set(i, "Ends before it starts");
    else if (i > 0 && toMinutes(s.start) < toMinutes(slots[i - 1].end)) out.set(i, `Overlaps ${slots[i - 1].name}`);
    else if (!s.name.trim()) out.set(i, "Give it a name");
  });
  return out;
}

/** Class periods get stable ids (p1…) so lessons stay put; names follow their order. */
function renumber(slots: Slot[]): Slot[] {
  let n = 0;
  return slots.map((s, i) => {
    if (s.type !== "class") return { ...s, order: i + 1 };
    n++;
    const auto = /^Period \d+$/.test(s.name) || s.name === DEFAULT_NAME.class;
    return { ...s, order: i + 1, name: auto ? `Period ${n}` : s.name };
  });
}

function nextClassId(slots: Slot[]): string {
  const used = new Set(slots.map((s) => s.id));
  let i = 1;
  while (used.has(`p${i}`)) i++;
  return `p${i}`;
}

export function BellScheduleEditor({ open, onOpenChange, scheduleId }: { open: boolean; onOpenChange: (open: boolean) => void; scheduleId?: string }) {
  const schedules = useBellSchedules();
  const save = useSaveBellSchedule();
  const [currentId, setCurrentId] = useState(scheduleId ?? "");
  const [draft, setDraft] = useState<BellSchedule | null>(null);
  const [cascade, setCascade] = useState(true);

  const source = useMemo(() => schedules.data?.find((s) => s.id === currentId) ?? schedules.data?.[0] ?? null, [schedules.data, currentId]);
  useEffect(() => {
    if (open) setCurrentId(scheduleId ?? "");
  }, [open, scheduleId]);
  useEffect(() => {
    if (open && source) setDraft({ ...structuredClone(source), slots: [...source.slots].sort((a, b) => a.order - b.order) });
  }, [open, source]);

  const slots = draft?.slots ?? [];
  const problems = problemsOf(slots);
  const dirty = Boolean(draft && source && JSON.stringify(draft) !== JSON.stringify({ ...source, slots: [...source.slots].sort((a, b) => a.order - b.order) }));
  const classCount = slots.filter((s) => s.type === "class").length;
  const removedPeriods = source ? source.slots.filter((s) => s.type === "class" && !slots.some((x) => x.id === s.id)) : [];

  const setSlots = (next: Slot[]) => draft && setDraft({ ...draft, slots: renumber(next) });
  const patch = (i: number, p: Partial<Slot>) => {
    const next = slots.map((s) => ({ ...s }));
    const before = next[i];
    const shiftBy = p.end !== undefined ? toMinutes(p.end) - toMinutes(before.end) : p.start !== undefined ? toMinutes(p.start) - toMinutes(before.start) : 0;
    // Moving the start keeps the length; moving the end changes it.
    if (p.start !== undefined) next[i] = { ...before, ...p, end: fromMinutes(toMinutes(before.end) + shiftBy) };
    else next[i] = { ...before, ...p };
    if (cascade && shiftBy) for (let j = i + 1; j < next.length; j++) next[j] = { ...next[j], start: fromMinutes(toMinutes(next[j].start) + shiftBy), end: fromMinutes(toMinutes(next[j].end) + shiftBy) };
    setSlots(next);
  };
  const add = (type: SlotType) => {
    const last = slots.at(-1);
    const start = last ? last.end : "09:00";
    const len = type === "class" ? 45 : type === "lunch" ? 30 : 15;
    const id = type === "class" ? nextClassId(slots) : `${type}-${Date.now().toString(36)}`;
    setSlots([...slots, { id, type, name: DEFAULT_NAME[type], start, end: fromMinutes(toMinutes(start) + len), order: slots.length + 1 }]);
  };
  const remove = (i: number) => {
    const next = slots.filter((_, j) => j !== i);
    // Close the gap when keeping the day in sequence.
    if (cascade) {
      const gap = minutes(slots[i]);
      for (let j = i; j < next.length; j++) next[j] = { ...next[j], start: fromMinutes(toMinutes(next[j].start) - gap), end: fromMinutes(toMinutes(next[j].end) - gap) };
    }
    setSlots(next);
  };
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= slots.length) return;
    const next = slots.map((s) => ({ ...s }));
    // Swap positions; times stay with the position so the day keeps its shape.
    const a = next[i];
    const b = next[j];
    next[i] = { ...b, start: a.start, end: fromMinutes(toMinutes(a.start) + minutes(b)) };
    next[j] = { ...a, start: next[i].end, end: fromMinutes(toMinutes(next[i].end) + minutes(a)) };
    setSlots(next);
  };
  const toggleDay = (d: SchoolDay) => draft && setDraft({ ...draft, appliesToDays: draft.appliesToDays.includes(d) ? draft.appliesToDays.filter((x) => x !== d) : [...draft.appliesToDays, d].sort() });

  const submit = () => {
    if (!draft || problems.size) return;
    save.mutate(draft, {
      onSuccess: () => {
        toast.success(`${draft.name} saved.`, { description: "Every timetable, attendance and the dashboard use the new times." });
        onOpenChange(false);
      },
      onError: (e) => toast.error(errorText(e)),
    });
  };

  const first = slots[0];
  const lastSlot = slots.at(-1);

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title="Edit bell schedule"
      description="Arrival, periods, breaks and lunch — the times every timetable uses."
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <span className="text-xs text-fg-muted">{problems.size ? `${problems.size} ${problems.size === 1 ? "row needs" : "rows need"} fixing` : dirty ? "Unsaved changes" : "No changes"}</span>
          <div className="flex gap-2">
            <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button shape="pill" onClick={submit} disabled={!dirty || problems.size > 0} loading={save.isPending}>
              Save times
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5 px-5 py-5">
        {!draft ? (
          <Skeleton className="h-96 w-full rounded-tile" />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-fg-muted">Schedule</span>
                <PremiumSelect aria-label="Schedule" value={draft.id} onChange={setCurrentId} options={(schedules.data ?? []).map((s) => ({ value: s.id, label: s.name }))} />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-fg-muted">Name</span>
                <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} aria-label="Schedule name" />
              </label>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-fg-muted">Runs on</span>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Runs on">
                {SCHOOL_DAYS.map((d) => {
                  const on = draft.appliesToDays.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleDay(d)}
                      className={cn("h-9 rounded-pill px-3.5 text-sm font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60", on ? "bg-primary text-primary-foreground" : "bg-surface-muted text-fg hover:bg-surface-muted/70")}
                    >
                      {DAY_SHORT[d]}
                    </button>
                  );
                })}
              </div>
              {draft.type !== "regular" && !draft.appliesToDays.length && <p className="text-xs text-fg-muted">Used only on special days you assign it to.</p>}
            </div>

            <div className="flex items-center justify-between gap-3 rounded-tile bg-surface-muted/60 px-4 py-3">
              <div className="text-sm">
                <p className="font-medium text-fg">
                  {first ? formatTime(first.start) : "—"} – {lastSlot ? formatTime(lastSlot.end) : "—"}
                </p>
                <p className="text-xs text-fg-muted">
                  {classCount} periods · {slots.length - classCount} breaks
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs text-fg-muted">
                Shift later rows
                <Switch checked={cascade} onCheckedChange={setCascade} aria-label="Shift later rows when a time changes" />
              </label>
            </div>

            <ol className="space-y-2">
              {slots.map((s, i) => {
                const problem = problems.get(i);
                return (
                  <li key={s.id} className={cn("rounded-tile border p-3", problem ? "border-danger/50 bg-danger-soft/30" : s.type === "class" ? "border-border bg-surface" : "border-border bg-hatch/40")}>
                    <div className="flex flex-wrap items-center gap-2">
                      <PremiumSelect
                        aria-label={`${s.name} type`}
                        className="w-40"
                        value={s.type}
                        onChange={(v) => {
                          const type = v as SlotType;
                          patch(i, { type, id: type === "class" ? (s.type === "class" ? s.id : nextClassId(slots)) : s.type === "class" ? `${type}-${Date.now().toString(36)}` : s.id, name: DEFAULT_NAME[type] });
                        }}
                        options={TYPE_OPTIONS}
                      />
                      <Input className="min-w-0 flex-1" value={s.name} onChange={(e) => patch(i, { name: e.target.value })} aria-label="Name" />
                      <div className="flex items-center gap-0.5">
                        <IconButton icon={ArrowUp} label="Move up" size="sm" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} />
                        <IconButton icon={ArrowDown} label="Move down" size="sm" variant="ghost" disabled={i === slots.length - 1} onClick={() => move(i, 1)} />
                        <IconButton icon={Trash2} label={`Remove ${s.name}`} size="sm" variant="ghost" onClick={() => remove(i)} />
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <TimeSelect aria-label={`${s.name} starts`} className="w-36" value={s.start} onChange={(v) => patch(i, { start: v })} from="05:00" to="20:00" />
                      <span className="text-fg-muted">–</span>
                      <TimeSelect aria-label={`${s.name} ends`} className="w-36" value={s.end} onChange={(v) => patch(i, { end: v })} from="05:00" to="20:00" invalid={Boolean(problem)} />
                      <span className="ml-auto text-xs tabular-nums text-fg-muted">{minutes(s) > 0 ? `${minutes(s)} min` : ""}</span>
                    </div>
                    {problem && (
                      <p className="mt-2 flex items-center gap-1.5 text-xs text-danger">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                        {problem}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>

            <div className="flex flex-wrap gap-2">
              <Button variant="outline" shape="pill" size="sm" onClick={() => add("class")}>
                <Plus aria-hidden />
                Period
              </Button>
              <Button variant="outline" shape="pill" size="sm" onClick={() => add("break")}>
                <Coffee aria-hidden />
                Break
              </Button>
              <Button variant="outline" shape="pill" size="sm" onClick={() => add("lunch")}>
                <Utensils aria-hidden />
                Lunch
              </Button>
            </div>

            {removedPeriods.length > 0 && (
              <p className="flex items-start gap-2 rounded-tile bg-warning-soft px-3 py-2.5 text-xs text-fg">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
                Lessons in {removedPeriods.map((s) => s.name).join(", ")} stay saved but won&apos;t show until a period with that slot comes back.
              </p>
            )}
          </>
        )}
      </div>
    </Drawer>
  );
}
