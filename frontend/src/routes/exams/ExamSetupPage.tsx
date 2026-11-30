import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, Check, ClipboardList, FileText, Lock, RefreshCw, Save, Settings, Sparkles, Trophy, UsersRound, Wand2, X } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { z } from "zod";

import { ExamPage } from "@/components/exams/ExamPage";
import { classesLabel, formatDay, formatRange } from "@/components/exams/meta";
import { SubjectSetupTable } from "@/components/exams/SubjectSetupTable";
import { SubjectDot } from "@/components/timetable/LessonBlock";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { DateInput } from "@/components/ui/DateInput";
import { Dropdown } from "@/components/ui/Dropdown";
import { ErrorState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/input";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { StatusChip } from "@/components/ui/StatusChip";
import { Stepper } from "@/components/ui/Stepper";
import { useCreateExam, useExamDraft, useExamReference, useSaveExamDraft } from "@/hooks/exams/useExams";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useUrlState } from "@/hooks/useUrlState";
import { stepSlide } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { examService } from "@/services/examService";
import type { ExamDraft, ExamReference, ExamSubjectSetup } from "@/types/exam";
import { formatNumber } from "@/lib/format";

const STEPS = [
  { id: "basics", label: "Basics" },
  { id: "classes", label: "Classes & Subjects" },
  { id: "rules", label: "Marks & Rules" },
  { id: "setters", label: "Paper Setters & Deadlines" },
  { id: "review", label: "Review & Create" },
];

/* ── Validation (per step) ────────────────────────────────────────────── */

const basics = z
  .object({ name: z.string().trim().min(3, "Give the exam a name (3+ characters)."), startDate: z.string().min(1, "Pick the first exam day."), endDate: z.string().min(1, "Pick the last exam day."), papersDeadline: z.string().min(1, "Pick a paper deadline.") })
  .superRefine((d, ctx) => {
    if (d.endDate < d.startDate) ctx.addIssue({ code: "custom", path: ["endDate"], message: "The last day must be on or after the first day." });
    if (d.papersDeadline >= d.startDate) ctx.addIssue({ code: "custom", path: ["papersDeadline"], message: "Papers must be due before the first exam day." });
  });

const classesStep = z
  .object({ classIds: z.array(z.string()).min(1, "Choose at least one class."), setups: z.array(z.custom<ExamSubjectSetup>()) })
  .superRefine((d, ctx) => {
    for (const c of d.classIds) if (!d.setups.some((s) => s.classId === c && s.included)) ctx.addIssue({ code: "custom", path: ["setups"], message: `Class ${c.slice(1)} has no subjects included.` });
    for (const s of d.setups.filter((x) => x.included && d.classIds.includes(x.classId))) {
      if (s.passTheory > s.theoryFM || s.passPractical > s.practicalFM) ctx.addIssue({ code: "custom", path: ["setups"], message: `Class ${s.classId.slice(1)}: pass marks are above full marks.` });
      if (s.duration < 30 || s.duration > 240) ctx.addIssue({ code: "custom", path: ["setups"], message: `Class ${s.classId.slice(1)}: duration must be 30–240 minutes.` });
    }
  });

const settersStep = z
  .object({ setters: z.array(z.object({ classId: z.string(), subjectId: z.string(), teacherId: z.string().nullable(), deadline: z.string() })), startDate: z.string() })
  .superRefine((d, ctx) => {
    const missing = d.setters.filter((s) => !s.teacherId).length;
    if (missing) ctx.addIssue({ code: "custom", path: ["setters"], message: `${missing} ${missing === 1 ? "paper has" : "papers have"} no setter.` });
    if (d.setters.some((s) => !s.deadline || s.deadline >= d.startDate)) ctx.addIssue({ code: "custom", path: ["setters"], message: "Every deadline must be before the first exam day." });
  });

function stepErrors(step: number, d: ExamDraft): { path: string; message: string }[] {
  const schema = step === 0 ? basics : step === 1 ? classesStep : step === 3 ? settersStep : null;
  if (!schema) return [];
  const res = schema.safeParse(d);
  return res.success ? [] : res.error.issues.map((i) => ({ path: String(i.path[0] ?? ""), message: i.message }));
}

/* ── Page ─────────────────────────────────────────────────────────────── */

/** Main column and side column of each row. */
const ROW = "grid items-stretch gap-grid xl:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]";

/** Exams › Create / Set Up Exam (design image 3). */
export function ExamSetupPage() {
  const { examId } = useParams();
  const query = useExamDraft(examId ?? null);
  const ref = useExamReference();
  if (query.isPending || ref.isPending) return <PageSkeleton variant="form" />;
  if (query.isError || !query.data || !ref.data)
    return (
      <Card className="p-card">
        <ErrorState onRetry={() => void query.refetch()} />
      </Card>
    );
  return <Wizard initial={query.data} reference={ref.data} isNew={!examId} />;
}

function Wizard({ initial, reference, isNew }: { initial: ExamDraft; reference: ExamReference; isNew: boolean }) {
  const navigate = useNavigate();
  const [url, setUrl] = useUrlState({ step: "", class: "" });
  const [draft, setDraft] = useState<ExamDraft>(() => (initial.setters.length || !initial.classIds.length ? initial : { ...initial, setters: examService.defaultSetters(initial.classIds, initial.setups, initial.papersDeadline) }));
  const [shown, setShown] = useState<number | null>(null);
  const [direction, setDirection] = useState(1);
  const step = Math.min(4, Math.max(0, Number(url.step || draft.step || 0)));
  const [reached, setReached] = useState(Math.max(step, initial.step));
  const save = useSaveExamDraft();
  const create = useCreateExam();
  const existing = Boolean(initial.id) && !isNew;

  /* Autosave (drafts): 1.2 s after the last change. */
  const draftIdRef = useRef<string | null>(initial.id);
  const debounced = useDebouncedValue(draft, 1200);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!debounced.name.trim() && !debounced.classIds.length) return;
    save.mutate(
      { ...debounced, step: reached },
      {
        onSuccess: (saved) => {
          // A new exam becomes a draft on the first save (it shows in Exams and can be resumed).
          // The URL stays the same so the wizard keeps its state.
          if (!draftIdRef.current && saved.id) {
            draftIdRef.current = saved.id;
            setDraft((d) => ({ ...d, id: saved.id, setups: d.setups.map((x) => ({ ...x, examId: saved.id as string })) }));
          }
        },
      },
    );
    // Autosave runs on the debounced draft only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const update = (patch: Partial<ExamDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const errors = shown === step ? stepErrors(step, draft) : [];
  const errorFor = (path: string) => errors.find((e) => e.path === path)?.message;

  const goTo = (i: number) => {
    setDirection(i >= step ? 1 : -1);
    // "0" is written too: a saved draft may start on a later step.
    setUrl({ step: String(i) });
    setShown(null);
  };
  const next = () => {
    const problems = stepErrors(step, draft);
    if (problems.length) {
      setShown(step);
      toast.error(problems[0].message);
      return;
    }
    const n = Math.min(4, step + 1);
    setReached((r) => Math.max(r, n));
    update({ step: Math.max(draft.step, n) });
    goTo(n);
  };

  /* Classes & subjects */
  const focus = draft.classIds.includes(url.class) ? url.class : (draft.classIds[draft.classIds.length - 1] ?? "");
  const toggleClass = (classId: string) => {
    const on = draft.classIds.includes(classId);
    const classIds = on ? draft.classIds.filter((c) => c !== classId) : [...draft.classIds, classId].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
    const setups = on ? draft.setups.filter((s) => s.classId !== classId) : [...draft.setups, ...examService.defaultSetups(draft.id ?? "", [classId])];
    update({ classIds, setups, setters: examService.defaultSetters(classIds, setups, draft.papersDeadline, draft.setters) });
    if (!on) setUrl({ class: classId });
  };
  const changeSetup = (row: ExamSubjectSetup) => {
    const setups = draft.setups.map((s) => (s.classId === row.classId && s.subjectId === row.subjectId ? row : s));
    update({ setups, setters: examService.defaultSetters(draft.classIds, setups, draft.papersDeadline, draft.setters) });
  };
  const applyToAll = () => {
    const src = draft.setups.filter((s) => s.classId === focus);
    const setups = draft.setups.map((s) => {
      const from = src.find((x) => x.subjectId === s.subjectId);
      return from && s.classId !== focus ? { ...from, classId: s.classId } : s;
    });
    update({ setups, setters: examService.defaultSetters(draft.classIds, setups, draft.papersDeadline, draft.setters) });
    toast.success(`Class ${focus.slice(1)}'s setup applied to ${draft.classIds.length - 1} other ${draft.classIds.length - 1 === 1 ? "class" : "classes"}.`);
  };

  const submit = () => {
    const problems = examService.draftProblems(draft);
    if (problems.length) {
      toast.error(problems[0].message);
      goTo(problems[0].step);
      setShown(problems[0].step);
      return;
    }
    create.mutate(draft, {
      onSuccess: (exam) => {
        const papers = draft.setters.length;
        toast.success(existing ? `${draft.name} updated.` : `${draft.name} created.`, { description: `${papers} papers assigned to setters; reminders are scheduled before the deadline.` });
        void exam;
        navigate("/exams");
      },
      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't create the exam."),
    });
  };

  const title = existing ? "Set Up Exam" : "Create Exam";
  /** Reassign one paper from the preview. */
  const reassign = (classId: string, subjectId: string, teacherId: string) => update({ setters: draft.setters.map((s) => (s.classId === classId && s.subjectId === subjectId ? { ...s, teacherId } : s)) });
  return (
    <ExamPage
      title={title}
      description="Most details fill in automatically from your class and subject setup."
      crumbs={[{ label: title }]}
      actions={
          <>
            <Button
              variant="outline"
              size="lg"
              shape="pill"
              loading={save.isPending}
              onClick={() =>
                save.mutate({ ...draft, step: reached }, { onSuccess: () => toast.success(existing ? "Changes kept as a draft — create to apply them." : "Draft saved.") })
              }
            >
              <Save aria-hidden />
              Save Draft
            </Button>
            {/* On phones the stepper isn't clickable, so there is a Back button. */}
            {step > 0 && (
              <Button variant="ghost" size="lg" shape="pill" className="sm:hidden" onClick={() => goTo(step - 1)}>
                <ArrowLeft aria-hidden />
                Back
              </Button>
            )}
            {step < 4 ? (
              <Button size="lg" shape="pill" onClick={next}>
                Next
                <ArrowRight aria-hidden />
              </Button>
            ) : (
              <Button size="lg" shape="pill" loading={create.isPending} onClick={submit}>
                <Check aria-hidden />
                {existing ? "Save Changes" : "Create Exam"}
              </Button>
            )}
          </>
      }
    >
      <Stepper steps={STEPS} current={step} completed={Array.from({ length: reached }, (_, i) => i).filter((i) => i !== step)} onStepClick={goTo} reachable={(i) => i <= reached} labelPlacement="below" />

      {errors.length > 0 && (
        <Callout tone="danger" title="Fix these to continue">
          <ul className="list-disc pl-5">
            {errors.map((e) => (
              <li key={e.message}>{e.message}</li>
            ))}
          </ul>
        </Callout>
      )}

      <AnimatePresence mode="wait" initial={false} custom={direction}>
        <motion.div key={step} custom={direction} variants={stepSlide} initial="enter" animate="center" exit="exit" className="space-y-grid">
          <div className={ROW}>
            <div className="min-w-0">
              {step === 0 && <BasicsStep draft={draft} update={update} errorFor={errorFor} />}
              {step === 1 && <ClassesStep draft={draft} reference={reference} focus={focus} onFocus={(c) => setUrl({ class: c })} onToggle={toggleClass} onChange={changeSetup} onApplyAll={applyToAll} />}
              {step === 2 && <RulesCard draft={draft} update={update} detailed />}
              {step === 3 && <SettersStep draft={draft} reference={reference} update={update} />}
              {step === 4 && <ReviewStep draft={draft} onEdit={goTo} />}
            </div>
            <SummaryCard draft={draft} reference={reference} reached={reached} />
          </div>
          {step === 1 && (
            <div className={ROW}>
              <div className="min-w-0">
                <SettersPreview draft={draft} reference={reference} focus={focus} onChange={reassign} onAll={() => goTo(3)} />
              </div>
              <RulesCard draft={draft} update={update} />
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </ExamPage>
  );
}

/* ── Steps ────────────────────────────────────────────────────────────── */

function Field({ label, htmlFor, error, hint, children }: { label: string; htmlFor: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-fg">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-xs text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-fg-muted">{hint}</p>
      ) : null}
    </div>
  );
}

function BasicsStep({ draft, update, errorFor }: { draft: ExamDraft; update: (p: Partial<ExamDraft>) => void; errorFor: (path: string) => string | undefined }) {
  const closed = useMemo(() => (draft.startDate && draft.endDate && draft.endDate >= draft.startDate ? examService.closedDays(draft.startDate, draft.endDate) : []), [draft.startDate, draft.endDate]);
  return (
    <Card title="Basics" icon={FileText}>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="md:col-span-2">
          <Field label="Exam name" htmlFor="exam-name" error={errorFor("name")}>
            <Input id="exam-name" value={draft.name} onChange={(e) => update({ name: e.target.value })} placeholder="Second Terminal Exam" aria-invalid={Boolean(errorFor("name"))} />
          </Field>
        </div>
        <div className="space-y-1.5 md:col-span-2">
          <p className="text-sm font-medium text-fg">Type</p>
          <StatusChip tone="brand" size="md" className="gap-1.5">
            <Trophy className="h-3.5 w-3.5" aria-hidden />
            Terminal exam
          </StatusChip>
          <p className="text-xs text-fg-muted">Weekly and monthly class tests are scheduled on the Class Tests page.</p>
        </div>
        <Field label="First exam day" htmlFor="exam-start" error={errorFor("startDate")}>
          <DateInput id="exam-start" value={draft.startDate} onChange={(e) => update({ startDate: e.target.value })} />
        </Field>
        <Field label="Last exam day" htmlFor="exam-end" error={errorFor("endDate")}>
          <DateInput id="exam-end" value={draft.endDate} min={draft.startDate} onChange={(e) => update({ endDate: e.target.value })} />
        </Field>
        <Field label="Question papers due" htmlFor="exam-deadline" error={errorFor("papersDeadline")} hint="Setters get reminders 3 days and 1 day before.">
          <DateInput id="exam-deadline" value={draft.papersDeadline} max={draft.startDate} onChange={(e) => update({ papersDeadline: e.target.value, setters: draft.setters.map((s) => ({ ...s, deadline: e.target.value })) })} />
        </Field>
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-fg">Share of the final result</p>
          <NumberStepper value={draft.weightage} onChange={(weightage) => update({ weightage })} min={0} max={100} step={5} suffix="%" label="Share of the final result" />
          <p className="text-xs text-fg-muted">All exams and class tests must add up to 100% (Grading).</p>
        </div>
      </div>
      {closed.length > 0 && (
        <Callout tone="info" title="No exams on these days" className="mt-5">
          {closed.map((c) => `${formatDay(c.date)} (${c.reason})`).join(" · ")} — the routine skips them automatically.
        </Callout>
      )}
    </Card>
  );
}

function ClassesStep({
  draft,
  reference,
  focus,
  onFocus,
  onToggle,
  onChange,
  onApplyAll,
}: {
  draft: ExamDraft;
  reference: ExamReference;
  focus: string;
  onFocus: (classId: string) => void;
  onToggle: (classId: string) => void;
  onChange: (row: ExamSubjectSetup) => void;
  onApplyAll: () => void;
}) {
  const rows = draft.setups.filter((s) => s.classId === focus);
  return (
    <Card
      title="Classes & Subjects"
      wrapHeader
      icon={UsersRound}
      className="h-full"
      actions={
        <StatusChip tone="ai" size="md" className="gap-1.5">
          <Sparkles className="h-3.5 w-3.5" aria-hidden />
          auto-filled from class setup
        </StatusChip>
      }
    >
      <div role="group" aria-label="Classes in this exam. Choose a class to edit it." className="grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] gap-1.5">
        {reference.classes.map((c) => {
          const on = draft.classIds.includes(c.id);
          const editing = on && c.id === focus;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={on}
              aria-current={editing || undefined}
              onClick={() => (on ? onFocus(c.id) : onToggle(c.id))}
              className={cn(
                "h-7 whitespace-nowrap rounded-control border px-1 text-xs font-medium transition-[background-color,color,transform] duration-fast active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface text-fg hover:bg-surface-muted",
                editing && "ring-2 ring-primary ring-offset-1 ring-offset-surface",
              )}
            >
              {c.name}
            </button>
          );
        })}
      </div>
      {draft.classIds.length === 0 ? (
        <p className="mt-6 rounded-tile bg-surface-muted px-4 py-6 text-center text-sm text-fg-muted">Choose the classes that sit this exam. Their subjects and full marks fill in from the class setup.</p>
      ) : (
        <div className="mt-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-title font-semibold text-fg">{reference.classes.find((c) => c.id === focus)?.name}</h3>
            <Button variant="ghost" size="xs" onClick={() => onToggle(focus)}>
              <X aria-hidden />
              Remove class
            </Button>
          </div>
          <SubjectSetupTable rows={rows} subjects={reference.subjects} onChange={onChange} caption={`Subjects of Class ${focus.slice(1)}`} />
          {draft.classIds.length > 1 && (
            <Button variant="outline" shape="pill" size="sm" onClick={onApplyAll}>
              <RefreshCw aria-hidden />
              Apply same to all selected classes
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

function teacherOptions(reference: ExamReference, subjectId: string) {
  const dept: Record<string, string> = { math: "mathematics", science: "science", english: "english", nepali: "nepali", social: "social", computer: "computer" };
  return [...reference.teachers]
    .sort((a, b) => Number(b.department === dept[subjectId]) - Number(a.department === dept[subjectId]) || a.name.localeCompare(b.name))
    .map((t) => ({ value: t.id, label: t.name }));
}

function SettersPreview({ draft, reference, focus, onChange, onAll }: { draft: ExamDraft; reference: ExamReference; focus: string; onChange: (classId: string, subjectId: string, teacherId: string) => void; onAll: () => void }) {
  const rows = draft.setters.filter((s) => s.classId === focus);
  const subject = new Map(reference.subjects.map((s) => [s.id, s]));
  const teacher = new Map(reference.teachers.map((t) => [t.id, t]));
  const paper = (r: SetterRow) => `${subject.get(r.subjectId)?.fullName ?? r.subjectId} · Class ${r.classId.slice(1)}`;
  const columns: DataTableColumn<SetterRow>[] = [
    {
      key: "paper",
      card: "title",
      header: "Subject + Class",
      render: (r) => (
        <span className="flex items-center gap-2.5 pl-1 text-fg">
          <SubjectDot colorIndex={subject.get(r.subjectId)?.colorIndex ?? 10} />
          {paper(r)}
        </span>
      ),
    },
    {
      key: "setter",
      card: "full",
      header: "Paper Setter",
      render: (r) => {
        const t = r.teacherId ? teacher.get(r.teacherId) : undefined;
        return (
          <span className="flex items-center gap-2.5">
            {t ? <PersonAvatar name={t.name} src={t.photoUrl} size="xs" /> : null}
            <span className={cn("max-w-[11rem] truncate", t ? "text-fg" : "text-danger")}>{t?.name.replace(/^(Mr|Ms|Mrs|Dr)\.\s+/, "") ?? "No setter"}</span>
          </span>
        );
      },
    },
    { key: "deadline", card: "title", header: "Deadline", align: "center", render: (r) => <StatusChip tone="warning" className="h-5">Due {formatDay(r.deadline)}</StatusChip> },
    {
      key: "actions",
      header: "Actions",
      align: "center",
      render: (r) => (
        <Dropdown
          label={`Setter for ${paper(r)}`}
          value={r.teacherId ?? ""}
          onSelect={(teacherId) => onChange(r.classId, r.subjectId, teacherId)}
          items={teacherOptions(reference, r.subjectId).slice(0, 12)}
          trigger={
            <button type="button" className="rounded-sm text-body font-semibold text-info hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60" aria-label={`Change the setter for ${paper(r)}`}>
              Change
            </button>
          }
        />
      ),
    },
  ];
  return (
    <Card
      title="Paper Setters (preview of next step)"
      wrapHeader
      icon={UsersRound}
      className="h-full"
      actions={
        <Button variant="ghost" size="xs" onClick={onAll} disabled={!rows.length}>
          All papers
          <ArrowRight aria-hidden />
        </Button>
      }
    >
      <DataTable caption="Paper setters of this class" columns={columns} rows={rows} rowKey={(r) => `${r.classId}-${r.subjectId}`} ruled density="tight" stickyHeader maxHeight="max-h-[11rem]" minWidth="min-w-[34rem]" cardsOnPhone empty={{ title: "Choose a class first", icon: UsersRound }} />
    </Card>
  );
}

function RulesCard({ draft, update, detailed }: { draft: ExamDraft; update: (p: Partial<ExamDraft>) => void; detailed?: boolean }) {
  const rules = draft.rules;
  const set = (patch: Partial<ExamDraft["rules"]>) => update({ rules: { ...rules, ...patch } });
  return (
    <Card title={detailed ? "Marks & Rules" : "Rules"} icon={Settings} className="h-full">
      <RuleToggleRow className="py-2" title="Students need pass marks in theory and practical separately" description={detailed ? "Off: the total of both must reach the pass marks." : undefined} checked={rules.separatePass} onCheckedChange={(separatePass) => set({ separatePass })} />
      <RuleToggleRow className="py-2" title="Include class tests in the result (10%)" description={detailed ? "Weekly and monthly tests count toward the final result, as set in Grading." : undefined} checked={rules.includeClassTests} onCheckedChange={(includeClassTests) => set({ includeClassTests })} />
      <RuleToggleRow className="py-2" title="Grace marks up to 2 for borderline" description={detailed ? "A student short of the pass marks by 2 or less passes the subject." : undefined} checked={rules.graceMarks > 0} onCheckedChange={(on) => set({ graceMarks: on ? 2 : 0 })} />
      <RuleToggleRow className="py-2" title={`Lock marks entry ${rules.lockAfterDays} days after the last exam`} description={detailed ? "Teachers can't change marks after this; you can unlock with a reason." : undefined} checked={rules.lockAfterDays > 0} onCheckedChange={(on) => set({ lockAfterDays: on ? 3 : 0 })} />
      {detailed && (
        <div className="grid gap-5 pt-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-fg">Grace marks</p>
            <NumberStepper value={rules.graceMarks} onChange={(graceMarks) => set({ graceMarks })} min={0} max={5} label="Grace marks" suffix="marks" />
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-fg">Lock marks after</p>
            <NumberStepper value={rules.lockAfterDays} onChange={(lockAfterDays) => set({ lockAfterDays })} min={0} max={14} label="Lock marks after" suffix="days" />
          </div>
        </div>
      )}
    </Card>
  );
}

type SetterRow = ExamDraft["setters"][number];

function SettersStep({ draft, reference, update }: { draft: ExamDraft; reference: ExamReference; update: (p: Partial<ExamDraft>) => void }) {
  const subject = new Map(reference.subjects.map((s) => [s.id, s]));
  const setRow = (row: SetterRow, patch: Partial<SetterRow>) => update({ setters: draft.setters.map((s) => (s.classId === row.classId && s.subjectId === row.subjectId ? { ...s, ...patch } : s)) });
  const columns: DataTableColumn<SetterRow>[] = [
    {
      key: "paper",
      card: "title",
      header: "Subject + Class",
      sortValue: (r) => `${r.classId.padStart(4, "0")}${r.subjectId}`,
      render: (r) => (
        <span className="flex items-center gap-2 font-medium text-fg">
          <SubjectDot colorIndex={subject.get(r.subjectId)?.colorIndex ?? 10} />
          {subject.get(r.subjectId)?.name} · Class {r.classId.slice(1)}
        </span>
      ),
    },
    {
      key: "setter",
      card: "full",
      header: "Paper Setter",
      render: (r) => (
        <PremiumSelect
          aria-label={`Setter for Class ${r.classId.slice(1)} ${subject.get(r.subjectId)?.name}`}
          className="w-full sm:w-56"
          value={r.teacherId ?? ""}
          placeholder="Choose a teacher"
          invalid={!r.teacherId}
          onChange={(teacherId) => setRow(r, { teacherId })}
          options={teacherOptions(reference, r.subjectId)}
        />
      ),
    },
    {
      key: "deadline",
      card: "full",
      header: "Deadline",
      render: (r) => <DateInput aria-label={`Deadline for Class ${r.classId.slice(1)} ${subject.get(r.subjectId)?.name}`} className="w-full sm:w-44" value={r.deadline} max={draft.startDate} onChange={(e) => setRow(r, { deadline: e.target.value })} />,
    },
  ];
  const missing = draft.setters.filter((s) => !s.teacherId).length;
  return (
    <Card
      title="Paper Setters & Deadlines"
      wrapHeader
      icon={UsersRound}
      subtitle={`${draft.setters.length} papers · assigned from Teacher Assignments${missing ? ` · ${missing} without a setter` : ""}`}
      actions={
        <Button
          variant="outline"
          size="sm"
          shape="pill"
          onClick={() => {
            update({ setters: examService.defaultSetters(draft.classIds, draft.setups, draft.papersDeadline) });
            toast.success("Setters re-assigned from Teacher Assignments.");
          }}
        >
          <Wand2 aria-hidden />
          Auto-assign again
        </Button>
      }
    >
      <DataTable caption="Paper setters and deadlines" columns={columns} rows={draft.setters} rowKey={(r) => `${r.classId}-${r.subjectId}`} pageSize={12} density="compact" minWidth="min-w-[40rem]" cardsOnPhone empty={{ title: "Choose classes first", icon: UsersRound }} />
    </Card>
  );
}

function ReviewStep({ draft, onEdit }: { draft: ExamDraft; onEdit: (step: number) => void }) {
  const problems = examService.draftProblems(draft);
  const included = draft.setups.filter((s) => s.included && draft.classIds.includes(s.classId));
  const rules = [
    draft.rules.separatePass ? "Theory and practical passed separately" : "Pass on the total",
    draft.rules.includeClassTests ? "Class tests count toward the result" : "Class tests don't count",
    draft.rules.graceMarks ? `Grace marks up to ${draft.rules.graceMarks}` : "No grace marks",
    draft.rules.lockAfterDays ? `Marks lock ${draft.rules.lockAfterDays} days after the last exam` : "Marks don't lock automatically",
  ];
  const section = (title: string, step: number, body: React.ReactNode) => (
    <div className="flex items-start justify-between gap-4 border-b border-border py-4 last:border-b-0">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-fg">{title}</p>
        <div className="mt-1 text-sm text-fg-muted">{body}</div>
      </div>
      <Button variant="link" size="sm" onClick={() => onEdit(step)}>
        Edit
      </Button>
    </div>
  );
  return (
    <Card title="Review & Create" icon={ClipboardList}>
      {problems.length > 0 && (
        <Callout tone="danger" title="Fix these before creating" className="mb-4">
          <ul className="list-disc pl-5">
            {problems.map((p) => (
              <li key={p.message}>{p.message}</li>
            ))}
          </ul>
        </Callout>
      )}
      {section("Basics", 0, `${draft.name || "Untitled exam"} · ${draft.startDate && draft.endDate ? formatRange(draft.startDate, draft.endDate, true) : "no dates"} · ${draft.weightage}% of the final result`)}
      {section("Classes & Subjects", 1, `${classesLabel(draft.classIds)} · ${included.length + (draft.practicalPapers ?? 0)} papers`)}
      {section("Marks & Rules", 2, rules.join(" · "))}
      {section("Paper Setters", 3, `${draft.setters.filter((s) => s.teacherId).length} of ${draft.setters.length} assigned · due ${draft.papersDeadline ? formatDay(draft.papersDeadline) : "—"}`)}
      <p className="pt-4 text-sm text-fg-muted">
        Creating the exam assigns the papers, schedules reminders before the deadline and starts its lifecycle. The routine and seating are generated later, when you're ready.
      </p>
    </Card>
  );
}

/* ── Summary ──────────────────────────────────────────────────────────── */

function SummaryCard({ draft, reference, reached }: { draft: ExamDraft; reference: ExamReference; reached: number }) {
  const classes = reference.classes.filter((c) => draft.classIds.includes(c.id));
  const sections = classes.reduce((n, c) => n + c.sections.length, 0);
  const students = classes.reduce((n, c) => n + c.sections.reduce((m, s) => m + s.students, 0), 0);
  const included = draft.setups.filter((s) => s.included && draft.classIds.includes(s.classId));
  const subjects = new Set(included.map((s) => s.subjectId)).size;
  const unassigned = draft.setters.filter((s) => !s.teacherId).length;
  const checks = [
    { label: "Classes selected", ok: draft.classIds.length > 0 },
    { label: "Subjects configured", ok: draft.classIds.length > 0 && draft.classIds.every((c) => included.some((s) => s.classId === c)) },
    { label: "Marks and rules set", ok: reached >= 2 || (draft.classIds.length > 0 && included.every((s) => s.passTheory <= s.theoryFM && s.passPractical <= s.practicalFM)) },
    // Only worth a line when something is missing.
    ...(unassigned ? [{ label: `${unassigned} papers need a setter`, ok: false }] : []),
  ];
  const facts: { icon: typeof CalendarDays; text: string }[] = [
    { icon: CalendarDays, text: draft.startDate && draft.endDate ? formatRange(draft.startDate, draft.endDate, true) : "No dates yet" },
    { icon: UsersRound, text: draft.classIds.length ? `${classesLabel(draft.classIds)} · ${sections} sections` : "No classes yet" },
    { icon: BookOpen, text: `Subjects ${subjects}` },
    { icon: FileText, text: `Total papers ${included.length + (draft.practicalPapers ?? 0)}` },
    { icon: UsersRound, text: `Students ${formatNumber(students)}` },
  ];
  return (
    <Card title="Exam Summary" icon={FileText} className="h-full">
      <p className="text-2xl font-semibold tracking-tight text-fg">{draft.name.trim() || "Untitled exam"}</p>
      <StatusChip tone="brand" size="md" className="mt-2 gap-1.5">
        <Trophy className="h-3.5 w-3.5" aria-hidden />
        Terminal
      </StatusChip>
      <ul className="mt-4 space-y-3">
        {facts.map((f) => (
          <li key={f.text} className="flex items-center gap-3 text-base text-fg">
            <f.icon className="h-5 w-5 text-fg" aria-hidden />
            {f.text}
          </li>
        ))}
      </ul>
      <ul className="mt-4 space-y-2.5 border-t border-border pt-4" aria-label="Checklist">
        {checks.map((c) => (
          <li key={c.label} className="flex items-center gap-2.5 text-sm">
            <span className={cn("flex h-5 w-5 items-center justify-center rounded-control", c.ok ? "bg-primary text-primary-foreground" : "border border-border text-fg-muted")}>
              {c.ok ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Lock className="h-3 w-3" aria-hidden />}
            </span>
            <span className={c.ok ? "text-fg" : "text-fg-muted"}>{c.label}</span>
            <span className="sr-only">{c.ok ? "done" : "not yet"}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
