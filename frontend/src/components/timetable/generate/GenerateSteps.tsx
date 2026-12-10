/**
 * Timetable › Generate: the wizard's steps, the live run and the result.
 * The page owns the config and the generator; these only render and report.
 */
import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BellRing,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Clock,
  DoorOpen,
  FlaskConical,
  Layers,
  Minus,
  Repeat,
  Sun,
  Timer,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";

import { RingChart } from "@/components/charts/RingChart";
import { DAY_LONG, DAY_SHORT, slotShort } from "@/components/timetable/meta";
import { TimetableGrid } from "@/components/timetable/TimetableGrid";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DayPills } from "@/components/ui/DayPills";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { ThresholdSlider } from "@/components/ui/ThresholdSlider";
import { useFormat } from "@/hooks/useFormat";
import { LEVEL_GROUPS, levelGroupOf } from "@/lib/academics/levels";
import { formatTime } from "@/lib/attendance";
import { DURATION, EASE_OUT } from "@/lib/motion";
import type { SchedulerContext } from "@/lib/scheduler/context";
import type { Readiness } from "@/lib/timetable/readiness";
import { cn } from "@/lib/utils";
import type { BellSchedule, GenerationConfig, GenerationResult, Lesson, LessonView, SchoolDay, TimetableMetrics, TimetableReference } from "@/types/timetable";

type Patch = (patch: Partial<GenerationConfig>) => void;

const pill = (on: boolean) =>
  cn(
    "inline-flex h-9 items-center gap-1.5 rounded-pill border px-3.5 text-sm font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
    on ? "border-primary bg-primary-soft text-primary" : "border-border bg-surface text-fg hover:bg-surface-muted",
  );

/* ── ① Scope ─────────────────────────────────────────────────────────── */

export function ScopeStep({ reference, config, onChange }: { reference: TimetableReference; config: GenerationConfig; onChange: Patch }) {
  const all = reference.sections.map((s) => s.id);
  const picked = new Set(config.sectionIds.length ? config.sectionIds : all);
  const set = (ids: Iterable<string>) => {
    const next = [...new Set(ids)];
    onChange({ sectionIds: next.length === all.length ? [] : next });
  };
  const groups = LEVEL_GROUPS.map((g) => ({ ...g, sections: reference.sections.filter((s) => levelGroupOf(s.grade) === g.id) })).filter((g) => g.sections.length);
  const toggleGroup = (ids: string[]) => {
    const on = ids.every((id) => picked.has(id));
    set(on ? [...picked].filter((id) => !ids.includes(id)) : [...picked, ...ids]);
  };

  return (
    <div className="space-y-6">
      <section aria-labelledby="scope-classes" className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <h3 id="scope-classes" className="text-base font-semibold text-fg">
              Classes to build
            </h3>
            <p className="text-sm text-fg-muted">
              {picked.size === all.length ? "Every class" : `${picked.size} of ${all.length} classes`} · the others keep their current timetable.
            </p>
          </div>
          <Button variant="outline" size="sm" shape="pill" onClick={() => set(picked.size === all.length ? [] : all)} disabled={!all.length}>
            {picked.size === all.length ? "Clear all" : "Select all"}
          </Button>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Select by level">
          {groups.map((g) => {
            const ids = g.sections.map((s) => s.id);
            const on = ids.every((id) => picked.has(id));
            return (
              <button key={g.id} type="button" aria-pressed={on} onClick={() => toggleGroup(ids)} className={pill(on)}>
                {on && <Check className="h-3.5 w-3.5" aria-hidden />}
                {g.label}
              </button>
            );
          })}
        </div>
        <div className="space-y-4 rounded-tile border border-border p-4">
          {groups.map((g) => (
            <div key={g.id} className="space-y-2">
              <p className="text-2xs font-semibold uppercase tracking-wider text-fg-muted">{g.label}</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label={g.label}>
                {g.sections.map((s) => {
                  const on = picked.has(s.id);
                  return (
                    <button key={s.id} type="button" aria-pressed={on} onClick={() => set(on ? [...picked].filter((x) => x !== s.id) : [...picked, s.id])} className={pill(on)}>
                      {on && <Check className="h-3.5 w-3.5" aria-hidden />}
                      {s.short}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="scope-start" className="space-y-3">
        <h3 id="scope-start" className="text-base font-semibold text-fg">
          Start from
        </h3>
        <SegmentedControl
          options={[
            { value: "empty", label: "A clean slate" },
            { value: "current", label: "The published timetable" },
          ]}
          value={config.startFrom ?? "empty"}
          onChange={(v) => onChange({ startFrom: v })}
          ariaLabel="Start from"
          variant="surface"
        />
        <p className="text-sm text-fg-muted">
          {config.startFrom === "current" ? "Lessons stay where they are when they can, so teachers see fewer changes." : "Every lesson is placed afresh for the best result."}
        </p>
      </section>

      <div className="rounded-tile border border-border">
        <RuleToggleRow
          title="Keep locked lessons"
          description="Lessons you locked in the class timetable stay exactly where they are."
          checked={config.keepLocked}
          onCheckedChange={(keepLocked) => onChange({ keepLocked })}
          className="px-4"
        />
      </div>
    </div>
  );
}

/* ── ② Periods & days ────────────────────────────────────────────────── */

export function PeriodsStep({ schedules, ctx, config, onChange }: { schedules: BellSchedule[]; ctx: SchedulerContext; config: GenerationConfig; onChange: Patch }) {
  const format = useFormat();
  const days = ctx.days.map((d) => ({ value: String(d), label: DAY_SHORT[d] }));
  const used = schedules.filter((s) => s.appliesToDays.length);
  const periods = config.days.reduce<number>((n, d) => n + (ctx.slotsByDay[d]?.length ?? 0), 0);
  return (
    <div className="space-y-6">
      <section aria-labelledby="days" className="space-y-3">
        <div>
          <h3 id="days" className="text-base font-semibold text-fg">
            Teaching days
          </h3>
          <p className="text-sm text-fg-muted">
            {format.number(periods)} class periods a week on the days picked.
          </p>
        </div>
        <DayPills label="Teaching days" days={days} value={config.days.map(String)} onChange={(v) => onChange({ days: ctx.days.filter((d) => v.includes(String(d))) })} />
      </section>

      <section aria-labelledby="bells" className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1">
            <h3 id="bells" className="text-base font-semibold text-fg">
              Bell schedule
            </h3>
            <p className="text-sm text-fg-muted">The generator uses these periods. Change times in the Bell Schedule.</p>
          </div>
          <Button variant="outline" size="sm" shape="pill" asChild>
            <Link to="/timetable/bell-schedule">
              <BellRing aria-hidden />
              Edit in Bell Schedule
            </Link>
          </Button>
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          {used.map((s) => {
            const classSlots = [...s.slots].filter((x) => x.type === "class").sort((a, b) => a.order - b.order);
            const first = classSlots[0];
            const last = classSlots.at(-1);
            return (
              <div key={s.id} className="rounded-tile border border-border p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-fg">{s.name}</p>
                    <p className="text-sm text-fg-muted">{s.appliesToDays.map((d) => DAY_LONG[d]).join(", ")}</p>
                  </div>
                  <StatusChip tone="neutral" size="sm">
                    {classSlots.length} periods
                  </StatusChip>
                </div>
                {first && last && (
                  <p className="mt-3 flex items-center gap-1.5 text-sm text-fg">
                    <Clock className="h-4 w-4 text-fg-muted" aria-hidden />
                    {formatTime(first.start)} – {formatTime(last.end)}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Periods">
                  {[...s.slots]
                    .sort((a, b) => a.order - b.order)
                    .map((slot) => (
                      <span
                        key={slot.id}
                        title={`${slot.name} · ${formatTime(slot.start)} – ${formatTime(slot.end)}`}
                        className={cn("rounded-[0.375rem] px-1.5 py-0.5 text-2xs font-medium", slot.type === "class" ? "bg-primary-soft text-primary" : "bg-surface-muted text-fg-muted")}
                      >
                        {slot.type === "class" ? slotShort(slot, classSlots) : slot.name}
                      </span>
                    ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/* ── ③ Subjects & teachers ───────────────────────────────────────────── */

export function ReadinessStep({ readiness }: { readiness: Readiness }) {
  const format = useFormat();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <StatusChip tone={readiness.missing ? "warning" : "success"} dot>
          {readiness.missing ? `${readiness.missing} ${readiness.missing === 1 ? "subject has" : "subjects have"} no teacher` : "Every subject has a teacher"}
        </StatusChip>
        <StatusChip tone={readiness.overLimit.length ? "warning" : "success"} dot>
          {readiness.overLimit.length ? `${readiness.overLimit.length} ${readiness.overLimit.length === 1 ? "teacher is" : "teachers are"} over the weekly limit` : "No teacher over the weekly limit"}
        </StatusChip>
        <StatusChip tone={readiness.overfull ? "danger" : "success"} dot>
          {readiness.overfull ? `${readiness.overfull} ${readiness.overfull === 1 ? "class needs" : "classes need"} more periods than the week has` : "Every class fits in the week"}
        </StatusChip>
      </div>

      <div className="overflow-hidden rounded-tile border border-border">
        <table className="w-full text-sm">
          <caption className="sr-only">Subjects and teachers per class</caption>
          <thead className="bg-surface-muted/60 text-xs text-fg-muted">
            <tr>
              <th scope="col" className="px-4 py-2.5 text-left font-medium">
                Class
              </th>
              <th scope="col" className="hidden px-3 py-2.5 text-left font-medium sm:table-cell">
                Subjects
              </th>
              <th scope="col" className="px-3 py-2.5 text-left font-medium">
                Periods a week
              </th>
              <th scope="col" className="px-3 py-2.5 text-left font-medium">
                Status
              </th>
              <th scope="col" className="w-10">
                <span className="sr-only">Details</span>
              </th>
            </tr>
          </thead>
          {readiness.sections.map((s) => {
            const over = s.required > s.available;
            const issues = s.missing.length + s.overLimit.length + (over ? 1 : 0);
            const expanded = open === s.sectionId;
            return (
              <tbody key={s.sectionId} className="border-t border-border">
                <tr className="cursor-pointer transition-colors duration-fast hover:bg-surface-muted/40" onClick={() => setOpen(expanded ? null : s.sectionId)}>
                  <th scope="row" className="px-4 py-3 text-left font-medium text-fg">
                    {s.name}
                  </th>
                  <td className="hidden px-3 py-3 text-fg-muted sm:table-cell">{format.number(s.rows.length)}</td>
                  <td className="px-3 py-3">
                    <span className={cn("tabular-nums", over ? "font-semibold text-danger" : "text-fg")}>
                      {format.number(s.required)} of {format.number(s.available)}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    {issues ? (
                      <StatusChip tone={over ? "danger" : "warning"} size="sm">
                        {issues} {issues === 1 ? "issue" : "issues"}
                      </StatusChip>
                    ) : (
                      <StatusChip tone="success" size="sm" className="gap-1">
                        <Check className="h-3 w-3" aria-hidden />
                        Ready
                      </StatusChip>
                    )}
                  </td>
                  <td className="pr-3 text-right">
                    <button type="button" aria-expanded={expanded} aria-label={`${expanded ? "Hide" : "Show"} ${s.name} subjects`} onClick={(e) => (e.stopPropagation(), setOpen(expanded ? null : s.sectionId))} className="grid h-8 w-8 place-items-center rounded-pill text-fg-muted hover:bg-surface-muted">
                      <ChevronDown className={cn("h-4 w-4 transition-transform duration-fast", expanded && "rotate-180")} aria-hidden />
                    </button>
                  </td>
                </tr>
                {expanded && (
                  <tr>
                    <td colSpan={5} className="bg-surface-muted/30 px-4 pb-4 pt-1">
                      <ul className="divide-y divide-border overflow-hidden rounded-tile border border-border bg-surface">
                        {s.rows.map((r) => (
                          <li key={r.subjectId} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
                            <span className="min-w-[9rem] flex-1 font-medium text-fg">
                              {r.subject}
                              {r.alongside.length > 0 && <span className="block text-xs font-normal text-fg-muted">With {r.alongside.map((x) => `${x.subject}${x.teacher ? ` (${x.teacher})` : ""}`).join(", ")}</span>}
                            </span>
                            <span className={cn("min-w-[10rem] text-sm", r.teacher ? "text-fg" : "text-warning")}>{r.teacher ?? "No teacher yet"}</span>
                            <span className="w-20 text-right text-sm tabular-nums text-fg-muted">{r.periods} a week</span>
                            {!r.teacher && (
                              <Button variant="outline" size="xs" shape="pill" asChild>
                                <Link to="/teachers/assignments">Fix</Link>
                              </Button>
                            )}
                          </li>
                        ))}
                      </ul>
                      {(over || s.overLimit.length > 0) && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                          {over && (
                            <>
                              <span className="text-danger">Needs {s.required - s.available} more periods than the week has.</span>
                              <Button variant="outline" size="xs" shape="pill" asChild>
                                <Link to={`/academics/subjects?class=${s.classId}`}>Fix in Subjects</Link>
                              </Button>
                            </>
                          )}
                          {s.overLimit.length > 0 && (
                            <>
                              <span className="text-warning">Over the weekly limit: {s.overLimit.join(", ")}.</span>
                              <Button variant="outline" size="xs" shape="pill" asChild>
                                <Link to="/teachers/assignments">Fix in Assignments</Link>
                              </Button>
                            </>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            );
          })}
        </table>
      </div>
    </div>
  );
}

/* ── ④ Preferences ───────────────────────────────────────────────────── */

export function PreferencesStep({ config, onChange }: { config: GenerationConfig; onChange: Patch }) {
  const p = config.preferences;
  const set = (patch: Partial<GenerationConfig["preferences"]>) => onChange({ preferences: { ...p, ...patch } });
  return (
    <div className="space-y-6">
      <div className="divide-y divide-border rounded-tile border border-border">
        <RuleToggleRow className="px-4" icon={Sun} iconTone="warning" title="Core subjects in the morning" description="Maths, Science and English before lunch when possible." checked={p.coreInMorning} onCheckedChange={(coreInMorning) => set({ coreInMorning })} />
        <RuleToggleRow className="px-4" icon={Repeat} iconTone="violet" title="No subject twice in a row" description="Avoid the same subject in back-to-back periods (labs excepted)." checked={p.noSameSubjectInARow} onCheckedChange={(noSameSubjectInARow) => set({ noSameSubjectInARow })} />
        <RuleToggleRow className="px-4" icon={FlaskConical} iconTone="info" title="Labs back-to-back" description="Practical periods as one double period in the lab." checked={p.labsBackToBack} onCheckedChange={(labsBackToBack) => set({ labsBackToBack })} />
        <RuleToggleRow className="px-4" icon={CalendarDays} iconTone="brand" title="Spread subjects across the week" description="A subject's periods fall on different days." checked={p.spreadAcrossWeek} onCheckedChange={(spreadAcrossWeek) => set({ spreadAcrossWeek })} />
        <RuleToggleRow className="px-4" icon={Timer} iconTone="success" title="A free period for every teacher, every day" description="Time to plan, mark and cover." checked={p.teacherFreePeriodDaily} onCheckedChange={(teacherFreePeriodDaily) => set({ teacherFreePeriodDaily })} />
        <div className="flex flex-wrap items-center gap-4 px-4 py-4">
          <div className="min-w-0 flex-1">
            <p className="font-medium text-fg">Most periods per teacher a day</p>
            <p className="text-sm text-fg-muted">Raised only for teachers whose week can't fit otherwise.</p>
          </div>
          <NumberStepper label="Most periods per teacher a day" value={p.maxPerTeacherPerDay} onChange={(maxPerTeacherPerDay) => set({ maxPerTeacherPerDay })} min={3} max={8} />
        </div>
      </div>

      <div className="space-y-2 rounded-tile border border-border p-4">
        <p className="font-medium text-fg">What matters more</p>
        <ThresholdSlider label="Balance the school or follow teacher preferences" value={p.priority} onChange={(priority) => set({ priority })} min={0} max={100} step={5} format={(v) => (v < 35 ? "Balance first" : v > 65 ? "Teachers first" : "Even")} />
        <div className="flex justify-between text-xs text-fg-muted">
          <span>Balance the school</span>
          <span>Teacher preference</span>
        </div>
      </div>
    </div>
  );
}

/* ── Summary aside ───────────────────────────────────────────────────── */

export function SummaryAside({ readiness, config, onGoTo }: { readiness: Readiness; config: GenerationConfig; onGoTo: (step: number) => void }) {
  const format = useFormat();
  const items = [
    { label: "Classes", value: readiness.sections.length, icon: Layers },
    { label: "Teachers", value: readiness.teachers, icon: Users },
    { label: "Rooms", value: readiness.rooms, icon: DoorOpen },
    { label: "Periods", value: readiness.periods, icon: CalendarDays },
  ];
  const checks = [
    { ok: readiness.sections.length > 0, warn: false, text: readiness.sections.length ? `${readiness.sections.length} classes picked` : "Pick at least one class", step: 0 },
    { ok: config.days.length > 0, warn: false, text: `${config.days.length} teaching days`, step: 1 },
    { ok: readiness.overfull === 0, warn: false, text: readiness.overfull ? `${readiness.overfull} classes don't fit in the week` : "Every class fits in the week", step: 2 },
    { ok: readiness.missing === 0, warn: true, text: readiness.missing ? `${readiness.missing} subjects without a teacher` : "Every subject has a teacher", step: 2 },
    { ok: readiness.overLimit.length === 0, warn: true, text: readiness.overLimit.length ? `${readiness.overLimit.length} teachers over the weekly limit` : "Teacher loads within limits", step: 2 },
  ];
  return (
    <Card title="Generation Summary" className="h-fit" bodyClassName="space-y-5">
      <dl className="grid grid-cols-2 gap-3">
        {items.map((i) => (
          <div key={i.label} className="rounded-tile bg-surface-muted/60 p-3">
            <dt className="flex items-center gap-1.5 text-xs text-fg-muted">
              <i.icon className="h-3.5 w-3.5" aria-hidden />
              {i.label}
            </dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums text-fg">{format.number(i.value)}</dd>
          </div>
        ))}
      </dl>
      <ul className="space-y-2.5" aria-label="Readiness">
        {checks.map((c) => (
          <li key={c.text} className="flex items-start gap-2.5 text-sm">
            {c.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-label="Ready" />
            ) : (
              <CircleAlert className={cn("mt-0.5 h-4 w-4 shrink-0", c.warn ? "text-warning" : "text-danger")} aria-label={c.warn ? "Worth fixing" : "Must fix"} />
            )}
            <span className="min-w-0 flex-1 text-fg">{c.text}</span>
            {!c.ok && (
              <button type="button" onClick={() => onGoTo(c.step)} className="shrink-0 text-sm font-medium text-primary hover:underline">
                Fix
              </button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ── Running ─────────────────────────────────────────────────────────── */

export function RunPanel({ pct, message, log, onCancel }: { pct: number; message: string; log: string[]; onCancel: () => void }) {
  const reduce = useReducedMotion();
  return (
    <div className="flex flex-col items-center gap-6 py-6 text-center" aria-live="polite">
      <RingChart value={pct} label={`${pct}% done`} size="xl" showValue tone="brand" />
      <div>
        <p className="text-lg font-semibold text-fg">{message}</p>
        <p className="text-sm text-fg-muted">You can keep using the app while this runs.</p>
      </div>
      <ol className="w-full max-w-md space-y-1.5 text-left text-sm" aria-label="Progress log">
        {log.slice(-6).map((line, i, arr) => (
          <motion.li
            key={`${line}-${i}`}
            initial={reduce ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: DURATION.normal, ease: EASE_OUT }}
            className={cn("flex items-center gap-2", i === arr.length - 1 ? "text-fg" : "text-fg-muted")}
          >
            {i === arr.length - 1 ? <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-pill bg-primary" aria-hidden /> : <Check className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden />}
            {line}
          </motion.li>
        ))}
      </ol>
      <Button variant="outline" shape="pill" onClick={onCancel}>
        Cancel
      </Button>
    </div>
  );
}

/* ── Result ──────────────────────────────────────────────────────────── */

function MetricChip({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <StatusChip tone={ok ? "success" : "warning"} className="gap-1.5">
      {ok ? <Check className="h-3.5 w-3.5" aria-hidden /> : <AlertTriangle className="h-3.5 w-3.5" aria-hidden />}
      {children}
    </StatusChip>
  );
}

/** Lower is better for every compared metric. */
function CompareRow({ label, now, next }: { label: string; now: number | null; next: number }) {
  const format = useFormat();
  const max = Math.max(1, now ?? 0, next);
  const better = now !== null && next < now;
  const worse = now !== null && next > now;
  const Icon = better ? ArrowDown : worse ? ArrowUp : Minus;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-medium text-fg">{label}</span>
        <span className={cn("inline-flex items-center gap-1 font-medium", better ? "text-success" : worse ? "text-danger" : "text-fg-muted")}>
          <Icon className="h-3.5 w-3.5" aria-hidden />
          {now === null ? "New" : better ? `${format.number(now - next)} fewer` : worse ? `${format.number(next - now)} more` : "No change"}
        </span>
      </div>
      <div className="space-y-1.5">
        {now !== null && (
          <div className="flex items-center gap-2">
            <span className="w-14 text-xs text-fg-muted">Current</span>
            <div className="h-2 flex-1 overflow-hidden rounded-pill bg-surface-muted">
              <div className="h-full rounded-pill bg-fg-muted/40" style={{ width: `${(now / max) * 100}%` }} />
            </div>
            <span className="w-8 text-right text-xs tabular-nums text-fg-muted">{format.number(now)}</span>
          </div>
        )}
        <div className="flex items-center gap-2">
          <span className="w-14 text-xs text-fg-muted">New</span>
          <div className="h-2 flex-1 overflow-hidden rounded-pill bg-surface-muted">
            <div className="h-full rounded-pill bg-primary" style={{ width: `${(next / max) * 100}%` }} />
          </div>
          <span className="w-8 text-right text-xs tabular-nums text-fg">{format.number(next)}</span>
        </div>
      </div>
    </div>
  );
}

function Preview({ result, reference, ctx, schedule, sectionIds }: { result: GenerationResult; reference: TimetableReference; ctx: SchedulerContext; schedule: BellSchedule | null; sectionIds: string[] }) {
  const [section, setSection] = useState(sectionIds[0] ?? "");
  const id = sectionIds.includes(section) ? section : (sectionIds[0] ?? "");
  const view = useMemo(() => {
    const subject = new Map(reference.subjects.map((s) => [s.id, s]));
    const teacher = new Map(reference.teachers.map((t) => [t.id, t]));
    const room = new Map(reference.rooms.map((r) => [r.id, r]));
    const sec = reference.sections.find((s) => s.id === id);
    const map = new Map<string, LessonView>();
    for (const l of result.lessons as Lesson[]) {
      if (l.sectionId !== id || !sec) continue;
      const s = subject.get(l.subjectId);
      if (!s) continue;
      map.set(`${l.day}|${l.slotId}`, { ...l, subject: s, teacher: l.teacherId ? (teacher.get(l.teacherId) ?? null) : null, room: l.roomId ? (room.get(l.roomId) ?? null) : null, section: sec });
    }
    return map;
  }, [result.lessons, reference, id]);
  const columns = useMemo(() => [...(schedule?.slots ?? [])].sort((a, b) => a.order - b.order), [schedule]);
  const days = ctx.days.filter((d) => [...view.values()].some((l) => l.day === d) || ctx.days.includes(d));
  const label = reference.sections.find((s) => s.id === id)?.short ?? "";

  return (
    <Card
      title="Preview"
      subtitle="The new week for one class"
      actions={<PremiumSelect aria-label="Class to preview" size="pill" className="w-36" value={id} onChange={setSection} options={sectionIds.map((sid) => ({ value: sid, label: reference.sections.find((s) => s.id === sid)?.short ?? sid }))} />}
      bodyClassName="overflow-x-auto"
    >
      <TimetableGrid
        caption={`Generated week of ${label}`}
        columns={columns}
        rows={days.map((d) => ({ id: String(d), label: DAY_SHORT[d], ariaLabel: DAY_LONG[d] }))}
        lessonAt={(row, slotId) => view.get(`${row}|${slotId}`) ?? null}
        isOpen={(row, slotId) => (ctx.slotsByDay[Number(row) as SchoolDay] ?? []).includes(slotId)}
        density="compact"
        freeStyle="blank"
      />
    </Card>
  );
}

export function ResultPanel({
  result,
  current,
  reference,
  ctx,
  schedule,
  sectionIds,
  busy,
  canPublish,
  onApply,
  onPublish,
  onRegenerate,
}: {
  result: GenerationResult;
  current: TimetableMetrics | null;
  reference: TimetableReference;
  ctx: SchedulerContext;
  schedule: BellSchedule | null;
  sectionIds: string[];
  busy: boolean;
  canPublish: boolean;
  onApply: () => void;
  onPublish: () => void;
  onRegenerate: () => void;
}) {
  const format = useFormat();
  const m = result.metrics;
  const placed = m.required ? Math.min(100, Math.round((m.placed / m.required) * 100)) : 100;
  return (
    <div className="space-y-grid">
      <Card>
        <div className="flex flex-col gap-6 p-card md:flex-row md:items-center">
          <RingChart value={placed} label={`${placed}% of periods placed`} size="lg" showValue tone={m.conflicts ? "warning" : "success"} />
          <div className="min-w-0 flex-1 space-y-3">
            <div>
              <p className="text-xl font-semibold text-fg">{m.conflicts ? "Generated, with a few clashes to check" : "Your timetable is ready"}</p>
              <p className="text-sm text-fg-muted">
                Generated in {format.number(result.durationMs / 1000, { decimals: 1 })} seconds · {format.number(m.placed)} of {format.number(m.required)} periods placed
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <MetricChip ok={m.conflicts === 0}>{m.conflicts} {m.conflicts === 1 ? "conflict" : "conflicts"}</MetricChip>
              <MetricChip ok={m.loadSpread <= 3}>Teacher load ±{m.loadSpread}</MetricChip>
              <MetricChip ok={m.labsGroupedPct >= 80}>Labs grouped {m.labsGroupedPct}%</MetricChip>
              <MetricChip ok={m.coreMorningPct >= 70}>Core in the morning {m.coreMorningPct}%</MetricChip>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2 md:flex-col">
            <Button shape="pill" size="lg" onClick={onApply} loading={busy}>
              Apply as Draft
            </Button>
            {canPublish && (
              <Button variant="outline" shape="pill" size="lg" onClick={onPublish} disabled={busy}>
                Publish
              </Button>
            )}
            <Button variant="ghost" shape="pill" onClick={onRegenerate} disabled={busy}>
              Try again
            </Button>
          </div>
        </div>
      </Card>

      <div className="grid gap-grid xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Preview result={result} reference={reference} ctx={ctx} schedule={schedule} sectionIds={sectionIds} />
        <Card title="Compared to the current version" subtitle="Lower is better" className="h-fit" bodyClassName="space-y-5">
          <CompareRow label="Conflicts" now={current?.conflicts ?? null} next={m.conflicts} />
          <CompareRow label="Teacher gaps" now={current?.teacherGaps ?? null} next={m.teacherGaps} />
          <CompareRow label="Core subjects in the last period" now={current?.lastPeriodCore ?? null} next={m.lastPeriodCore} />
        </Card>
      </div>
    </div>
  );
}
