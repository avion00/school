import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/DateInput";
import { DayPills } from "@/components/ui/DayPills";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { TimeSelect } from "@/components/ui/TimeSelect";
import { useToolWrite } from "@/hooks/parents/useParentTools";
import { useFormat } from "@/hooks/useFormat";
import { cn } from "@/lib/utils";
import { parentToolsService, ROLE_LABEL } from "@/services/parentToolsService";
import type { StaffAvailability, WeeklySlot } from "@/types/parents";

const DAYS = [
  { value: "0", label: "Sun" },
  { value: "1", label: "Mon" },
  { value: "2", label: "Tue" },
  { value: "3", label: "Wed" },
  { value: "4", label: "Thu" },
  { value: "5", label: "Fri" },
  { value: "6", label: "Sat" },
];

interface Range {
  from: string;
  to: string;
}

/** Weekly slots stored per day → one set of days + time ranges to edit (the common case). */
function toForm(s: StaffAvailability) {
  const days = [...new Set(s.weeklySlots.map((w) => String(w.weekday)))];
  const ranges: Range[] = [];
  for (const w of s.weeklySlots) if (!ranges.some((r) => r.from === w.from && r.to === w.to)) ranges.push({ from: w.from, to: w.to });
  return { days, ranges: ranges.length ? ranges : [{ from: "10:00", to: "12:00" }], blocked: [...s.blockedDates].sort(), max: String(s.maxPerDay) };
}

/** Who parents can book, when, and how many a day. */
export function AvailabilityPanel({ staff, today }: { staff: StaffAvailability[]; today: string }) {
  const format = useFormat();
  const [selected, setSelected] = useState(staff[0]?.staffId ?? "");
  const host = staff.find((s) => s.staffId === selected) ?? staff[0];
  const initial = useMemo(() => (host ? toForm(host) : null), [host]);
  const [days, setDays] = useState<string[]>([]);
  const [ranges, setRanges] = useState<Range[]>([]);
  const [blocked, setBlocked] = useState<string[]>([]);
  const [max, setMax] = useState("4");
  const [adding, setAdding] = useState(today);
  useEffect(() => {
    if (!initial) return;
    setDays(initial.days);
    setRanges(initial.ranges);
    setBlocked(initial.blocked);
    setMax(initial.max);
  }, [initial]);
  const save = useToolWrite(({ id, patch }: { id: string; patch: Parameters<typeof parentToolsService.saveAvailability>[1] }) => parentToolsService.saveAvailability(id, patch));
  if (!host || !initial) return null;

  const bad = ranges.some((r) => r.to <= r.from);
  const dirty = JSON.stringify({ days: [...days].sort(), ranges, blocked, max }) !== JSON.stringify({ ...initial, days: [...initial.days].sort() });

  const submit = () => {
    const weeklySlots: WeeklySlot[] = days.flatMap((d) => ranges.map((r) => ({ weekday: Number(d), from: r.from, to: r.to })));
    save.mutate(
      { id: host.staffId, patch: { weeklySlots, blockedDates: blocked, maxPerDay: Number(max) } },
      { onSuccess: () => toast.success(`Hours saved for ${host.name}.`), onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't save.") },
    );
  };

  return (
    <div className="grid gap-grid lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
      <Card title="People parents can book" bodyClassName="p-2">
        <ul className="space-y-0.5" role="listbox" aria-label="Staff">
          {staff.map((s) => (
            <li key={s.staffId} role="option" aria-selected={s.staffId === host.staffId}>
              <button
                type="button"
                onClick={() => setSelected(s.staffId)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-control px-3 py-2 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                  s.staffId === host.staffId ? "bg-primary-soft" : "hover:bg-surface-muted",
                )}
              >
                <PersonAvatar name={s.name} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-fg">{s.name}</span>
                  <span className="block truncate text-xs text-fg-muted">{ROLE_LABEL[s.role]} · {s.weeklySlots.length ? `${new Set(s.weeklySlots.map((w) => w.weekday)).size} days` : "No hours"}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <Card
        title={host.name}
        subtitle={`${ROLE_LABEL[host.role]} · ${host.slotMinutes}-minute appointments`}
        wrapHeader
        actions={
          <Button size="sm" shape="pill" disabled={!dirty || bad || !days.length || save.isPending} onClick={submit}>
            Save hours
          </Button>
        }
      >
        <div className="space-y-6">
          <FormField label="Days">
            <DayPills days={DAYS} value={days} onChange={setDays} label="Days parents can book" />
          </FormField>

          <FormField label="Hours" hint={bad ? undefined : "The same hours on each day chosen above."} error={bad ? "Each range must end after it starts." : undefined}>
            <div className="space-y-2">
              {ranges.map((r, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2">
                  <TimeSelect value={r.from} onChange={(v) => setRanges((cur) => cur.map((x, j) => (j === i ? { ...x, from: v } : x)))} from="07:00" to="17:30" step={15} aria-label={`Range ${i + 1} from`} className="w-36" />
                  <span className="text-sm text-fg-muted">to</span>
                  <TimeSelect value={r.to} onChange={(v) => setRanges((cur) => cur.map((x, j) => (j === i ? { ...x, to: v } : x)))} from="07:15" to="18:00" step={15} aria-label={`Range ${i + 1} to`} className="w-36" invalid={r.to <= r.from} />
                  {ranges.length > 1 && (
                    <Button size="icon" variant="ghost" shape="pill" aria-label={`Remove range ${i + 1}`} onClick={() => setRanges((cur) => cur.filter((_, j) => j !== i))}>
                      <Trash2 aria-hidden />
                    </Button>
                  )}
                </div>
              ))}
              <Button size="sm" variant="ghost" shape="pill" onClick={() => setRanges((cur) => [...cur, { from: "14:00", to: "15:00" }])}>
                <Plus aria-hidden />
                Add hours
              </Button>
            </div>
          </FormField>

          <FormField label="Most appointments a day" hint="Parents can't book once the day is full.">
            <Input type="number" min={1} max={30} value={max} onChange={(e) => setMax(e.target.value)} className="w-28" />
          </FormField>

          <FormField label="Days off" hint="Leave, trips and meetings — no bookings on these dates.">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <DatePicker value={adding} onChange={setAdding} min={today} label="Date to block" />
                <Button size="sm" variant="outline" shape="pill" disabled={blocked.includes(adding)} onClick={() => setBlocked((cur) => [...cur, adding].sort())}>
                  Block date
                </Button>
              </div>
              {blocked.length ? (
                <ul className="flex flex-wrap gap-2">
                  {blocked.map((d) => (
                    <li key={d} className="inline-flex items-center gap-1 rounded-pill bg-surface-muted py-1 pl-3 pr-1 text-xs font-medium text-fg">
                      {format.date(d, { style: "weekdayDate" })}
                      <button type="button" aria-label={`Unblock ${format.date(d)}`} onClick={() => setBlocked((cur) => cur.filter((x) => x !== d))} className="rounded-pill p-1 text-fg-muted hover:bg-surface hover:text-fg">
                        <X className="h-3 w-3" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-fg-muted">No days blocked.</p>
              )}
            </div>
          </FormField>
        </div>
      </Card>
    </div>
  );
}
