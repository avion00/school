/**
 * Timetable › Bell Schedule: add, remove or resize periods for each schedule
 * (Regular Day, Friday, Exam Day, Event Day, Winter Timing…), choose the days
 * each runs on, and mark special days. Every timetable, attendance and the
 * dashboard read these through `scheduleForDate` (lib/scheduler/bell).
 * URL: ?schedule=<id>
 */
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Archive, ArchiveRestore, CalendarClock, Copy, Plus, Save, Wand2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { useMay } from "@/components/access/useAccess";
import { ActionDialog } from "@/components/academics/shared";
import { PageHeader } from "@/components/layout/PageHeader";
import { DayPreview } from "@/components/timetable/bell/DayPreview";
import { PeriodsEditor } from "@/components/timetable/bell/PeriodsEditor";
import { renumber } from "@/components/timetable/bell/slots";
import { SpecialDaysCard } from "@/components/timetable/bell/SpecialDaysCard";
import { DAY_LONG, DAY_SHORT } from "@/components/timetable/meta";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DateInput } from "@/components/ui/DateInput";
import { DayPills } from "@/components/ui/DayPills";
import { ErrorState } from "@/components/ui/EmptyState";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { UnsavedChangesBar } from "@/components/ui/UnsavedChangesBar";
import { useArchiveBellSchedule, useBellSchedules, useCreateBellSchedule, useDuplicateBellSchedule, useRestoreBellSchedule, useSaveBellSchedule } from "@/hooks/timetable/useTimetable";
import { useFormat } from "@/hooks/useFormat";
import { useSchoolNow } from "@/hooks/useSchoolNow";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { useUrlState } from "@/hooks/useUrlState";
import { toMinutes } from "@/lib/attendance";
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { effectiveOn, type ScheduleImpact, validateSlots } from "@/lib/scheduler/bell";
import { SCHOOL_DAYS } from "@/lib/timetable/week";
import { cn } from "@/lib/utils";
import { timetableService } from "@/services/timetableService";
import type { BellSchedule, SchoolDay, ScheduleType } from "@/types/timetable";

const TYPE_LABEL: Record<ScheduleType, string> = { regular: "Regular", short: "Short day", exam: "Exam day", event: "Event day", seasonal: "Seasonal", custom: "Custom" };
const SPECIAL_ONLY: ScheduleType[] = ["exam", "event"];
const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't save. Please try again.");

/** A schedule as the editor shows it: saved-but-not-yet-started changes included, rows in order. */
const editable = (s: BellSchedule): BellSchedule => {
  const fwd = s.pending ? effectiveOn(s, s.pending.effectiveFrom) : s;
  return { ...structuredClone(fwd), pending: undefined, slots: [...fwd.slots].sort((a, b) => a.order - b.order) };
};
const same = (a: BellSchedule | null, b: BellSchedule | null) => JSON.stringify(a) === JSON.stringify(b);

export function BellSchedulePage() {
  const canEdit = useMay("timetable.edit");
  const query = useBellSchedules();
  const save = useSaveBellSchedule();
  const create = useCreateBellSchedule();
  const duplicate = useDuplicateBellSchedule();
  const archive = useArchiveBellSchedule();
  const restore = useRestoreBellSchedule();
  const navigate = useNavigate();
  const format = useFormat();
  const reduce = useReducedMotion();
  const now = useSchoolNow(30_000);
  const today = isoDay(now);
  const tomorrow = isoDay(shift(parseIsoDay(today), { days: 1 }));
  const [url, setUrl] = useUrlState({ schedule: "" });

  const all = useMemo(() => query.data ?? [], [query.data]);
  const active = all.filter((s) => s.status !== "archived");
  const archived = all.filter((s) => s.status === "archived");
  const source = all.find((s) => s.id === url.schedule) ?? active[0] ?? null;
  const base = useMemo(() => (source ? editable(source) : null), [source]);

  const [draft, setDraft] = useState<BellSchedule | null>(null);
  const [cascade, setCascade] = useState(true);
  const [from, setFrom] = useState(tomorrow);
  const [confirmSave, setConfirmSave] = useState<ScheduleImpact | null>(null);
  const [flag, setFlag] = useState<"flag" | "generate">("flag");
  const [removing, setRemoving] = useState<{ index: number; lessons: number } | null>(null);
  const [switchTo, setSwitchTo] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);

  // Load the chosen schedule (and reload after a save brings new data).
  useEffect(() => {
    setDraft(base ? structuredClone(base) : null);
  }, [base]);

  const dirty = Boolean(draft && base && !same(draft, base));
  const { blocker, allowNextNavigation } = useUnsavedChangesGuard(dirty);
  const problems = useMemo(() => (draft ? validateSlots(draft.slots) : []), [draft]);

  // "Changes never apply mid-day": today only before the first bell.
  const todaysFirstBell = useMemo(() => {
    const id = timetableService.scheduleOnDate(today).scheduleId;
    const s = all.find((x) => x.id === id);
    return s ? Math.min(...s.slots.map((x) => toMinutes(x.start))) : 0;
  }, [all, today]);
  const minFrom = now.getHours() * 60 + now.getMinutes() < todaysFirstBell ? today : tomorrow;
  const effectiveFrom = from < minFrom ? minFrom : from;

  const pick = (id: string) => {
    if (id === source?.id) return;
    if (dirty) setSwitchTo(id);
    else setUrl({ schedule: id }, { push: true });
  };

  const askSave = () => {
    if (!draft || problems.length) return;
    setFlag("flag");
    setConfirmSave(timetableService.bellImpact(draft));
  };
  const doSave = () => {
    if (!draft) return;
    save.mutate(
      { schedule: { ...draft, slots: renumber(draft.slots) }, effectiveFrom, flag: flag === "flag" },
      {
        onSuccess: (r) => {
          setConfirmSave(null);
          const when = r && r.effectiveFrom > today ? `from ${format.date(r.effectiveFrom, { style: "dayMonth" })}` : "from today";
          toast.success(`${draft.name} saved.`, { description: `New times apply ${when}. Teachers have been notified${r?.flagged ? ` · ${r.flagged} class timetables flagged for review` : ""}.` });
          if (flag === "generate") {
            allowNextNavigation();
            navigate("/timetable/generate");
          }
        },
        onError: (e) => toast.error(errorText(e)),
      },
    );
  };

  const askRemove = (index: number) => {
    if (!draft) return;
    const slot = draft.slots[index];
    const lessons = slot.type === "class" && base?.slots.some((s) => s.id === slot.id) ? timetableService.lessonsUsingSlot(slot.id) : 0;
    if (lessons) setRemoving({ index, lessons });
    else removeAt(index);
  };
  const removeAt = (index: number) => {
    if (!draft) return;
    const gap = toMinutes(draft.slots[index].end) - toMinutes(draft.slots[index].start);
    let next = draft.slots.filter((_, i) => i !== index);
    if (cascade) next = next.map((s, i) => (i >= index ? { ...s, start: fromMin(toMinutes(s.start) - gap), end: fromMin(toMinutes(s.end) - gap) } : s));
    setDraft({ ...draft, slots: renumber(next) });
  };

  const header = (
    <PageHeader
      size="display"
      breadcrumbs={[{ label: "Timetable", to: "/timetable" }, { label: "Bell Schedule" }]}
      title="Bell Schedule"
      description="Add, remove or resize periods — every timetable updates automatically."
      actions={
        canEdit ? (
          <>
            <IconButton
              icon={Copy}
              label="Duplicate this schedule"
              size="lg"
              variant="outline"
              className="h-11 w-11 rounded-pill shadow-card"
              disabled={!source || duplicate.isPending}
              onClick={() =>
                source &&
                duplicate.mutate(source.id, {
                  onSuccess: (copy) => {
                    toast.success(`${copy?.name ?? "Copy"} created.`);
                    if (copy) setUrl({ schedule: copy.id }, { push: true });
                  },
                  onError: (e) => toast.error(errorText(e)),
                })
              }
            />
            <Button size="lg" shape="pill" onClick={askSave} disabled={!dirty || problems.length > 0} loading={save.isPending}>
              <Save aria-hidden />
              Save Schedule
            </Button>
          </>
        ) : undefined
      }
    />
  );

  if (query.isError)
    return (
      <div className="space-y-6">
        {header}
        <ErrorState onRetry={() => void query.refetch()} />
      </div>
    );

  if (!query.data || !draft || !source)
    return (
      <div className="space-y-6">
        {header}
        <Skeleton className="h-11 w-[32rem] max-w-full rounded-pill" />
        <div className="grid gap-grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <Skeleton className="h-[34rem] rounded-card" />
          <Skeleton className="h-[34rem] rounded-card" />
        </div>
      </div>
    );

  const appliesToday = timetableService.scheduleOnDate(today).scheduleId === source.id;
  const takenBy = (d: SchoolDay) => active.find((s) => s.id !== draft.id && s.type !== "seasonal" && draft.type !== "seasonal" && s.appliesToDays.includes(d));
  const moved = draft.appliesToDays.map((d) => ({ d, other: takenBy(d) })).filter((x) => x.other);
  const inUse = timetableService.bellInUse(source.id);

  return (
    <div className="space-y-6 pb-24">
      {header}

      <div className="flex flex-wrap items-center gap-3">
        <div className="scrollbar-none max-w-full overflow-x-auto">
          <SegmentedControl ariaLabel="Schedule" variant="surface" size="md" value={source.id} onChange={pick} options={active.map((s) => ({ value: s.id, label: s.name }))} />
        </div>
        {canEdit && (
          <Button variant="outline" size="lg" shape="pill" className="shadow-card" onClick={() => setCreating(true)}>
            <Plus aria-hidden />
            New Schedule
          </Button>
        )}
        <span className="ml-auto flex items-center gap-2">
          {appliesToday && (
            <StatusChip tone="success" dot>
              Running today
            </StatusChip>
          )}
        </span>
      </div>

      {source.pending && (
        <Callout tone="info" title={`Saved changes start on ${format.date(source.pending.effectiveFrom)}`}>
          Until then the current times apply. You&apos;re editing the new version.
        </Callout>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={source.id} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0 }} transition={{ duration: DURATION.normal, ease: EASE_OUT }} className="space-y-grid">
          <div className="grid items-start gap-grid lg:grid-cols-[minmax(0,1fr)_19rem] 2xl:grid-cols-[minmax(0,1fr)_22rem]">
            <PeriodsEditor slots={draft.slots} onChange={(slots) => setDraft({ ...draft, slots })} problems={problems} cascade={cascade} onCascade={setCascade} onRemove={askRemove} readOnly={!canEdit} />
            <div className="lg:sticky lg:top-[calc(var(--topbar-height)+1rem)]">
              <DayPreview slots={draft.slots} appliesToday={appliesToday && !dirty} nowMinutes={now.getHours() * 60 + now.getMinutes()} />
            </div>
          </div>

          <div className="grid items-start gap-grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
            <Card title="When it's used" subtitle="Days, season and when changes start" bodyClassName="space-y-5">
              <FormField label="Name">
                <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} disabled={!canEdit} />
              </FormField>

              {SPECIAL_ONLY.includes(draft.type) ? (
                <div className="flex items-start gap-3 rounded-tile bg-surface-muted/60 p-3 text-sm">
                  <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-fg-muted" aria-hidden />
                  <p className="text-fg-muted">
                    Runs only on special days. {draft.type === "exam" ? "Publishing an exam routine adds its dates automatically." : "Events that change school timing add their dates automatically."} You can also set dates in Special Days.
                  </p>
                </div>
              ) : (
                <FormField label="Runs on" hint={draft.type === "seasonal" ? "Inside the season below, on these weekdays." : "A weekday runs one schedule."}>
                  <DayPills
                    label="Runs on"
                    days={SCHOOL_DAYS.map((d) => ({ value: String(d), label: DAY_SHORT[d] }))}
                    value={draft.appliesToDays.map(String)}
                    onChange={(v) => canEdit && setDraft({ ...draft, appliesToDays: v.map(Number).sort() as SchoolDay[] })}
                  />
                </FormField>
              )}
              {moved.length > 0 && (
                <p className="rounded-tile bg-warning-soft px-3 py-2.5 text-xs text-fg">
                  {moved.map((m) => `${DAY_LONG[m.d]} runs ${m.other?.name} now`).join(" · ")}. Saving moves {moved.length === 1 ? "it" : "them"} here.
                </p>
              )}

              {draft.type === "seasonal" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Season starts">
                    <DateInput value={draft.dateRange?.from ?? ""} onChange={(e) => setDraft({ ...draft, dateRange: { from: e.target.value, to: draft.dateRange?.to ?? e.target.value } })} disabled={!canEdit} />
                  </FormField>
                  <FormField label="Season ends">
                    <DateInput value={draft.dateRange?.to ?? ""} min={draft.dateRange?.from} onChange={(e) => setDraft({ ...draft, dateRange: { from: draft.dateRange?.from ?? e.target.value, to: e.target.value } })} disabled={!canEdit} />
                  </FormField>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Shift">
                  <PremiumSelect aria-label="Shift" value={draft.shift ?? "day"} onChange={(v) => setDraft({ ...draft, shift: v as BellSchedule["shift"] })} options={[{ value: "day", label: "Day shift" }, { value: "morning", label: "Morning shift" }]} disabled={!canEdit} />
                </FormField>
                <FormField label="Changes apply from" hint={minFrom === tomorrow ? "Never mid-day — the earliest is tomorrow." : "Today is fine before the first bell."}>
                  <DateInput value={effectiveFrom} min={minFrom} onChange={(e) => setFrom(e.target.value || tomorrow)} disabled={!canEdit} />
                </FormField>
              </div>

              {canEdit && (
                <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
                  <Button variant="ghost" size="sm" shape="pill" onClick={() => setConfirmArchive(true)} disabled={Boolean(inUse)} title={inUse ?? undefined}>
                    <Archive aria-hidden />
                    Archive
                  </Button>
                  {inUse && <span className="text-xs text-fg-muted">In use — {inUse.charAt(0).toLowerCase() + inUse.slice(1)}</span>}
                  {archived.length > 0 && (
                    <span className="ml-auto flex flex-wrap items-center gap-1.5 text-xs text-fg-muted">
                      Archived:
                      {archived.map((s) => (
                        <button key={s.id} type="button" onClick={() => restore.mutate(s.id, { onSuccess: () => toast.success(`${s.name} restored.`) })} className="inline-flex items-center gap-1 rounded-pill bg-surface-muted px-2 py-0.5 font-medium text-fg hover:text-primary">
                          <ArchiveRestore className="h-3 w-3" aria-hidden />
                          {s.name}
                        </button>
                      ))}
                    </span>
                  )}
                </div>
              )}
            </Card>

            <SpecialDaysCard schedules={all} today={today} canEdit={canEdit} />
          </div>
        </motion.div>
      </AnimatePresence>

      <UnsavedChangesBar visible={dirty} onDiscard={() => setDraft(base ? structuredClone(base) : null)} onSave={askSave} saving={save.isPending} saveLabel="Save Schedule" message={problems.length ? "Fix the highlighted rows to save" : `Unsaved changes to ${draft.name}`} />

      {/* Save: what it changes */}
      <ConfirmDialog open={Boolean(confirmSave)} onOpenChange={(o) => !o && setConfirmSave(null)} title={`Save ${draft.name}?`} confirmLabel="Save Schedule" loading={save.isPending} onConfirm={doSave}>
        {confirmSave && (
          <div className="space-y-4">
            <ul className="space-y-1.5 text-sm text-fg">
              <li>
                Affects <strong>{confirmSave.sectionsAffected}</strong> class {confirmSave.sectionsAffected === 1 ? "timetable" : "timetables"}
                {confirmSave.retimedSlots.length ? ` · ${confirmSave.retimedSlots.length} ${confirmSave.retimedSlots.length === 1 ? "period" : "periods"} retimed` : ""}
              </li>
              {confirmSave.lessonsInRemoved > 0 && (
                <li className="text-danger">
                  <strong>{confirmSave.lessonsInRemoved}</strong> lessons are in a removed period ({confirmSave.removedSlots.map((s) => s.name).join(", ")})
                </li>
              )}
              {confirmSave.addedSlots.length > 0 && <li>{confirmSave.addedSlots.length} new {confirmSave.addedSlots.length === 1 ? "period" : "periods"} start empty</li>}
              <li>
                Applies from <strong>{effectiveFrom === today ? "today" : format.date(effectiveFrom, { style: "date" })}</strong>
              </li>
            </ul>
            {(confirmSave.sectionsAffected > 0 || confirmSave.lessonsInRemoved > 0) && (
              <div className="space-y-2" role="radiogroup" aria-label="Affected lessons">
                {(
                  [
                    ["flag", "Flag timetables for review", "Classes show “Needs review” until their timetable is published again."],
                    ["generate", "Open the generator", "Rebuild the timetable for the new periods after saving."],
                  ] as const
                ).map(([v, title, hint]) => (
                  <button key={v} type="button" role="radio" aria-checked={flag === v} onClick={() => setFlag(v)} className={cn("flex w-full items-start gap-3 rounded-tile border px-3 py-2.5 text-left transition-colors duration-fast", flag === v ? "border-primary bg-primary-soft/50" : "border-border hover:bg-surface-muted/50")}>
                    <span className={cn("mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-pill border", flag === v ? "border-primary" : "border-border")}>{flag === v && <span className="h-2 w-2 rounded-pill bg-primary" />}</span>
                    <span>
                      <span className="flex items-center gap-1.5 text-sm font-medium text-fg">
                        {v === "generate" && <Wand2 className="h-3.5 w-3.5" aria-hidden />}
                        {title}
                      </span>
                      <span className="block text-xs text-fg-muted">{hint}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing ? draft.slots[removing.index]?.name : "period"}?`}
        description={removing ? `${removing.lessons} lessons are timetabled in it. They stay saved but won't show, and their classes are flagged for review when you save.` : undefined}
        confirmLabel="Remove period"
        variant="danger"
        onConfirm={() => {
          if (removing) removeAt(removing.index);
          setRemoving(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(switchTo)}
        onOpenChange={(o) => !o && setSwitchTo(null)}
        title="Discard your changes?"
        description={`Your changes to ${draft.name} haven't been saved.`}
        confirmLabel="Discard"
        variant="danger"
        onConfirm={() => {
          const id = switchTo;
          setSwitchTo(null);
          if (id) setUrl({ schedule: id }, { push: true });
        }}
      />

      <ConfirmDialog
        open={confirmArchive}
        onOpenChange={setConfirmArchive}
        title={`Archive ${source.name}?`}
        description="It stays in history and can be restored, but no date will use it."
        confirmLabel="Archive"
        variant="danger"
        loading={archive.isPending}
        onConfirm={() =>
          archive.mutate(source.id, {
            onSuccess: () => {
              setConfirmArchive(false);
              toast.success(`${source.name} archived.`);
              setUrl({ schedule: "" }, { push: true });
            },
            onError: (e) => toast.error(errorText(e)),
          })
        }
      />

      <ConfirmDialog open={blocker.state === "blocked"} onOpenChange={(o) => !o && blocker.reset?.()} title="Leave without saving?" description="Your bell schedule changes will be lost." confirmLabel="Leave" variant="danger" onConfirm={() => blocker.proceed?.()} />

      <NewScheduleDialog
        open={creating}
        onClose={() => setCreating(false)}
        schedules={active}
        busy={create.isPending}
        onCreate={(input) =>
          create.mutate(input, {
            onSuccess: (s) => {
              setCreating(false);
              toast.success(`${input.name} created.`, { description: "Set its days or special dates, then save." });
              if (s) setUrl({ schedule: s.id }, { push: true });
            },
            onError: (e) => toast.error(errorText(e)),
          })
        }
      />
    </div>
  );
}

const fromMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

function NewScheduleDialog({
  open,
  onClose,
  schedules,
  busy,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  schedules: BellSchedule[];
  busy: boolean;
  onCreate: (input: { name: string; type: ScheduleType; from: { kind: "template" | "duplicate" | "empty"; sourceId?: string } }) => void;
}) {
  const [name, setName] = useState("");
  const [type, setType] = useState<ScheduleType>("custom");
  const [kind, setKind] = useState<"template" | "duplicate" | "empty">("template");
  const [sourceId, setSourceId] = useState("");
  useEffect(() => {
    if (open) {
      setName("");
      setType("custom");
      setKind("template");
      setSourceId(schedules[0]?.id ?? "");
    }
  }, [open, schedules]);
  return (
    <ActionDialog open={open} onClose={onClose} title="New schedule" description="Start from a template, copy another schedule, or begin empty." confirm="Create" busy={busy} disabled={name.trim().length < 2} onConfirm={() => onCreate({ name: name.trim(), type, from: { kind, sourceId: kind === "duplicate" ? sourceId : undefined } })}>
      <div className="space-y-4">
        <FormField label="Name">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Half Day" autoFocus />
        </FormField>
        <FormField label="Type">
          <PremiumSelect aria-label="Type" value={type} onChange={(v) => setType(v as ScheduleType)} options={(["custom", "short", "seasonal", "exam", "event"] as ScheduleType[]).map((t) => ({ value: t, label: TYPE_LABEL[t] }))} />
        </FormField>
        <FormField label="Start from">
          <SegmentedControl
            ariaLabel="Start from"
            variant="surface"
            size="sm"
            value={kind}
            onChange={(v) => setKind(v as typeof kind)}
            options={[
              { value: "template", label: "Template" },
              { value: "duplicate", label: "Copy of…" },
              { value: "empty", label: "Empty" },
            ]}
          />
        </FormField>
        {kind === "duplicate" && (
          <FormField label="Copy">
            <PremiumSelect aria-label="Copy" value={sourceId} onChange={setSourceId} options={schedules.map((s) => ({ value: s.id, label: s.name }))} />
          </FormField>
        )}
      </div>
    </ActionDialog>
  );
}
