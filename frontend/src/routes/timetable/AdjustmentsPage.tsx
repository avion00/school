import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, BellRing, CalendarClock, CalendarDays, CalendarX2, Check, CheckCheck, CheckCircle2, ChevronRight, ClipboardCheck, Clock, Plus, Repeat2, Send, Sparkles, Undo2, UserRoundCog, UserX, X } from "lucide-react";
import { toast } from "sonner";

import { useMay } from "@/components/access/useAccess";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { CalendarPopover } from "@/components/ui/CalendarPopover";
import { Card, CardMenu, type CardMenuItem } from "@/components/ui/card";
import { shortTeacher, slotTime } from "@/components/timetable/meta";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { PersonAvatar } from "@/components/ui/avatar";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip, type ChipTone } from "@/components/ui/StatusChip";
import {
  useAdjustments,
  useApproveAdjustment,
  useApproveAllAdjustments,
  useAssignAdjustment,
  useCreateAdjustment,
  useNotifyAdjustments,
  useRejectAdjustment,
  useRemindAdjustment,
  useRemoveAdjustment,
  useRooms,
  useSubstituteChoices,
  useSubstituteChoicesFor,
  useTimetableReference,
} from "@/hooks/timetable/useTimetable";
import { useFormat } from "@/hooks/useFormat";
import { useSchoolNow } from "@/hooks/useSchoolNow";
import { useUrlState } from "@/hooks/useUrlState";
import { toMinutes } from "@/lib/attendance";
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { schoolDayOf } from "@/lib/timetable/week";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { timetableService } from "@/services/timetableService";
import type { AdjustmentInput, AdjustmentType, AdjustmentView, AdjustmentsDay, Slot } from "@/types/timetable";

const TYPE: Record<AdjustmentType, { label: string; tone: ChipTone; dot: string }> = {
  substitution: { label: "Substitution", tone: "brand", dot: "bg-primary" },
  swap: { label: "Swap", tone: "violet", dot: "bg-accent-violet" },
  "room-change": { label: "Room change", tone: "info", dot: "bg-info" },
  cancelled: { label: "Cancelled", tone: "danger", dot: "bg-danger" },
  event: { label: "Event", tone: "orange", dot: "bg-accent-orange" },
  duty: { label: "Exam duty", tone: "neutral", dot: "bg-fg-muted" },
};

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

const classSlotsOf = (day: AdjustmentsDay) => [...day.schedule.slots].filter((s) => s.type === "class").sort((a, b) => a.order - b.order);

/** Lesson changes (substitutions, swaps, rooms, cancellations) — exam duties live in their own card. */
const changesOf = (day: AdjustmentsDay) => day.adjustments.filter((a) => a.type !== "duty");

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Why a teacher is away: "Sick leave" or "At a CDC training". */
function awayCause(day: AdjustmentsDay, teacherId: string | null): string | null {
  const l = day.onLeave.find((x) => x.teacher.id === teacherId);
  if (!l) return null;
  return l.note ?? `${capital(l.leaveType)} leave`;
}

/** The next school day after a date (skips Saturday). */
function nextSchoolDate(date: string): string {
  let d = shift(parseIsoDay(date), { days: 1 });
  while (schoolDayOf(d) === null) d = shift(d, { days: 1 });
  return isoDay(d);
}

/* ── KPIs ─────────────────────────────────────────────────────────────── */

function Kpis({ day, onFind }: { day: AdjustmentsDay; onFind: () => void }) {
  const live = changesOf(day).filter((a) => a.status !== "rejected");
  const auto = live.filter((a) => a.status === "auto" || (a.source === "auto" && a.status === "approved")).length;
  const pending = live.filter((a) => a.status === "pending").length;
  const open = live.filter((a) => a.status === "unassigned").length;
  const leaves = day.onLeave.length;
  return (
    <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
      <StaggerItem>
        <KpiCard highlighted label="Auto-arranged" value={auto} footer={<span className="text-body text-primary-foreground/80">{leaves ? `${leaves} ${leaves === 1 ? "teacher" : "teachers"} away today` : "Everyone is in"}</span>} />
      </StaggerItem>
      <StaggerItem>
        <KpiCard label="Needs Approval" value={pending} tone={pending ? "warning" : "default"} footer={<StatusChip tone={pending ? "warning" : "success"}>{pending ? "Waiting for you" : "Nothing waiting"}</StatusChip>} />
      </StaggerItem>
      <StaggerItem>
        <KpiCard
          label="Unassigned Periods"
          value={open}
          tone={open ? "danger" : "default"}
          footer={
            open ? (
              <Button size="xs" variant="outline" shape="pill" onClick={onFind}>
                <Sparkles aria-hidden />
                Find teacher
              </Button>
            ) : (
              <StatusChip tone="success">Every period covered</StatusChip>
            )
          }
        />
      </StaggerItem>
      <StaggerItem>
        <KpiCard label="Notifications Sent" value={day.notificationsSent} footer={<span className="text-body text-fg-muted">To teachers and classes</span>} />
      </StaggerItem>
    </div>
  );
}

/* ── One adjustment ───────────────────────────────────────────────────── */

function Suggest({ adjustment, onClose }: { adjustment: AdjustmentView; onClose: () => void }) {
  const choices = useSubstituteChoices(adjustment.id);
  const assign = useAssignAdjustment();
  if (choices.isPending) return <Skeleton className="h-12 w-full rounded-tile" />;
  const list = (choices.data ?? []).slice(0, 3);
  if (!list.length) return <p className="text-sm text-fg-muted">Nobody is free this period. Cancel it or swap it with another period.</p>;
  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1.5 text-xs font-medium text-ai">
        <Sparkles className="h-3.5 w-3.5" aria-hidden />
        Best free teachers
      </p>
      <div className="flex flex-wrap gap-2">
        {list.map((c, i) => (
          <button
            key={c.teacher.id}
            type="button"
            disabled={assign.isPending}
            onClick={() =>
              assign.mutate(
                { id: adjustment.id, teacherId: c.teacher.id },
                {
                  onSuccess: () => {
                    toast.success(`${c.teacher.name} will cover ${adjustment.section?.short ?? "the class"}.`, { description: "They've been notified." });
                    onClose();
                  },
                  onError: (e) => toast.error(errorText(e)),
                },
              )
            }
            className={cn(
              "flex items-center gap-2.5 rounded-pill border py-1 pl-1 pr-3.5 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
              i === 0 ? "border-ai/40 bg-ai-soft hover:bg-ai-soft/70" : "border-border bg-surface hover:bg-surface-muted",
            )}
          >
            <PersonAvatar name={c.teacher.name} src={c.teacher.photoUrl} size="sm" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-fg">{c.teacher.name}</span>
              <span className="block truncate text-2xs text-fg-muted">{c.reason}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Person({ t, muted, note, short }: { t: { name: string; photoUrl?: string | null }; muted?: boolean; note?: string; short?: boolean }) {
  return (
    <span title={t.name} className={cn("flex min-w-0 items-center gap-2.5", muted ? "text-fg-muted" : "text-fg")}>
      <PersonAvatar name={t.name} src={t.photoUrl} size="sm" className={cn(muted && "opacity-60 grayscale")} />
      <span className="min-w-0">
        <span className={cn("block truncate text-sm", muted ? "line-through decoration-fg-muted/50" : "font-medium")}>{short ? shortTeacher(t.name) : t.name}</span>
        {note && <span className="block truncate text-2xs text-fg-muted">{note}</span>}
      </span>
    </span>
  );
}

function AdjustmentRow({ a, day, canEdit, suggesting, onSuggest }: { a: AdjustmentView; day: AdjustmentsDay; canEdit: boolean; suggesting: boolean; onSuggest: (id: string | null) => void }) {
  const approve = useApproveAdjustment();
  const reject = useRejectAdjustment();
  const remove = useRemoveAdjustment();
  const remind = useRemindAdjustment();
  const t = TYPE[a.type];
  const rejected = a.status === "rejected";
  const duty = a.type === "duty";
  const cause = a.type === "substitution" ? awayCause(day, a.originalTeacherId) : null;
  const away = a.leaveId || cause?.endsWith("leave") ? "On leave" : a.type === "event" ? "At the event" : a.type === "cancelled" ? "Period cancelled" : "Away";
  const decide = (ok: boolean) =>
    (ok ? approve : reject).mutate(a.id, {
      onSuccess: () => toast.success(ok ? "Approved. Teachers have been told." : "Rejected. The usual lesson stays."),
      onError: (e) => toast.error(errorText(e)),
    });
  const LeadIcon = duty ? ClipboardCheck : a.type === "event" ? CalendarClock : CalendarX2;
  const title = a.subject?.name ?? (duty ? "Exam invigilation" : t.label);
  const sub = a.type === "room-change" && a.room ? `Moves to ${a.room.name}` : a.type === "substitution" ? (cause ?? a.reason) : a.reason || (a.room ? a.room.name : "");
  const menu: CardMenuItem[] = [
    ...(a.type === "substitution" && !rejected ? [{ label: a.newTeacher ? "Change teacher" : "Find a teacher", icon: UserRoundCog, onSelect: () => onSuggest(a.id) }] : []),
    ...((a.newTeacher ?? a.originalTeacher) && !rejected ? [{ label: `Remind ${shortTeacher((a.newTeacher ?? a.originalTeacher)!.name)}`, icon: BellRing, onSelect: () => remind.mutate(a.id, { onSuccess: (r) => toast.success(`Reminder sent to ${r.name}.`), onError: (e) => toast.error(errorText(e)) }) }] : []),
    {
      label: a.type === "swap" ? "Undo swap" : "Undo change",
      icon: Undo2,
      tone: "danger" as const,
      onSelect: () => remove.mutate(a.id, { onSuccess: () => toast.success("Change undone. The usual lesson runs.", { description: "Teachers have been told." }), onError: (e) => toast.error(errorText(e)) }),
    },
  ];

  const who = duty ? (
    a.newTeacher ? <Person t={a.newTeacher} note="Invigilator" /> : <span className="text-sm font-medium text-danger">Nobody yet</span>
  ) : a.type === "substitution" ? (
    <div className="flex min-w-0 items-center gap-3">
      {a.originalTeacher && <Person t={a.originalTeacher} muted note={away} short />}
      <ArrowRight className="h-4 w-4 shrink-0 text-fg-muted" aria-label="covered by" />
      {a.newTeacher ? <Person t={a.newTeacher} note="Covering" short /> : <span className="shrink-0 rounded-pill bg-danger-soft px-2.5 py-1 text-xs font-medium text-danger">Nobody yet</span>}
    </div>
  ) : a.originalTeacher ? (
    <Person t={a.originalTeacher} muted={a.type === "cancelled" || a.type === "event"} note={a.type === "cancelled" || a.type === "event" ? away : a.type === "room-change" ? "Same teacher, new room" : "Same teacher"} />
  ) : (
    <span className="text-sm text-fg-muted">—</span>
  );

  return (
    <li id={`adj-${a.id}`} className={cn("px-card py-3.5 transition-colors duration-fast hover:bg-surface-muted/30", rejected && "opacity-60")}>
      <div className="grid items-center gap-x-5 gap-y-3 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1.25fr)_auto]">
        <div className="flex min-w-0 items-center gap-3">
          {a.section ? (
            <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-tile text-sm font-semibold", a.status === "unassigned" ? "bg-danger-soft text-danger" : a.status === "pending" ? "bg-warning-soft text-warning" : "bg-surface-muted text-fg")}>{a.section.short}</span>
          ) : (
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-tile bg-surface-muted text-fg-muted">
              <LeadIcon className="h-4 w-4" aria-hidden />
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate font-medium text-fg">{title}</p>
            <p className="flex min-w-0 items-center gap-1.5 text-xs text-fg-muted" title={sub || undefined}>
              <span className={cn("h-1.5 w-1.5 shrink-0 rounded-pill", t.dot)} aria-hidden />
              <span className="shrink-0 font-medium text-fg">{t.label}</span>
              {sub && <span className="truncate">· {sub}</span>}
            </p>
          </div>
        </div>

        <div className="min-w-0">{who}</div>

        <div className="flex flex-wrap items-center gap-2 md:justify-end">
          {rejected ? (
            <StatusChip tone="neutral" size="sm">
              Rejected
            </StatusChip>
          ) : a.status === "auto" ? (
            <StatusChip tone="success" size="sm" className="gap-1">
              <Check className="h-3 w-3" aria-hidden />
              Auto
            </StatusChip>
          ) : a.status === "approved" ? (
            <StatusChip tone="success" size="sm" className="gap-1">
              <CheckCircle2 className="h-3 w-3" aria-hidden />
              Approved
            </StatusChip>
          ) : a.status === "pending" ? (
            canEdit ? (
              <>
                <Button size="xs" shape="pill" onClick={() => decide(true)} loading={approve.isPending}>
                  Approve
                </Button>
                <Button size="xs" variant="outline" shape="pill" onClick={() => decide(false)} disabled={reject.isPending}>
                  Reject
                </Button>
              </>
            ) : (
              <StatusChip tone="warning" size="sm">
                Pending
              </StatusChip>
            )
          ) : canEdit ? (
            <Button size="xs" variant={suggesting ? "outline" : "ai"} shape="pill" onClick={() => onSuggest(suggesting ? null : a.id)}>
              {suggesting ? <X aria-hidden /> : <Sparkles aria-hidden />}
              {suggesting ? "Close" : "Suggest"}
            </Button>
          ) : (
            <StatusChip tone="danger" size="sm">
              Unassigned
            </StatusChip>
          )}
          {canEdit && !duty && <CardMenu label={`More for ${a.section?.short ?? ""} ${title}`} items={menu} />}
        </div>
      </div>
      <AnimatePresence initial={false}>
        {suggesting && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: DURATION.normal, ease: EASE_OUT }} className="overflow-hidden">
            <div className="mt-3 rounded-tile bg-surface-muted/50 p-3">
              <Suggest adjustment={a} onClose={() => onSuggest(null)} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

function matchesShow(a: AdjustmentView, show: string) {
  if (!show || show === "all") return true;
  if (show === "action") return a.status === "pending" || a.status === "unassigned";
  return a.type === show;
}

function AdjustmentsList({ day, canEdit, suggesting, onSuggest, onNew, onDate, show, onShow }: { day: AdjustmentsDay; canEdit: boolean; suggesting: string | null; onSuggest: (id: string | null) => void; onNew: () => void; onDate: (iso: string) => void; show: string; onShow: (v: string) => void }) {
  const format = useFormat();
  const approveAll = useApproveAllAdjustments();
  const slots = classSlotsOf(day);
  const changes = changesOf(day);
  const live = changes.filter((a) => a.status !== "rejected");
  const visible = changes.filter((a) => matchesShow(a, show));
  const pending = live.filter((a) => a.status === "pending").length;
  const wholeDayEvent = day.events.find((e) => !e.eventGrades?.length && (e.eventSlotIds?.length ?? 0) >= slots.length);
  const examDay = day.schedule.type === "exam";
  const next = nextSchoolDate(day.date);
  const groups = slots.map((slot, i) => ({ slot, n: i + 1, items: visible.filter((a) => a.slotId === slot.id) })).filter((g) => g.items.length);
  const count = live.length;
  const action = live.filter((a) => a.status === "pending" || a.status === "unassigned").length;
  const types = (Object.keys(TYPE) as AdjustmentType[]).filter((t) => t !== "duty" && live.some((a) => a.type === t));
  const options = [
    { value: "all", label: "All", count },
    ...(action ? [{ value: "action", label: "Needs action", count: action }] : []),
    ...types.map((t) => ({ value: t, label: TYPE[t].label, count: live.filter((a) => a.type === t).length })),
  ];
  const current = options.some((o) => o.value === show) ? show : "all";
  return (
    <Card
      title="Adjustments"
      subtitle={count ? `${count} ${count === 1 ? "change" : "changes"} to the usual timetable` : "The usual timetable runs"}
      actions={
        canEdit && pending > 1 ? (
          <Button size="sm" variant="outline" shape="pill" loading={approveAll.isPending} onClick={() => approveAll.mutate(day.date, { onSuccess: (r) => toast.success(`${r.approved} changes approved.`, { description: "Teachers have been told." }), onError: (e) => toast.error(errorText(e)) })}>
            <CheckCheck aria-hidden />
            Approve all {pending}
          </Button>
        ) : undefined
      }
      bodyClassName="p-0"
    >
      {count > 0 && options.length > 2 && (
        <div className="scrollbar-none overflow-x-auto border-b border-border px-card pb-3">
          <SegmentedControl ariaLabel="Show" variant="surface" size="sm" countStyle="badge" value={current} onChange={onShow} options={options} />
        </div>
      )}
      {groups.length ? (
        <div className="divide-y divide-border">
          {groups.map((g) => (
            <section key={g.slot.id} aria-label={`Period ${g.n}`}>
              <div className="flex items-center gap-3 bg-surface-muted/40 px-card py-2">
                <span className="grid h-7 min-w-[2.25rem] place-items-center rounded-pill bg-primary-soft px-2 text-xs font-semibold text-primary">P{g.n}</span>
                <span className="text-xs font-medium text-fg-muted tabular">{slotTime(g.slot)}</span>
                <span className="ml-auto text-2xs text-fg-muted">
                  {g.items.length} {g.items.length === 1 ? "change" : "changes"}
                </span>
              </div>
              <ul className="divide-y divide-border">
                {g.items.map((a) => (
                  <AdjustmentRow key={a.id} a={a} day={day} canEdit={canEdit} suggesting={suggesting === a.id} onSuggest={onSuggest} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        show && show !== "all" && count ? (
          <EmptyState icon={CheckCircle2} title="Nothing here" description="No adjustments of this kind on this day." />
        ) : wholeDayEvent || examDay ? (
          <EmptyState
            icon={wholeDayEvent ? CalendarClock : ClipboardCheck}
            title={wholeDayEvent ? `${wholeDayEvent.reason} — no regular lessons` : "Exam day — no regular lessons"}
            description={wholeDayEvent ? "Every period is replaced by the event, so there is nothing to cover." : "Classes sit their papers. Invigilation duties are listed on the right."}
            action={
              <Button variant="outline" shape="pill" onClick={() => onDate(next)}>
                {format.date(next, { style: "weekday" })}, {format.date(next, { style: "dayMonth" })}
                <ChevronRight aria-hidden />
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={CheckCircle2}
            title="No changes this day"
            description="Approved teacher leave arranges cover here automatically."
            action={
              canEdit ? (
                <Button shape="pill" onClick={onNew}>
                  <Plus aria-hidden />
                  New Adjustment
                </Button>
              ) : undefined
            }
          />
        )
      )}
    </Card>
  );
}

/* ── Side cards ───────────────────────────────────────────────────────── */

function OnLeaveCard({ day }: { day: AdjustmentsDay }) {
  return (
    <Card title="Teachers Away" subtitle={day.onLeave.length ? `${day.onLeave.length} away · cover arranged here` : undefined} bodyClassName="space-y-3">
      {day.onLeave.length ? (
        day.onLeave.map((l) => {
          const done = l.total > 0 && l.covered === l.total;
          return (
            <div key={l.teacher.id} className="flex items-center gap-3">
              <PersonAvatar name={l.teacher.name} src={l.teacher.photoUrl} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-fg">{l.teacher.name}</p>
                <p className="truncate text-xs text-fg-muted">{l.note ?? `${capital(l.leaveType)} leave`}</p>
              </div>
              <StatusChip tone={done ? "success" : l.total ? "warning" : "neutral"} size="sm" className="gap-1">
                {done && <Check className="h-3 w-3" aria-hidden />}
                {l.total ? `${l.covered}/${l.total} covered` : "No lessons"}
              </StatusChip>
            </div>
          );
        })
      ) : (
        <p className="text-sm text-fg-muted">Everyone is in. Nobody needs cover.</p>
      )}
    </Card>
  );
}

function EventsCard({ day }: { day: AdjustmentsDay }) {
  const slots = classSlotsOf(day);
  const p = (id: string) => slots.findIndex((s) => s.id === id) + 1;
  return (
    <Card title="Events" bodyClassName="space-y-3">
      {day.events.length ? (
        day.events.map((e) => {
          const ps = (e.eventSlotIds ?? []).map(p).filter((n) => n > 0).sort((a, b) => a - b);
          const grades = e.eventGrades?.length ? `Class ${Math.min(...e.eventGrades)}${e.eventGrades.length > 1 ? `–${Math.max(...e.eventGrades)}` : ""}` : "every class";
          return (
            <div key={`${e.date}-${e.reason}`} className="flex items-start gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-tile bg-accent-orange-soft text-accent-orange">
                <CalendarClock className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="font-medium text-fg">{e.reason}</p>
                <p className="text-xs text-fg-muted">
                  {ps.length ? `P${ps[0]}${ps.length > 1 ? `–P${ps.at(-1)}` : ""} replaced for ${grades}` : `${day.schedule.name} bell schedule`}
                  {e.eventPlace ? ` · ${e.eventPlace}` : ""}
                </p>
              </div>
            </div>
          );
        })
      ) : (
        <p className="text-sm text-fg-muted">No events. Classes run on the {day.schedule.name.toLowerCase()} schedule.</p>
      )}
    </Card>
  );
}

function DutiesCard({ day }: { day: AdjustmentsDay }) {
  const [all, setAll] = useState(false);
  const duties = day.adjustments.filter((a) => a.type === "duty");
  if (!duties.length) return null;
  const sitting = classSlotsOf(day)[0];
  const shown = all ? duties : duties.slice(0, 6);
  return (
    <Card title="Exam Invigilation" subtitle={`${duties.length} ${duties.length === 1 ? "room" : "rooms"}${sitting ? ` · ${slotTime(sitting)}` : ""}`} bodyClassName="p-0">
      <ul className="divide-y divide-border/70">
        {shown.map((d) => (
          <li key={d.id} className="flex items-center gap-3 px-card py-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-tile bg-surface-muted text-fg-muted">
              <ClipboardCheck className="h-4 w-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-fg">{d.room?.name ?? d.reason.replace(/^Invigilation · /, "")}</span>
              <span className="block truncate text-2xs text-fg-muted">Invigilation</span>
            </span>
            {d.newTeacher ? (
              <span className="flex min-w-0 max-w-[55%] items-center gap-2" title={d.newTeacher.name}>
                <span className="truncate text-right text-sm text-fg">{shortTeacher(d.newTeacher.name)}</span>
                <PersonAvatar name={d.newTeacher.name} src={d.newTeacher.photoUrl} size="sm" />
              </span>
            ) : (
              <StatusChip tone="danger" size="sm">
                Nobody yet
              </StatusChip>
            )}
          </li>
        ))}
      </ul>
      {duties.length > 6 && (
        <div className="border-t border-border px-card py-2.5">
          <button type="button" onClick={() => setAll((v) => !v)} className="text-sm font-medium text-primary hover:underline">
            {all ? "Show fewer" : `Show all ${duties.length}`}
          </button>
        </div>
      )}
    </Card>
  );
}

/* ── Timeline ─────────────────────────────────────────────────────────── */

function Timeline({ day, now }: { day: AdjustmentsDay; now: Date | null }) {
  const slots = classSlotsOf(day);
  const reduce = useReducedMotion();
  if (!slots.length) return null;
  const start = toMinutes(slots[0].start);
  const end = toMinutes(slots.at(-1)?.end ?? slots[0].end);
  const span = Math.max(1, end - start);
  const nowMin = now ? now.getHours() * 60 + now.getMinutes() : null;
  const nowPct = nowMin !== null && nowMin >= start && nowMin <= end ? ((nowMin - start) / span) * 100 : null;
  const live = changesOf(day).filter((a) => a.status !== "rejected");
  if (!live.length) return null;
  const used = [...new Set(live.map((a) => a.type))];
  return (
    <Card title="Timeline" subtitle="Every change by period" actions={<div className="hidden flex-wrap gap-3 sm:flex">{used.map((t) => <span key={t} className="flex items-center gap-1.5 text-xs text-fg-muted"><span className={cn("h-2 w-2 rounded-pill", TYPE[t].dot)} aria-hidden />{TYPE[t].label}</span>)}</div>}>
      <div className="overflow-x-auto">
        <div className="relative min-w-[40rem] pb-1 pt-7">
          <div className="flex gap-1">
            {slots.map((s: Slot, i) => {
              const here = live.filter((a) => a.slotId === s.id);
              const w = ((toMinutes(s.end) - toMinutes(s.start)) / span) * 100;
              return (
                <div key={s.id} style={{ width: `${w}%` }} className={cn("relative h-16 rounded-tile border px-2 py-1.5", here.length ? "border-border bg-surface" : "border-transparent bg-surface-muted/60")}>
                  <p className="text-xs font-semibold text-fg">P{i + 1}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {here.map((a) => (
                      <a key={a.id} href={`#adj-${a.id}`} title={`${TYPE[a.type].label} · ${a.section?.short ?? ""} ${a.subject?.name ?? ""}`} className={cn("h-2.5 w-2.5 rounded-pill ring-2 ring-surface", TYPE[a.type].dot)}>
                        <span className="sr-only">{`${TYPE[a.type].label}, ${a.section?.short ?? ""} ${a.subject?.name ?? ""}`}</span>
                      </a>
                    ))}
                  </div>
                  {here.length > 0 && <p className="absolute bottom-1.5 right-2 text-2xs text-fg-muted">{here.length}</p>}
                </div>
              );
            })}
          </div>
          {nowPct !== null && (
            <motion.div initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} className="pointer-events-none absolute bottom-0 top-0 w-0.5 rounded-pill bg-danger" style={{ left: `${nowPct}%` }} aria-hidden>
              <span className="absolute -top-0.5 left-1/2 -translate-x-1/2 rounded-pill bg-danger px-1.5 py-0.5 text-2xs font-semibold text-danger-foreground">Now</span>
            </motion.div>
          )}
        </div>
      </div>
    </Card>
  );
}

/* ── New adjustment ───────────────────────────────────────────────────── */

function NewAdjustmentDrawer({ open, onOpenChange, date, day }: { open: boolean; onOpenChange: (o: boolean) => void; date: string; day: AdjustmentsDay }) {
  const reference = useTimetableReference();
  const rooms = useRooms();
  const create = useCreateAdjustment();
  const slots = classSlotsOf(day);
  const [type, setType] = useState<"substitution" | "swap" | "room-change" | "cancelled">("substitution");
  const [sectionId, setSectionId] = useState("");
  const [slotId, setSlotId] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [swapWith, setSwapWith] = useState("");
  const [roomId, setRoomId] = useState("");
  const [reason, setReason] = useState("");
  const sections = reference.data?.sections ?? [];
  const sec = sectionId || sections[0]?.id || "";
  const lessons = useMemo(() => (sec ? timetableService.lessonsOfDay(date, sec) : []), [date, sec]);
  const slot = lessons.some((l) => l.slotId === slotId) ? slotId : (lessons[0]?.slotId ?? "");
  const choices = useSubstituteChoicesFor(date, slot, sec);
  const pLabel = (id: string) => `P${slots.findIndex((s) => s.id === id) + 1}`;
  const lessonLabel = (l: (typeof lessons)[number]) => `${pLabel(l.slotId)} · ${l.subject}${l.teacher ? ` · ${l.teacher}` : ""}`;

  const input: AdjustmentInput = { date, slotId: slot, sectionId: sec, type, newTeacherId: type === "substitution" ? teacherId || null : undefined, swapWithSlotId: type === "swap" ? swapWith || undefined : undefined, roomId: type === "room-change" ? roomId || null : undefined, reason };
  const problem = slot && sec ? timetableService.checkAdjustment(input) : "This class has no lessons that day.";
  const incomplete = (type === "swap" && !swapWith) || (type === "room-change" && !roomId);

  const reset = () => {
    setTeacherId("");
    setSwapWith("");
    setRoomId("");
    setReason("");
  };
  const save = () =>
    create.mutate(input, {
      onSuccess: () => {
        toast.success("Adjustment saved.", { description: "Affected teachers have been notified." });
        reset();
        onOpenChange(false);
      },
      onError: (e) => toast.error(errorText(e)),
    });

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title="New Adjustment"
      description="Change one period today. Teachers hear about it straight away."
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button shape="pill" onClick={save} disabled={Boolean(problem) || incomplete} loading={create.isPending}>
            Save adjustment
          </Button>
        </div>
      }
    >
      <div className="space-y-5 px-5 py-5">
        <SegmentedControl
          options={[
            { value: "substitution", label: "Substitute", icon: UserX },
            { value: "swap", label: "Swap", icon: Repeat2 },
            { value: "room-change", label: "Room", icon: ArrowRight },
            { value: "cancelled", label: "Cancel", icon: CalendarX2 },
          ]}
          value={type}
          onChange={(v) => (setType(v), reset())}
          ariaLabel="Kind of change"
          variant="surface"
          size="sm"
        />
        <FormField label="Class">
          <PremiumSelect aria-label="Class" value={sec} onChange={(v) => (setSectionId(v), reset())} options={sections.map((s) => ({ value: s.id, label: s.short }))} />
        </FormField>
        <FormField label={type === "swap" ? "First period" : "Period"}>
          <PremiumSelect aria-label="Period" value={slot} onChange={(v) => (setSlotId(v), reset())} options={lessons.map((l) => ({ value: l.slotId, label: lessonLabel(l) }))} placeholder="No lessons that day" />
        </FormField>

        {type === "substitution" && (
          <FormField label="Covered by" hint="Best free teachers first. Leave empty to find someone later.">
            <PremiumSelect
              aria-label="Covered by"
              value={teacherId}
              onChange={setTeacherId}
              options={[{ value: "", label: "Nobody yet" }, ...(choices.data ?? []).map((c) => ({ value: c.teacher.id, label: `${c.teacher.name} · ${c.reason}` }))]}
            />
          </FormField>
        )}
        {type === "swap" && (
          <FormField label="Swap with">
            <PremiumSelect aria-label="Swap with" value={swapWith} onChange={setSwapWith} options={lessons.filter((l) => l.slotId !== slot).map((l) => ({ value: l.slotId, label: lessonLabel(l) }))} placeholder="Pick a period" />
          </FormField>
        )}
        {type === "room-change" && (
          <FormField label="Move to">
            <PremiumSelect aria-label="Move to" value={roomId} onChange={setRoomId} options={(rooms.data ?? []).filter((r) => r.id !== lessons.find((l) => l.slotId === slot)?.roomId).map((r) => ({ value: r.id, label: r.name }))} placeholder="Pick a room" />
          </FormField>
        )}
        <FormField label="Reason" hint="Optional. Shown to teachers.">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={type === "cancelled" ? "Class trip" : "Teacher at a workshop"} />
        </FormField>

        <div aria-live="polite">
          {problem && !incomplete ? (
            <p className="flex items-start gap-2 rounded-tile bg-danger-soft px-3 py-2.5 text-sm text-danger">
              <X className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {problem}
            </p>
          ) : !incomplete && slot ? (
            <p className="flex items-start gap-2 rounded-tile bg-success-soft px-3 py-2.5 text-sm text-success">
              <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              No clashes. Good to save.
            </p>
          ) : null}
        </div>
      </div>
    </Drawer>
  );
}

/* ── Page ─────────────────────────────────────────────────────────────── */

/** Timetable › Daily Adjustments: substitutions, swaps and room changes for a day. */
export function AdjustmentsPage() {
  const now = useSchoolNow(30_000);
  const today = isoDay(now);
  const [url, update] = useUrlState({ date: "", show: "" });
  const calendarRef = useRef<HTMLButtonElement>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const date = url.date || today;
  const query = useAdjustments(date);
  const notify = useNotifyAdjustments();
  const canEdit = useMay("timetable.edit");
  const format = useFormat();
  const [suggesting, setSuggesting] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const day = query.data;

  const findTeacher = () => {
    const first = day ? changesOf(day).find((a) => a.status === "unassigned") : undefined;
    if (!first) return;
    update({ show: "" });
    setSuggesting(first.id);
    document.getElementById(`adj-${first.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const isToday = date === today;
  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Timetable", to: "/timetable" }, { label: "Adjustments" }]}
        title={isToday ? "Today's Adjustments" : "Daily Adjustments"}
        description="Substitutions, swaps and room changes — arranged automatically, approved by you."
        actions={
          <>
            <IconButton ref={calendarRef} icon={CalendarDays} label="Choose a date" size="lg" variant="outline" className="h-11 w-11 rounded-pill shadow-card" aria-expanded={calendarOpen} onClick={() => setCalendarOpen((o) => !o)} />
            <CalendarPopover
              anchor={calendarRef}
              open={calendarOpen}
              onClose={() => setCalendarOpen(false)}
              value={date}
              label="Choose a date"
              onSelect={(iso) => {
                setCalendarOpen(false);
                update({ date: iso === today ? "" : iso, show: "" }, { push: true });
              }}
            />
            {canEdit && (
              <IconButton
                icon={Send}
                label="Notify all affected teachers"
                size="lg"
                variant="outline"
                className="h-11 w-11 rounded-pill shadow-card"
                disabled={!day || !changesOf(day).length || notify.isPending}
                onClick={() => notify.mutate(date, { onSuccess: (r) => toast.success(`${r.sent} notifications sent.`), onError: (e) => toast.error(errorText(e)) })}
              />
            )}
            {canEdit && (
              <Button size="lg" shape="pill" onClick={() => setAdding(true)} disabled={!day}>
                <Plus aria-hidden />
                New Adjustment
              </Button>
            )}
          </>
        }
      />

      {!isToday && (
        <button
          type="button"
          onClick={() => update({ date: "", show: "" }, { push: true })}
          title="Back to today"
          className="inline-flex h-11 items-center gap-2 rounded-pill border border-border bg-surface pl-4 pr-3 text-sm font-medium text-fg shadow-card transition-colors hover:text-primary"
        >
          {format.date(date, { style: "weekday" })}, {format.date(date, { style: "dayMonth" })}
          <X className="h-4 w-4 text-fg-muted" aria-hidden />
          <span className="sr-only">, back to today</span>
        </button>
      )}

      {query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : !day ? (
        query.isPending ? (
          <div className="space-y-grid">
            <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>
            <Skeleton className="h-96 w-full rounded-card" />
          </div>
        ) : (
          <Card>
            <EmptyState icon={Clock} title="No timetable for this day" description="Publish a timetable first, or pick a school day." />
          </Card>
        )
      ) : (
        <Stagger key={date} className="space-y-grid">
          <Kpis day={day} onFind={findTeacher} />
          <div className="grid gap-grid xl:grid-cols-[minmax(0,2.1fr)_minmax(0,1fr)]">
            <StaggerItem className="min-w-0">
              <AdjustmentsList
                day={day}
                canEdit={canEdit}
                suggesting={suggesting}
                onSuggest={setSuggesting}
                onNew={() => setAdding(true)}
                onDate={(iso) => update({ date: iso === today ? "" : iso, show: "" }, { push: true })}
                show={url.show}
                onShow={(v) => update({ show: v === "all" ? "" : v })}
              />
            </StaggerItem>
            <StaggerItem className="space-y-grid">
              <OnLeaveCard day={day} />
              <DutiesCard day={day} />
              <EventsCard day={day} />
            </StaggerItem>
          </div>
          <StaggerItem>
            <Timeline day={day} now={isToday ? now : null} />
          </StaggerItem>
        </Stagger>
      )}

      {day && <NewAdjustmentDrawer open={adding} onOpenChange={setAdding} date={date} day={day} />}
    </div>
  );
}
