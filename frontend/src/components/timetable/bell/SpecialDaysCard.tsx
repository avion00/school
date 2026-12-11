/**
 * Bell Schedule › Special Days: a month where each special date shows the
 * schedule it runs on (exam day, event day…) and closed days are hatched.
 * Clicking a date sets its schedule, Regular, or Closed. Exam and event days
 * arrive automatically from Exams and Communication.
 */
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Settings2 } from "lucide-react";
import { toast } from "sonner";

import { ActionDialog } from "@/components/academics/shared";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { MonthCalendar, type DayTone } from "@/components/ui/MonthCalendar";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { StatusChip } from "@/components/ui/StatusChip";
import { useSetSpecialDay, useSpecialDays } from "@/hooks/timetable/useTimetable";
import { useFormat } from "@/hooks/useFormat";
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { holidaysInRange } from "@/services/holidayService";
import { timetableService } from "@/services/timetableService";
import type { BellSchedule, ScheduleType } from "@/types/timetable";

const TONE: Partial<Record<ScheduleType, DayTone>> = { exam: "warning", event: "info", short: "excused", custom: "present", seasonal: "success", regular: "success" };
const SOURCE: Record<string, string> = { exam: "Exam routine", event: "Event", holiday: "Holiday" };

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't save. Please try again.");

export function SpecialDaysCard({ schedules, today, canEdit }: { schedules: BellSchedule[]; today: string; canEdit: boolean }) {
  const format = useFormat();
  const [month, setMonth] = useState(today.slice(0, 7));
  const special = useSpecialDays(month);
  const set = useSetSpecialDay();
  const [picked, setPicked] = useState<string | null>(null);
  const [choice, setChoice] = useState("");
  const [reason, setReason] = useState("");
  const byId = useMemo(() => new Map(schedules.map((s) => [s.id, s])), [schedules]);

  const first = parseIsoDay(`${month}-01`);
  const last = isoDay(shift(parseIsoDay(`${addMonths(month, 1)}-01`), { days: -1 }));
  const holidays = useMemo(() => holidaysInRange(`${month}-01`, last).filter((h) => h.appliesTo !== "staff"), [month, last]);

  const days = useMemo(() => {
    const out: Record<string, { tone: DayTone; label: string }> = {};
    for (const h of holidays) for (let d = h.from; d <= (h.to) && d <= last; d = isoDay(shift(parseIsoDay(d), { days: 1 }))) if (d >= `${month}-01`) out[d] = { tone: "holiday", label: `Closed · ${h.name}` };
    for (const d of special.data ?? []) {
      if (out[d.date]) continue;
      if (d.scheduleId === "closed") out[d.date] = { tone: "holiday", label: `Closed${d.reason ? ` · ${d.reason}` : ""}` };
      else {
        const s = byId.get(d.scheduleId);
        out[d.date] = { tone: (s && TONE[s.type]) ?? "info", label: `${s?.name ?? "Special day"}${d.reason ? ` · ${d.reason}` : ""}` };
      }
    }
    return out;
  }, [special.data, holidays, byId, month, last]);

  const list = useMemo(
    () =>
      [
        ...(special.data ?? []).map((d) => ({ date: d.date, name: d.scheduleId === "closed" ? "Closed" : (byId.get(d.scheduleId)?.name ?? "Special day"), reason: d.reason, auto: d.source === "exam" || (!d.source && d.scheduleId === "bell-exam") ? "exam" : d.source === "event" || d.eventId ? "event" : null, closed: d.scheduleId === "closed" })),
        ...holidays.map((h) => ({ date: h.from, name: "Closed", reason: h.name, auto: "holiday", closed: true })),
      ].sort((a, b) => a.date.localeCompare(b.date)),
    [special.data, holidays, byId],
  );

  const open = (iso: string) => {
    if (!canEdit) return;
    const current = (special.data ?? []).find((d) => d.date === iso);
    setChoice(current ? current.scheduleId : "");
    setReason(current?.reason ?? "");
    setPicked(iso);
  };
  const holidayOnPicked = picked ? holidays.find((h) => picked >= (h.from) && picked <= (h.to)) : null;
  const pickedRow = picked ? (special.data ?? []).find((d) => d.date === picked) : null;
  const save = () => {
    if (!picked) return;
    set.mutate(
      { date: picked, day: choice ? { scheduleId: choice, reason: reason.trim() || (choice === "closed" ? "School closed" : (byId.get(choice)?.name ?? "")) } : null },
      {
        onSuccess: (r) => {
          toast.success(choice ? `${format.date(picked, { style: "dayMonth" })} updated.` : `${format.date(picked, { style: "dayMonth" })} runs on the usual schedule.`, r.dropped ? { description: `${r.dropped} adjustments for periods that no longer run were removed.` } : undefined);
          setPicked(null);
        },
        onError: (e) => toast.error(errorText(e)),
      },
    );
  };

  const step = (n: number) => setMonth(addMonths(month, n));
  const usable = schedules.filter((s) => s.status !== "archived");

  return (
    <Card
      title="Special Days"
      subtitle={canEdit ? "Click a date to change its schedule" : "Exam days, events and closures"}
      actions={
        <div className="flex items-center gap-1">
          <IconButton icon={ChevronLeft} label="Previous month" size="sm" variant="ghost" onClick={() => step(-1)} />
          <span className="min-w-[7.5rem] text-center text-sm font-medium text-fg">{format.date(`${month}-01`, { style: "monthYearLong" })}</span>
          <IconButton icon={ChevronRight} label="Next month" size="sm" variant="ghost" onClick={() => step(1)} />
        </div>
      }
      bodyClassName="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]"
    >
      <MonthCalendar
        month={first}
        days={days}
        today={today}
        compact
        onSelect={canEdit ? open : undefined}
        className="hidden sm:block"
        legend={[
          { tone: "warning", label: "Exam Day" },
          { tone: "info", label: "Event Day" },
          { tone: "present", label: "Other schedule" },
          { tone: "holiday", label: "Closed" },
        ]}
      />
      <div className="min-w-0">
        <p className="mb-2 text-xs font-medium uppercase tracking-wider text-fg-muted">This month</p>
        {list.length ? (
          <ul className="divide-y divide-border">
            {list.map((d) => (
              <li key={`${d.date}-${d.reason}`}>
                <button type="button" onClick={() => open(d.date)} disabled={!canEdit} className="flex w-full items-center gap-3 py-2.5 text-left">
                  <span className="w-12 shrink-0 text-center">
                    <span className="block text-2xs uppercase text-fg-muted">{format.date(d.date, { style: "weekday" })}</span>
                    <span className="block text-base font-semibold tabular text-fg">{format.date(d.date, { style: "day" })}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-fg">{d.name}</span>
                    {d.reason && <span className="block truncate text-xs text-fg-muted">{d.reason}</span>}
                  </span>
                  {d.auto && (
                    <StatusChip tone="neutral" size="sm" className="shrink-0 gap-1">
                      <Settings2 className="h-3 w-3" aria-hidden />
                      {SOURCE[d.auto] ?? "Auto"}
                    </StatusChip>
                  )}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-6 text-sm text-fg-muted">Every school day this month runs on its usual schedule.</p>
        )}
      </div>

      <ActionDialog
        open={Boolean(picked)}
        onClose={() => setPicked(null)}
        title={picked ? format.date(picked, { style: "date" }) : "Special day"}
        description={holidayOnPicked ? `${holidayOnPicked.name} is a holiday — change it in Communication › Holidays.` : pickedRow?.eventId || pickedRow?.source === "exam" ? `Set automatically from the ${pickedRow.source === "exam" ? "exam routine" : "school calendar"}. Changing it here overrides that.` : "Which bell schedule this date runs on."}
        confirm="Save"
        onConfirm={save}
        disabled={Boolean(holidayOnPicked)}
        busy={set.isPending}
      >
        <div className="space-y-4">
          <FormField label="Schedule">
            <PremiumSelect
              aria-label="Schedule"
              value={choice}
              onChange={setChoice}
              disabled={Boolean(holidayOnPicked)}
              options={[{ value: "", label: picked ? `Usual (${timetableService.scheduleOnDate(picked).closed ? "closed" : weekdayName(picked, schedules)})` : "Usual" }, ...usable.map((s) => ({ value: s.id, label: s.name })), { value: "closed", label: "Closed — no school" }]}
            />
          </FormField>
          {choice && (
            <FormField label="Reason" hint="Shown to teachers.">
              <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={choice === "closed" ? "Election holiday" : "Sports day"} />
            </FormField>
          )}
        </div>
      </ActionDialog>
    </Card>
  );
}

/** "2026-12" + n months. */
function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** The schedule a date would run on without a special day (for the "Usual" option). */
function weekdayName(date: string, schedules: BellSchedule[]): string {
  const r = timetableService.scheduleOnDate(date);
  return schedules.find((s) => s.id === r.scheduleId)?.name ?? "Regular Day";
}
