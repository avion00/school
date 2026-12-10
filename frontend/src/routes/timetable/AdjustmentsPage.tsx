import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, BellRing, CalendarClock, CalendarX2, Check, CheckCircle2, ChevronLeft, ChevronRight, Clock, Plus, Repeat2, Send, Sparkles, UserX, Wand2, X } from "lucide-react";
import { toast } from "sonner";

import { useMay } from "@/components/access/useAccess";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
  useAssignAdjustment,
  useCreateAdjustment,
  useNotifyAdjustments,
  useRejectAdjustment,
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
import { DURATION, EASE_OUT } from "@/lib/motion";
import { schoolDayOf } from "@/lib/timetable/week";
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

/** Next / previous school day (skips Saturdays). */
function stepDay(date: string, dir: 1 | -1) {
  let d = shift(parseIsoDay(date), { days: dir });
  while (schoolDayOf(d) === null) d = shift(d, { days: dir });
  return isoDay(d);
}

const classSlotsOf = (day: AdjustmentsDay) => [...day.schedule.slots].filter((s) => s.type === "class").sort((a, b) => a.order - b.order);

/* ── KPIs ─────────────────────────────────────────────────────────────── */

function Kpis({ day, onFind }: { day: AdjustmentsDay; onFind: () => void }) {
  const live = day.adjustments.filter((a) => a.status !== "rejected");
  const auto = live.filter((a) => a.status === "auto").length;
  const pending = live.filter((a) => a.status === "pending").length;
  const open = live.filter((a) => a.status === "unassigned").length;
  const leaves = day.onLeave.length;
  return (
    <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
      <StaggerItem>
        <KpiCard highlighted label="Auto-arranged" icon={Wand2} value={auto} footer={<span className="text-body text-primary-foreground/80">{leaves ? `From ${leaves} approved ${leaves === 1 ? "leave" : "leaves"}` : "No leave today"}</span>} />
      </StaggerItem>
      <StaggerItem>
        <KpiCard label="Needs Approval" icon={CalendarClock} value={pending} tone={pending ? "warning" : "default"} footer={<StatusChip tone={pending ? "warning" : "success"}>{pending ? "Waiting for you" : "Nothing waiting"}</StatusChip>} />
      </StaggerItem>
      <StaggerItem>
        <KpiCard
          label="Unassigned Periods"
          icon={UserX}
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
        <KpiCard label="Notifications Sent" icon={BellRing} value={day.notificationsSent} footer={<span className="text-body text-fg-muted">To teachers and classes today</span>} />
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

function AdjustmentRow({ a, canEdit, suggesting, onSuggest }: { a: AdjustmentView; canEdit: boolean; suggesting: boolean; onSuggest: (id: string | null) => void }) {
  const approve = useApproveAdjustment();
  const reject = useRejectAdjustment();
  const t = TYPE[a.type];
  const rejected = a.status === "rejected";
  const replaced = a.type === "substitution" || a.type === "cancelled" || a.type === "event";
  const away = a.type === "substitution" ? (a.leaveId ? "On leave" : a.reason || "Away") : a.type === "event" ? "At event" : null;
  const decide = (ok: boolean) =>
    (ok ? approve : reject).mutate(a.id, {
      onSuccess: () => toast.success(ok ? "Approved. Teachers have been told." : "Rejected. The usual lesson stays."),
      onError: (e) => toast.error(errorText(e)),
    });

  return (
    <li id={`adj-${a.id}`} className={cn("space-y-3 px-card py-3.5", rejected && "opacity-60")}>
      <div className="grid items-center gap-x-4 gap-y-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_auto]">
        <div className="flex min-w-0 items-center gap-3">
          <StatusChip tone="neutral" size="sm" className="shrink-0 font-semibold">
            {a.section?.short ?? a.sectionId}
          </StatusChip>
          <div className="min-w-0">
            <p className="truncate font-medium text-fg">{a.subject?.name ?? a.subjectId}</p>
            <p className="truncate text-xs text-fg-muted">{a.room && a.type === "room-change" ? `Moves to ${a.room.name}` : a.reason}</p>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-2 text-sm">
          {a.originalTeacher ? (
            <span className={cn("flex min-w-0 items-center gap-2", replaced ? "text-fg-muted" : "text-fg")}>
              <PersonAvatar name={a.originalTeacher.name} src={a.originalTeacher.photoUrl} size="xs" className={cn(replaced && "opacity-60 grayscale")} />
              <span className="min-w-0">
                <span className={cn("block truncate", replaced && "line-through decoration-fg-muted/50")}>{a.originalTeacher.name}</span>
                {away && <span className="block text-2xs">{away}</span>}
              </span>
            </span>
          ) : null}
          {a.type === "substitution" && (
            <>
              <ArrowRight className="h-4 w-4 shrink-0 text-fg-muted" aria-label="covered by" />
              {a.newTeacher ? (
                <span className="flex min-w-0 items-center gap-2 font-medium text-fg">
                  <PersonAvatar name={a.newTeacher.name} src={a.newTeacher.photoUrl} size="xs" />
                  <span className="truncate">{a.newTeacher.name}</span>
                </span>
              ) : (
                <span className="font-medium text-danger">Nobody yet</span>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 md:justify-end">
        <StatusChip tone={t.tone} size="sm" className="shrink-0">
          {t.label}
        </StatusChip>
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
        </div>
      </div>
      <AnimatePresence initial={false}>
        {suggesting && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: DURATION.normal, ease: EASE_OUT }} className="overflow-hidden">
            <div className="rounded-tile bg-surface-muted/50 p-3">
              <Suggest adjustment={a} onClose={() => onSuggest(null)} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

function AdjustmentsList({ day, canEdit, suggesting, onSuggest, onNew }: { day: AdjustmentsDay; canEdit: boolean; suggesting: string | null; onSuggest: (id: string | null) => void; onNew: () => void }) {
  const format = useFormat();
  const slots = classSlotsOf(day);
  const groups = slots.map((slot, i) => ({ slot, n: i + 1, items: day.adjustments.filter((a) => a.slotId === slot.id) })).filter((g) => g.items.length);
  const count = day.adjustments.filter((a) => a.status !== "rejected").length;
  return (
    <Card title="Adjustments" subtitle={count ? `${count} ${count === 1 ? "change" : "changes"} to the usual timetable` : "The usual timetable runs"} bodyClassName="p-0">
      {groups.length ? (
        <div className="divide-y divide-border">
          {groups.map((g) => (
            <section key={g.slot.id} aria-label={`Period ${g.n}`}>
              <div className="flex items-center gap-3 bg-surface-muted/40 px-card py-2">
                <span className="grid h-7 min-w-[2.25rem] place-items-center rounded-pill bg-primary-soft px-2 text-xs font-semibold text-primary">P{g.n}</span>
                <span className="text-xs text-fg-muted">{format.timeRange(`1970-01-01T${g.slot.start}`, `1970-01-01T${g.slot.end}`)}</span>
              </div>
              <ul className="divide-y divide-border">
                {g.items.map((a) => (
                  <AdjustmentRow key={a.id} a={a} canEdit={canEdit} suggesting={suggesting === a.id} onSuggest={onSuggest} />
                ))}
              </ul>
            </section>
          ))}
        </div>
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
      )}
    </Card>
  );
}

/* ── Side cards ───────────────────────────────────────────────────────── */

function OnLeaveCard({ day }: { day: AdjustmentsDay }) {
  return (
    <Card title="Teachers on Leave Today" bodyClassName="space-y-3">
      {day.onLeave.length ? (
        day.onLeave.map((l) => {
          const done = l.total > 0 && l.covered === l.total;
          return (
            <div key={l.teacher.id} className="flex items-center gap-3">
              <PersonAvatar name={l.teacher.name} src={l.teacher.photoUrl} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-fg">{l.teacher.name}</p>
                <p className="truncate text-xs capitalize text-fg-muted">{l.leaveType} leave</p>
              </div>
              <StatusChip tone={done ? "success" : l.total ? "warning" : "neutral"} size="sm" className="gap-1">
                {done && <Check className="h-3 w-3" aria-hidden />}
                {l.total ? `${l.covered} of ${l.total} covered` : "No periods"}
              </StatusChip>
            </div>
          );
        })
      ) : (
        <p className="text-sm text-fg-muted">Nobody is on leave.</p>
      )}
    </Card>
  );
}

function EventsCard({ day }: { day: AdjustmentsDay }) {
  const slots = classSlotsOf(day);
  const p = (id: string) => slots.findIndex((s) => s.id === id) + 1;
  return (
    <Card title="Events Today" bodyClassName="space-y-3">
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
  const live = day.adjustments.filter((a) => a.status !== "rejected");
  const used = [...new Set(live.map((a) => a.type))];
  return (
    <Card title="Today's Timeline" subtitle="Every change by period" actions={<div className="hidden flex-wrap gap-3 sm:flex">{used.map((t) => <span key={t} className="flex items-center gap-1.5 text-xs text-fg-muted"><span className={cn("h-2 w-2 rounded-pill", TYPE[t].dot)} aria-hidden />{TYPE[t].label}</span>)}</div>}>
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
  const [url, update] = useUrlState({ date: "" });
  const date = url.date || today;
  const query = useAdjustments(date);
  const notify = useNotifyAdjustments();
  const canEdit = useMay("timetable.edit");
  const format = useFormat();
  const [suggesting, setSuggesting] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const day = query.data;

  const findTeacher = () => {
    const first = day?.adjustments.find((a) => a.status === "unassigned");
    if (!first) return;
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
            <div className="flex items-center gap-1 rounded-pill border border-border bg-surface p-1 shadow-card">
              <IconButton icon={ChevronLeft} label="Previous school day" size="sm" variant="ghost" onClick={() => update({ date: stepDay(date, -1) })} />
              <button type="button" onClick={() => update({ date: "" })} className="min-w-[8.5rem] rounded-pill px-2 text-sm font-medium text-fg hover:text-primary" title="Back to today">
                {format.date(date, { style: "weekday" })}, {format.date(date, { style: "dayMonth" })}
              </button>
              <IconButton icon={ChevronRight} label="Next school day" size="sm" variant="ghost" onClick={() => update({ date: stepDay(date, 1) })} />
            </div>
            {canEdit && (
              <Button
                variant="outline"
                size="lg"
                shape="pill"
                disabled={!day?.adjustments.length}
                loading={notify.isPending}
                onClick={() => notify.mutate(date, { onSuccess: (r) => toast.success(`${r.sent} notifications sent.`), onError: (e) => toast.error(errorText(e)) })}
              >
                <Send aria-hidden />
                Notify All
              </Button>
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
              <AdjustmentsList day={day} canEdit={canEdit} suggesting={suggesting} onSuggest={setSuggesting} onNew={() => setAdding(true)} />
            </StaggerItem>
            <StaggerItem className="space-y-grid">
              <OnLeaveCard day={day} />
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
