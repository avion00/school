import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Bell, BookOpen, CalendarClock, Clock3, Mail, MessageSquare, RotateCcw, Smartphone, Sun, Timer, Trophy, Users } from "lucide-react";
import { toast } from "sonner";

import { useMay } from "@/components/access/useAccess";
import { PageHeader } from "@/components/layout/PageHeader";
import { NumberRule, RuleBlock, SubjectChips } from "@/components/timetable/rules/parts";
import { RoomsTab } from "@/components/timetable/rules/RoomsTab";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { ErrorState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/icon-button";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { Skeleton } from "@/components/ui/skeleton";
import { UnsavedChangesBar } from "@/components/ui/UnsavedChangesBar";
import { useResetRules, useSaveRules, useTimetableReference, useTimetableRules } from "@/hooks/timetable/useTimetable";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { isTimetableSub, TIMETABLE_SUBS, type TimetableSub } from "@/lib/settings/timetableSubs";
import { cn } from "@/lib/utils";
import type { SubjectInfo, TimetableRules } from "@/types/timetable";

type Tab = TimetableSub;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/* ── Tabs bound to the rules draft ───────────────────────────────────── */

function LimitsTab({ rules, set }: { rules: TimetableRules; set: (fn: (r: TimetableRules) => void) => void }) {
  const t = rules.teacher;
  return (
    <div className="space-y-grid">
      <Card title="Teacher Limits" subtitle="How much one teacher can take on">
        <NumberRule title="Max periods a day" description="No teacher gets more lessons than this in one day." value={t.maxPerDay} min={1} max={10} onChange={(v) => set((r) => void (r.teacher.maxPerDay = v))} />
        <NumberRule title="Max periods a week" description="The weekly ceiling. Part-time teachers keep their own lower limit." value={t.maxPerWeek} min={5} max={48} onChange={(v) => set((r) => void (r.teacher.maxPerWeek = v))} />
        <NumberRule title="Max periods in a row" description="After this many back-to-back lessons, a free period comes next." value={t.maxConsecutive} min={1} max={8} onChange={(v) => set((r) => void (r.teacher.maxConsecutive = v))} />
        <NumberRule title="Free periods each day" description="Time to plan, mark and cover — at least this many every day." value={t.minFreePerDay} min={0} max={4} onChange={(v) => set((r) => void (r.teacher.minFreePerDay = v))} />
        <RuleToggleRow icon={Timer} iconTone="warning" title="Allow overtime when needed" description="Let the generator go past the weekly limit rather than leave a class without a teacher." checked={t.allowOvertime} onCheckedChange={(v) => set((r) => void (r.teacher.allowOvertime = v))} />
      </Card>
      <Card title="Class Limits" subtitle="What a class's day can look like">
        <NumberRule title="Max periods a day" description="Lessons a class has in one day, breaks not counted." value={rules.classes.maxPerDay} min={3} max={10} onChange={(v) => set((r) => void (r.classes.maxPerDay = v))} />
        <RuleToggleRow icon={Clock3} iconTone="info" title="Keep core subjects out of the last period" description="Maths, Science and English don't land at the end of the day when attention is lowest." checked={rules.classes.lastPeriodCoreAvoid} onCheckedChange={(v) => set((r) => void (r.classes.lastPeriodCoreAvoid = v))} />
      </Card>
    </div>
  );
}

function SubjectsTab({ rules, set, subjects }: { rules: TimetableRules; set: (fn: (r: TimetableRules) => void) => void; subjects: SubjectInfo[] }) {
  const s = rules.subject;
  return (
    <div className="space-y-grid">
      <Card title="Core Subjects" subtitle="The subjects that get the best periods">
        <SubjectChips label="Core subjects" subjects={subjects} value={s.coreSubjects} onChange={(ids) => set((r) => void (r.subject.coreSubjects = ids))} />
      </Card>
      <Card title="Placement" subtitle="Where lessons go in the day and week">
        <RuleToggleRow icon={Sun} iconTone="warning" title="Core subjects in the morning" description="Core lessons go in the first periods, when students are fresh." checked={s.coreInMorning} onCheckedChange={(v) => set((r) => void (r.subject.coreInMorning = v))} />
        <AnimatePresence initial={false}>
          {s.coreInMorning && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: DURATION.normal, ease: EASE_OUT }} className="overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-border py-3 pl-11">
                <p className="text-sm text-fg-muted">Counts as morning: the first</p>
                <NumberStepper label="Morning periods" value={s.morningSlots} min={1} max={8} suffix="periods" onChange={(v) => set((r) => void (r.subject.morningSlots = v))} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <RuleToggleRow icon={CalendarClock} iconTone="brand" title="One lesson of a subject a day" description="A class doesn't get the same subject twice in one day." checked={s.noSameSubjectTwiceADay} onCheckedChange={(v) => set((r) => void (r.subject.noSameSubjectTwiceADay = v))} />
        <AnimatePresence initial={false}>
          {s.noSameSubjectTwiceADay && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: DURATION.normal, ease: EASE_OUT }} className="overflow-hidden">
              <RuleBlock title="Except these (allowed twice a day)" description="Subjects with more periods than school days, or practicals." className="pl-11">
                <SubjectChips label="Allowed twice a day" subjects={subjects} value={s.twiceADayExceptions} onChange={(ids) => set((r) => void (r.subject.twiceADayExceptions = ids))} />
              </RuleBlock>
            </motion.div>
          )}
        </AnimatePresence>
        <RuleToggleRow icon={BookOpen} iconTone="success" title="Double periods for labs" description="Lab lessons are placed back to back so practicals have time." checked={s.doublePeriodForLabs} onCheckedChange={(v) => set((r) => void (r.subject.doublePeriodForLabs = v))} />
        <RuleToggleRow icon={Trophy} iconTone="orange" title="No sports right after lunch" description="Health & PE avoids the period straight after the lunch break." checked={s.sportsNotAfterLunch} onCheckedChange={(v) => set((r) => void (r.subject.sportsNotAfterLunch = v))} />
      </Card>
    </div>
  );
}

function SpecialRoomsCard({ rules, set, subjects }: { rules: TimetableRules; set: (fn: (r: TimetableRules) => void) => void; subjects: SubjectInfo[] }) {
  return (
    <Card title="Subjects that need a special room" subtitle="The generator books a lab for these and nowhere else">
      <RuleBlock title="Science lab">
        <SubjectChips label="Needs a science lab" subjects={subjects} value={rules.rooms.labSubjects} onChange={(ids) => set((r) => void (r.rooms.labSubjects = ids))} />
      </RuleBlock>
      <RuleBlock title="Computer lab">
        <SubjectChips label="Needs a computer lab" subjects={subjects} value={rules.rooms.computerSubjects} onChange={(ids) => set((r) => void (r.rooms.computerSubjects = ids))} />
      </RuleBlock>
    </Card>
  );
}

const CHANNELS = [
  { value: "app", label: "App", icon: Smartphone },
  { value: "sms", label: "SMS", icon: MessageSquare },
  { value: "email", label: "Email", icon: Mail },
] as const;

function PublishingTab({ rules, set }: { rules: TimetableRules; set: (fn: (r: TimetableRules) => void) => void }) {
  const p = rules.publishing;
  return (
    <Card title="When a Timetable is Published" subtitle="Who hears about it, and how">
      <RuleToggleRow icon={Users} iconTone="brand" title="Tell teachers" description="Each teacher gets their new weekly timetable." checked={p.notifyTeachers} onCheckedChange={(v) => set((r) => void (r.publishing.notifyTeachers = v))} />
      <RuleToggleRow icon={BookOpen} iconTone="info" title="Tell students" description="Classes see the new timetable in the student app." checked={p.notifyStudents} onCheckedChange={(v) => set((r) => void (r.publishing.notifyStudents = v))} />
      <RuleToggleRow icon={Bell} iconTone="warning" title="Tell parents" description="Parents get a short note that their child's timetable changed." checked={p.notifyParents} onCheckedChange={(v) => set((r) => void (r.publishing.notifyParents = v))} />
      <RuleBlock title="Send by" description="Pick one or more. SMS costs credits.">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Send by">
          {CHANNELS.map((c) => {
            const on = p.channels.includes(c.value);
            return (
              <button
                key={c.value}
                type="button"
                aria-pressed={on}
                onClick={() => set((r) => void (r.publishing.channels = on ? r.publishing.channels.filter((x) => x !== c.value) : [...r.publishing.channels, c.value]))}
                className={cn("inline-flex h-10 items-center gap-2 rounded-pill border px-4 text-sm transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60", on ? "border-primary/40 bg-primary-soft font-medium text-primary" : "border-border bg-surface text-fg hover:bg-surface-muted")}
              >
                <c.icon className="h-4 w-4" aria-hidden />
                {c.label}
              </button>
            );
          })}
        </div>
      </RuleBlock>
    </Card>
  );
}

/* ── Page ─────────────────────────────────────────────────────────────── */

/**
 * Settings › Timetable Rules (`/settings/timetable/:sub`): the limits every
 * timetable follows — teachers & classes, subjects, rooms and publishing.
 */
export function TimetableSection() {
  const { sub } = useParams();
  const tab: Tab = isTimetableSub(sub) ? sub : TIMETABLE_SUBS[0].id;
  const info = TIMETABLE_SUBS.find((t) => t.id === tab)!;
  const reduce = useReducedMotion();
  const canEdit = useMay("timetable.edit");
  const rulesQuery = useTimetableRules();
  const reference = useTimetableReference();
  const save = useSaveRules();
  const reset = useResetRules();
  const [draft, setDraft] = useState<TimetableRules | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const base = rulesQuery.data ?? null;

  useEffect(() => {
    if (base) setDraft(structuredClone(base));
  }, [base]);

  const dirty = Boolean(draft && base && !same(draft, base));
  // Moving between the Timetable Settings pages keeps the draft; leaving them asks first.
  const { blocker } = useUnsavedChangesGuard(dirty);
  const leaving = blocker.state === "blocked" && !blocker.location.pathname.startsWith("/settings/timetable");
  useEffect(() => {
    if (blocker.state === "blocked" && blocker.location.pathname.startsWith("/settings/timetable")) blocker.proceed();
  }, [blocker]);
  const subjects = useMemo(() => [...(reference.data?.subjects ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [reference.data]);

  const set = (fn: (r: TimetableRules) => void) =>
    setDraft((prev) => {
      if (!prev || !canEdit) return prev;
      const next = structuredClone(prev);
      fn(next);
      return next;
    });

  const doSave = () =>
    draft &&
    save.mutate(draft, {
      onSuccess: (r) =>
        r.errors
          ? toast.warning("Rules saved.", { description: `The current timetable now breaks ${r.errors} ${r.errors === 1 ? "rule" : "rules"}. Generate again or fix them in Class Timetable.` })
          : toast.success("Rules saved.", { description: r.warnings ? `${r.warnings} soft ${r.warnings === 1 ? "rule is" : "rules are"} bent in the current timetable.` : "The current timetable follows every rule." }),
      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't save. Try again."),
    });

  const loading = !draft || reference.isPending;

  return (
    <div className="space-y-grid pb-24">
      <PageHeader
        title={info.label}
        description={info.description}
        actions={
          canEdit ? (
            <>
              <IconButton icon={RotateCcw} label="Reset to the recommended rules" size="lg" variant="outline" className="h-11 w-11 rounded-pill shadow-card" disabled={!base} onClick={() => setConfirmReset(true)} />
              <Button size="lg" shape="pill" disabled={!dirty} loading={save.isPending} onClick={doSave}>
                Save Rules
              </Button>
            </>
          ) : undefined
        }
      />

      {rulesQuery.isError ? (
        <ErrorState onRetry={() => void rulesQuery.refetch()} />
      ) : loading ? (
        <Skeleton className="h-[28rem] w-full rounded-card" />
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={tab} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0 }} transition={{ duration: DURATION.fast, ease: EASE_OUT }}>
            <div className="min-w-0 space-y-grid">
              {tab === "teachers-classes" && <LimitsTab rules={draft} set={set} />}
              {tab === "subjects" && <SubjectsTab rules={draft} set={set} subjects={subjects} />}
              {tab === "rooms" && (
                <>
                  <SpecialRoomsCard rules={draft} set={set} subjects={subjects} />
                  <RoomsTab subjects={subjects} canEdit={canEdit} />
                </>
              )}
              {tab === "publishing" && <PublishingTab rules={draft} set={set} />}
            </div>
          </motion.div>
        </AnimatePresence>
      )}

      <UnsavedChangesBar visible={dirty} onDiscard={() => base && setDraft(structuredClone(base))} onSave={doSave} saving={save.isPending} saveLabel="Save Rules" message="Unsaved rule changes" />

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Reset to the recommended rules?"
        description="Every limit and placement rule goes back to the defaults. Rooms and teacher availability stay as they are."
        confirmLabel="Reset rules"
        variant="danger"
        loading={reset.isPending}
        onConfirm={() =>
          reset.mutate(undefined, {
            onSuccess: () => {
              toast.success("Rules reset to the recommended defaults.");
              setConfirmReset(false);
            },
            onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't reset. Try again."),
          })
        }
      />
      <ConfirmDialog open={leaving} onOpenChange={(o) => !o && blocker.reset?.()} title="Leave without saving?" description="Your rule changes will be lost." confirmLabel="Leave" variant="danger" onConfirm={() => blocker.proceed?.()} />
    </div>
  );
}
