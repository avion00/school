/**
 * Timetable › Teacher Timetable › All Teachers: every teacher × the day's
 * periods. Busy cells show the class in the subject's colour, cover is
 * outlined, leave rows are greyed. A free cell assigns a substitution in the
 * same store Teachers › Leave & Substitution reads.
 */
import { useMemo, useState } from "react";
import { CalendarDays, Check, Clock, UserRound } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { FilterBar, SearchField } from "@/components/ui/FilterBar";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PersonAvatar } from "@/components/ui/avatar";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { DAY_LONG, DAY_SHORT, slotTime } from "@/components/timetable/meta";
import { useAdjustments, useAssignAdjustment, useTeachersFreeBusy } from "@/hooks/timetable/useTimetable";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { formatTime } from "@/lib/attendance";
import { subjectSurface } from "@/lib/timetable/subjectColors";
import { SCHOOL_DAYS } from "@/lib/timetable/week";
import { cn } from "@/lib/utils";
import type { FreeBusyRow, SchoolDay, Slot, TeacherInfo } from "@/types/timetable";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't do that. Please try again.");

interface Target {
  teacher: TeacherInfo;
  slot: Slot;
  period: number;
}

/* ── Assign substitution ──────────────────────────────────────────────── */

function AssignDrawer({ target, date, onClose }: { target: Target | null; date: string; onClose: () => void }) {
  const day = useAdjustments(date);
  const assign = useAssignAdjustment();
  const [pick, setPick] = useState("");
  const [reason, setReason] = useState("");
  const [notify, setNotify] = useState(true);
  const open = (day.data?.adjustments ?? []).filter((a) => a.status === "unassigned" && a.type === "substitution" && a.slotId === target?.slot.id);
  const chosen = open.find((a) => a.id === pick) ?? open[0] ?? null;

  const close = () => {
    setPick("");
    setReason("");
    setNotify(true);
    onClose();
  };
  const save = () => {
    if (!target || !chosen) return;
    assign.mutate(
      { id: chosen.id, teacherId: target.teacher.id, notify, reason },
      {
        onSuccess: () => {
          toast.success(`${target.teacher.name} covers ${chosen.section?.short ?? "the class"} in P${target.period}.`, { description: notify ? "They've been notified." : "Not notified." });
          close();
        },
        onError: (e) => toast.error(errorText(e)),
      },
    );
  };

  return (
    <Drawer
      open={Boolean(target)}
      onOpenChange={(o) => !o && close()}
      title="Assign substitution"
      description={target ? `${target.teacher.name} is free in P${target.period} (${slotTime(target.slot)}).` : undefined}
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button variant="outline" shape="pill" onClick={close}>
            Cancel
          </Button>
          <Button shape="pill" onClick={save} disabled={!chosen} loading={assign.isPending}>
            Assign
          </Button>
        </div>
      }
    >
      <div className="space-y-5 px-5 py-5">
        {target && (
          <div className="flex items-center gap-3 rounded-tile bg-surface-muted/60 p-3">
            <PersonAvatar name={target.teacher.name} src={target.teacher.photoUrl} size="md" />
            <div className="min-w-0">
              <p className="truncate font-medium text-fg">{target.teacher.name}</p>
              <p className="truncate text-xs text-fg-muted">{target.teacher.department}</p>
            </div>
          </div>
        )}
        {day.isPending ? (
          <Skeleton className="h-24 w-full rounded-tile" />
        ) : open.length ? (
          <>
            <FormField label="Class" hint="Only classes whose period is still uncovered.">
              <PremiumSelect
                aria-label="Class"
                value={chosen?.id ?? ""}
                onChange={setPick}
                options={open.map((a) => ({ value: a.id, label: `${a.section?.short ?? a.sectionId} · ${a.subject?.name ?? ""}${a.originalTeacher ? ` (${a.originalTeacher.name} away)` : ""}` }))}
              />
            </FormField>
            <FormField label="Subject">
              <Input value={chosen?.subject?.name ?? ""} readOnly />
            </FormField>
            <FormField label="Reason" hint="Optional. Shown in Leave & Substitution.">
              <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Covering for leave" />
            </FormField>
            <label className="flex items-center justify-between gap-3 rounded-tile border border-border px-4 py-3">
              <span>
                <span className="block font-medium text-fg">Notify {target ? target.teacher.name.split(" ").slice(-1)[0] : "the teacher"}</span>
                <span className="block text-xs text-fg-muted">An app notification right away.</span>
              </span>
              <Switch checked={notify} onCheckedChange={setNotify} aria-label="Notify the teacher" />
            </label>
          </>
        ) : (
          <EmptyState compact icon={Check} title="Every class is covered" description={`No class has an uncovered period in P${target?.period ?? ""} on this day.`} />
        )}
      </div>
    </Drawer>
  );
}

/* ── Grid ─────────────────────────────────────────────────────────────── */

function Cell({ cell, onFree, label }: { cell: FreeBusyRow["cells"][number]; onFree: (anchor: HTMLElement) => void; label: string }) {
  if (cell.state === "free")
    return (
      <button type="button" aria-label={`${label}: free. Assign a substitution`} onClick={(e) => onFree(e.currentTarget)} className="group grid h-full w-full place-items-center rounded-[0.5rem] text-2xs text-transparent transition-colors duration-fast hover:bg-primary-soft hover:text-primary focus-visible:bg-primary-soft focus-visible:text-primary focus-visible:outline-none">
        + Assign
      </button>
    );
  if (cell.state === "leave") return <span className="sr-only">{label}: on leave</span>;
  const cover = cell.state === "covering";
  const duty = cell.state === "duty";
  return (
    <span
      title={`${cell.sectionShort ?? ""} ${cell.subject ?? cell.label ?? ""}${cover ? " · substitute" : ""}`}
      aria-label={`${label}: ${duty ? (cell.label ?? "Duty") : `${cell.sectionShort} ${cell.subject}${cover ? ", substitute" : ""}`}`}
      className={cn(
        "flex h-full w-full items-center justify-center rounded-[0.5rem] text-xs font-semibold",
        duty ? "bg-surface-muted text-fg-muted" : subjectSurface(cell.colorIndex ?? 0),
        cover && "bg-surface ring-2 ring-inset ring-info [border-style:dashed]",
      )}
    >
      {duty ? "Duty" : cell.sectionShort}
    </span>
  );
}

export function AllTeachersView({
  date,
  weekDates,
  today,
  currentSlotId,
  onDayChange,
  onOpenTeacher,
}: {
  date: string;
  weekDates: string[];
  today: string;
  currentSlotId: string | null;
  onDayChange: (date: string) => void;
  onOpenTeacher: (teacherId: string) => void;
}) {
  const query = useTeachersFreeBusy(date);
  const phone = useMediaQuery("(max-width: 767px)");
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("");
  const [subject, setSubject] = useState("");
  const [freeIn, setFreeIn] = useState("");
  const [phoneSlot, setPhoneSlot] = useState("");
  const [target, setTarget] = useState<Target | null>(null);
  const data = query.data;
  const slots = data?.slots ?? [];

  const rows = useMemo(() => {
    const text = q.trim().toLowerCase();
    return (data?.rows ?? []).filter(
      (r) =>
        (!text || r.teacher.name.toLowerCase().includes(text) || r.subjects.some((s) => s.toLowerCase().includes(text))) &&
        (!dept || r.teacher.department === dept) &&
        (!subject || r.subjects.includes(subject)) &&
        (!freeIn || r.cells.find((c) => c.slotId === freeIn)?.state === "free"),
    );
  }, [data, q, dept, subject, freeIn]);

  const departments = [...new Set((data?.rows ?? []).map((r) => r.teacher.department))].sort();
  const subjects = [...new Set((data?.rows ?? []).flatMap((r) => r.subjects))].sort();
  const pLabel = (slotId: string) => `P${slots.findIndex((s) => s.id === slotId) + 1}`;
  const isToday = date === today;
  const live = isToday ? currentSlotId : null;
  const pickFree = (row: FreeBusyRow, slot: Slot) => setTarget({ teacher: row.teacher, slot, period: slots.findIndex((s) => s.id === slot.id) + 1 });

  const dayPills = (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Day">
      {SCHOOL_DAYS.map((d: SchoolDay) => {
        const on = weekDates[d] === date;
        return (
          <button
            key={d}
            type="button"
            aria-pressed={on}
            onClick={() => onDayChange(weekDates[d])}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-pill px-3.5 text-sm font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
              on ? "bg-primary text-primary-foreground" : "bg-surface text-fg shadow-card hover:bg-surface-muted",
            )}
          >
            {DAY_SHORT[d]}
            {weekDates[d] === today && <span className={cn("h-1.5 w-1.5 rounded-pill", on ? "bg-primary-foreground" : "bg-primary")} aria-label="today" />}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-grid">
      <Card className="space-y-4 p-card">
        {dayPills}
        <FilterBar
          leading={<SearchField value={q} onChange={setQ} placeholder="Search teachers or subjects…" label="Search teachers" className="w-full sm:w-64" />}
          filters={[
            { key: "dept", label: "Department", value: dept, onChange: setDept, options: departments.map((d) => ({ value: d, label: d })) },
            { key: "subject", label: "Subject", value: subject, onChange: setSubject, options: subjects.map((s) => ({ value: s, label: s })) },
            { key: "free", label: "Free in period", allLabel: "Any period", value: freeIn, onChange: setFreeIn, options: slots.map((s, i) => ({ value: s.id, label: `Free in P${i + 1} · ${formatTime(s.start)}` })) },
          ]}
          onClearAll={() => (setQ(""), setDept(""), setSubject(""), setFreeIn(""))}
        />
      </Card>

      <Card
        title={`${DAY_LONG[SCHOOL_DAYS.find((d) => weekDates[d] === date) ?? 0]}${isToday ? " · Today" : ""}`}
        subtitle={freeIn ? `${rows.length} teachers free in ${pLabel(freeIn)}` : `${rows.length} teachers · click a free period to assign cover`}
        bodyClassName="p-0"
      >
        {query.isError ? (
          <ErrorState onRetry={() => void query.refetch()} />
        ) : !data ? (
          <div className="p-card">
            <Skeleton className="h-96 w-full rounded-tile" />
          </div>
        ) : !rows.length ? (
          <EmptyState icon={UserRound} title="No teachers match" description="Clear a filter to see more." />
        ) : phone ? (
          <div className="space-y-3 p-4">
            <PremiumSelect aria-label="Period" value={phoneSlot || slots[0]?.id || ""} onChange={setPhoneSlot} options={slots.map((s, i) => ({ value: s.id, label: `P${i + 1} · ${slotTime(s)}` }))} />
            <ul className="divide-y divide-border rounded-tile border border-border">
              {rows.map((r) => {
                const slot = slots.find((s) => s.id === (phoneSlot || slots[0]?.id));
                const cell = r.cells.find((c) => c.slotId === slot?.id);
                if (!slot || !cell) return null;
                return (
                  <li key={r.teacher.id} className={cn("flex items-center gap-3 px-3 py-2.5", r.onLeave && "opacity-60")}>
                    <PersonAvatar name={r.teacher.name} src={r.teacher.photoUrl} size="sm" />
                    <button type="button" onClick={() => onOpenTeacher(r.teacher.id)} className="min-w-0 flex-1 text-left">
                      <span className="block truncate text-sm font-medium text-fg">{r.teacher.name}</span>
                      <span className="block truncate text-2xs text-fg-muted">{r.subjects.join(", ") || r.teacher.department}</span>
                    </button>
                    <div className="h-8 w-20 shrink-0">
                      {r.onLeave ? (
                        <StatusChip tone="neutral" size="sm">
                          On leave
                        </StatusChip>
                      ) : (
                        <Cell cell={cell} label={`${r.teacher.name}, ${pLabel(slot.id)}`} onFree={() => pickFree(r, slot)} />
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <div className="scrollbar-auto max-h-[calc(100dvh-var(--topbar-height)-6rem)] overflow-auto">
            <table className="w-full min-w-[48rem] border-separate border-spacing-0 text-sm">
              <caption className="sr-only">Teachers' periods on {date}</caption>
              <thead>
                <tr>
                  <th scope="col" className="sticky left-0 top-0 z-30 w-60 border-b border-border bg-surface px-4 py-3 text-left text-xs font-medium text-fg-muted">
                    Teacher
                  </th>
                  {slots.map((s, i) => (
                    <th key={s.id} scope="col" className={cn("sticky top-0 z-20 border-b border-border px-1 py-2 text-center", s.id === live ? "bg-primary-soft" : "bg-surface", s.id === freeIn && "bg-success-soft")}>
                      <span className={cn("block text-xs font-semibold", s.id === live ? "text-primary" : "text-fg")}>
                        P{i + 1}
                        {s.id === live && <span className="ml-1 text-2xs font-medium">· Now</span>}
                      </span>
                      <span className="block text-2xs font-normal text-fg-muted">{formatTime(s.start)}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.teacher.id} className={cn("group", r.onLeave && "bg-surface-muted/50")}>
                    <th scope="row" className={cn("sticky left-0 z-10 border-b border-border px-4 py-2 text-left font-normal", r.onLeave ? "bg-surface-muted" : "bg-surface group-hover:bg-surface-muted/40")}>
                      <button type="button" onClick={() => onOpenTeacher(r.teacher.id)} className="flex w-full min-w-0 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60" aria-label={`Open ${r.teacher.name}'s week`}>
                        <PersonAvatar name={r.teacher.name} src={r.teacher.photoUrl} size="sm" className={cn(r.onLeave && "grayscale")} />
                        <span className="min-w-0 flex-1">
                          <span className={cn("block truncate font-medium", r.onLeave ? "text-fg-muted" : "text-fg")}>{r.teacher.name}</span>
                          <span className="block truncate text-2xs text-fg-muted">{r.subjects.join(", ") || r.teacher.department}</span>
                        </span>
                        {r.onLeave && (
                          <StatusChip tone="neutral" size="sm" className="shrink-0">
                            On leave
                          </StatusChip>
                        )}
                      </button>
                    </th>
                    {r.onLeave ? (
                      <td colSpan={slots.length} className="border-b border-border p-1.5">
                        <div className="flex h-9 items-center justify-center rounded-[0.5rem] bg-hatch text-xs text-fg-muted">On leave all day</div>
                      </td>
                    ) : (
                      r.cells.map((c) => {
                        const slot = slots.find((s) => s.id === c.slotId);
                        return (
                          <td key={c.slotId} className={cn("h-12 border-b border-border p-1.5", c.slotId === live && "bg-primary-soft/40", c.slotId === freeIn && "bg-success-soft/40")}>
                            {slot && <Cell cell={c} label={`${r.teacher.name}, ${pLabel(c.slotId)}`} onFree={() => pickFree(r, slot)} />}
                          </td>
                        );
                      })
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && rows.length > 0 && !phone && (
          <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border px-card py-3 text-xs text-fg-muted" aria-label="Legend">
            <li className="flex items-center gap-1.5">
              <span className="h-3 w-5 rounded-sm bg-primary-soft" aria-hidden />
              Teaching (class shown)
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-3 w-5 rounded-sm border-2 border-dashed border-info" aria-hidden />
              Substitute
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-3 w-5 rounded-sm border border-border" aria-hidden />
              Free
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-3 w-5 rounded-sm bg-hatch" aria-hidden />
              On leave
            </li>
            {isToday && live && (
              <li className="flex items-center gap-1.5">
                <Clock className="h-3 w-3 text-primary" aria-hidden />
                Current period
              </li>
            )}
            <li className="ml-auto flex items-center gap-1.5">
              <CalendarDays className="h-3 w-3" aria-hidden />
              {date}
            </li>
          </ul>
        )}
      </Card>

      <AssignDrawer target={target} date={date} onClose={() => setTarget(null)} />
    </div>
  );
}
