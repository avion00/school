import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Award, Calculator, Check, Eye, MessageSquareText, RotateCcw, ShieldCheck, Sparkles, Trophy, UsersRound } from "lucide-react";
import { toast } from "sonner";

import { AISuggestionRow } from "@/components/ai/AISuggestionRow";
import { DonutChart } from "@/components/charts/DonutChart";
import { ExamPage } from "@/components/exams/ExamPage";
import { GradeBandEditor, GradePreview, GradeScaleBand } from "@/components/exams/Grades";
import { weightStyle } from "@/components/exams/meta";
import { SettingsLayout, type SettingsSection } from "@/components/layout/SettingsLayout";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { ErrorState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/input";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { UnsavedChangesBar } from "@/components/ui/UnsavedChangesBar";
import { useGrading, useGradingCheck, useResetGrading, useSaveGrading } from "@/hooks/exams/useExamWorkflows";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { useUrlState } from "@/hooks/useUrlState";
import { DESCRIPTIVE_BANDS, NEB_BANDS, validateScheme } from "@/lib/exams/grading";
import { cn } from "@/lib/utils";
import { examService } from "@/services/examService";
import type { GradeBand, GradingSettings, GradingType } from "@/types/exam";
import { useDraftSnapshot } from "@/hooks/useDraftSnapshot";
import { classOptions } from "@/services/academicsStore";

type Section = "scale" | "pass" | "calculation" | "ranking" | "remarks";

const SECTIONS: SettingsSection<Section>[] = [
  { id: "scale", label: "Grade Scale", icon: Award },
  { id: "pass", label: "Pass Rules", icon: ShieldCheck },
  { id: "calculation", label: "Result Calculation", icon: Calculator },
  { id: "ranking", label: "Ranking", icon: Trophy },
  { id: "remarks", label: "Remarks", icon: MessageSquareText },
];

/** Presets when the scheme type changes (letter grade keeps its own bands). */
const PRESET: Record<GradingType, GradeBand[]> = {
  "letter-gpa": NEB_BANDS,
  descriptive: DESCRIPTIVE_BANDS,
  percentage: NEB_BANDS.map((b) => ({ ...b, grade: `${b.min}–${b.max}%`, gradePoint: 0 })),
  division: [
    { grade: "Distinction", min: 80, max: 100, gradePoint: 0, remark: "Distinction", tone: "grade-a-plus" },
    { grade: "First", min: 60, max: 79, gradePoint: 0, remark: "First Division", tone: "grade-a" },
    { grade: "Second", min: 45, max: 59, gradePoint: 0, remark: "Second Division", tone: "grade-b" },
    { grade: "Third", min: 32, max: 44, gradePoint: 0, remark: "Third Division", tone: "grade-c" },
    { grade: "Fail", min: 0, max: 31, gradePoint: 0, remark: "Fail", tone: "grade-ng" },
  ],
};

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't save the grading.");

/** Exams › Grading System (design image 10). */
export function GradingPage() {
  const saved = useGrading();
  if (saved.isPending) return <PageSkeleton variant="form" />;
  if (saved.isError || !saved.data)
    return (
      <Card className="p-card">
        <ErrorState onRetry={() => void saved.refetch()} />
      </Card>
    );
  return <Editor initial={saved.data} />;
}

function Editor({ initial }: { initial: GradingSettings }) {
  const [url, setUrl] = useUrlState({ section: "scale" });
  const section = (SECTIONS.some((s) => s.id === url.section) ? url.section : "scale") as Section;
  const [base, setBase] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [schemeId, setSchemeId] = useState(initial.schemes[0]?.id ?? "");
  const [marks, setMarks] = useState(78);
  const [confirmReset, setConfirmReset] = useState(false);
  const save = useSaveGrading();
  const reset = useResetGrading();
  const dirty = JSON.stringify(draft) !== JSON.stringify(base);
  useDraftSnapshot("grading", dirty ? draft : null, setDraft);
  const { blocker } = useUnsavedChangesGuard(dirty);
  const problems = useMemo(() => examService.gradingProblems(draft), [draft]);
  const check = useGradingCheck(problems);
  const scheme = draft.schemes.find((s) => s.id === schemeId) ?? draft.schemes[0];
  const issues = useMemo(() => (scheme ? validateScheme(scheme) : []), [scheme]);
  const total = draft.weights.reduce((n, w) => n + w.pct, 0);
  useEffect(() => setBase(initial), [initial]);

  /** "Classes 1–3" for a scheme ("No classes" when none use it). */
  const rangeOf = (ids: string[]) => {
    const grades = ids.map((c) => Number(c.slice(1)));
    if (!grades.length) return "No classes";
    const [lo, hi] = [Math.min(...grades), Math.max(...grades)];
    return lo === hi ? `Class ${lo}` : `Classes ${lo}–${hi}`;
  };
  const typeOptions: { value: GradingType; label: string }[] = [
    { value: "letter-gpa", label: "Letter Grade (GPA)" },
    { value: "percentage", label: "Percentage" },
    { value: "division", label: "Division" },
  ];
  // The descriptive scale of the early classes is a choice only while it is open.
  if (scheme?.type === "descriptive") typeOptions.push({ value: "descriptive", label: "Descriptive" });
  const patchScheme = (patch: Partial<typeof scheme>) => setDraft((d) => ({ ...d, schemes: d.schemes.map((s) => (s.id === scheme.id ? { ...s, ...patch } : s)) }));
  const split = Math.max(0, ...(draft.schemes.find((s) => s.type === "descriptive")?.appliesTo ?? []).map((c) => Number(c.slice(1))));
  const setSplit = (n: number) =>
    setDraft((d) => ({
      ...d,
      schemes: d.schemes.map((s) => ({ ...s, appliesTo: classOptions().map((c) => c.value).filter((c) => (s.type === "descriptive" ? Number(c.slice(1)) <= n : Number(c.slice(1)) > n)) })),
    }));

  const onSave = () => {
    if (!dirty) return toast.info("Nothing to save — the grading is up to date.");
    if (problems.length) return toast.error(problems[0]);
    save.mutate(draft, {
      onSuccess: (r) => {
        setBase(draft);
        toast.success("Grading saved.", {
          description: [
            r?.recalculated.length ? `${r.recalculated.join(", ")} recalculated (${r.changedStudents} students changed).` : "No unpublished results to recalculate.",
            r?.publishedWouldChange ? `Published results stay as published — ${r.publishedWouldChange} would change if re-published.` : "",
          ]
            .filter(Boolean)
            .join(" "),
        });
      },
      onError: (e) => toast.error(errorText(e)),
    });
  };

  return (
    <ExamPage
      title="Grading System"
      description="Define grades, GPA and pass rules — results are calculated automatically."
      crumbs={[{ label: "Grading" }]}
      className={dirty ? "pb-20" : undefined}
      actions={
        <>
          <Button variant="outline-primary" size="lg" shape="pill" onClick={() => setConfirmReset(true)} loading={reset.isPending}>
            <RotateCcw aria-hidden />
            Reset to Default
          </Button>
          <Button size="lg" shape="pill" onClick={onSave} loading={save.isPending}>
            <Check aria-hidden />
            Save Grading
          </Button>
        </>
      }
    >
      <SettingsLayout
        sections={SECTIONS}
        active={section}
        onChange={(s) => setUrl({ section: s })}
        label="Grading settings"
        footer={
          <>
            {section === "scale" && scheme && (
              <div className="grid gap-grid md:grid-cols-2 min-[1200px]:grid-cols-[minmax(0,10fr)_minmax(0,15fr)_minmax(0,10fr)]">
                <Card title="Apply To" icon={UsersRound}>
                  <ul className="space-y-2 text-sm">
                    {[...draft.schemes]
                      .sort((a, b) => Number(a.type !== "descriptive") - Number(b.type !== "descriptive"))
                      .map((s) => (
                        <li key={s.id} className="flex items-center justify-between gap-3">
                          <span className="font-medium text-fg">{rangeOf(s.appliesTo)}</span>
                          <button
                            type="button"
                            aria-pressed={s.id === scheme.id}
                            aria-label={`Edit the ${s.name} scale (${rangeOf(s.appliesTo)})`}
                            onClick={() => setSchemeId(s.id)}
                            className={cn(
                              "rounded-pill px-3 py-0.5 text-xs font-medium transition-[box-shadow,transform] duration-fast active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                              s.type === "descriptive" ? "bg-info-soft text-info" : "bg-success-soft text-success",
                              s.id === scheme.id ? "ring-2 ring-primary/50" : "hover:ring-1 hover:ring-border",
                            )}
                          >
                            {s.name}
                          </button>
                        </li>
                      ))}
                  </ul>
                  <div className="mt-2 flex items-center justify-between gap-3 border-t border-border pt-2">
                    <span className="text-xs text-fg-muted">Descriptive up to class</span>
                    <NumberStepper value={split} onChange={setSplit} min={0} max={9} label="Descriptive grading up to class" />
                  </div>
                </Card>
                <Card title="Result Calculation" icon={Calculator} arrow={{ label: "Edit weightage", onClick: () => setUrl({ section: "calculation" }) }}>
                  <ol className="flex items-stretch gap-1">
                    {draft.weights.map((w, i) => (
                      <li key={w.id} className="flex min-w-0 flex-1 items-center gap-1">
                        {i > 0 && <ArrowRight className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden />}
                        <span className={cn("flex min-w-0 flex-1 flex-col items-center rounded-tile px-1 py-1.5 text-center", weightStyle(i).soft)}>
                          <span className="max-w-full text-xs leading-tight text-fg" title={w.label}>
                            {w.label.replace(" Terminal", "")}
                          </span>
                          <span className="text-lg font-semibold tabular text-fg">{w.pct}%</span>
                        </span>
                      </li>
                    ))}
                  </ol>
                  <div aria-hidden className="mx-6 mt-1 h-2 rounded-b-control border-x border-b border-border" />
                  <p className={cn("mt-1 flex items-center justify-center gap-1.5 text-sm font-semibold", total === 100 ? "text-success" : "text-danger")} aria-live="polite">
                    = {total}% {total === 100 ? <Check className="h-4 w-4" aria-label="adds up" /> : "(must be 100%)"}
                  </p>
                </Card>
                <Card title="Live Preview" icon={Eye} className="md:col-span-2 min-[1200px]:col-span-1">
                  <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
                    <label className="space-y-1">
                      <span className="text-xs text-fg-muted">Marks</span>
                      <span className="flex items-center gap-2">
                        <Input type="number" min={0} max={100} value={marks} onChange={(e) => setMarks(Math.max(0, Math.min(100, Number(e.target.value) || 0)))} className="w-20 text-center text-lg font-semibold tabular" aria-label="Marks out of 100" />
                        <span className="text-sm text-fg-muted">/ 100</span>
                      </span>
                    </label>
                    <GradePreview scheme={scheme} marks={marks} />
                  </div>
                </Card>
              </div>
            )}
            {check.data && (
              <Card variant="ai" className="px-card py-2" aria-live="polite">
                <AISuggestionRow icon={Sparkles} text={check.data.text} appearance="plain" />
              </Card>
            )}
          </>
        }
      >
        {section === "scale" && scheme && (
          <>
            <Card
              title="Grade Scale"
              icon={Award}
              actions={
                <SegmentedControl
                  ariaLabel="Scheme type"
                  size="xs"
                  value={scheme.type}
                  onChange={(t) => patchScheme({ type: t, bands: PRESET[t].map((b) => ({ ...b })), name: t === "letter-gpa" ? "Letter Grade (GPA)" : t === "percentage" ? "Percentage" : t === "division" ? "Division" : "Descriptive (no GPA)" })}
                  options={typeOptions}
                />
              }
            >
              <GradeScaleBand bands={scheme.bands} />
              <div className="mt-2">
                <GradeBandEditor scheme={scheme} issues={issues} onChange={(bands) => patchScheme({ bands })} />
              </div>
            </Card>

          </>
        )}

        {section === "pass" && (
          <Card title="Pass Rules" icon={ShieldCheck}>
            <RuleToggleRow title="Students need pass marks in theory and practical separately" checked={draft.pass.separate} onCheckedChange={(separate) => setDraft((d) => ({ ...d, pass: { ...d.pass, separate } }))} />
            <RuleToggleRow title="One failed subject fails the exam" checked={draft.pass.failIfAnySubjectFails} onCheckedChange={(failIfAnySubjectFails) => setDraft((d) => ({ ...d, pass: { ...d.pass, failIfAnySubjectFails } }))} />
            <RuleToggleRow title="Absent in a subject counts as failed" checked={draft.pass.absentIsFail} onCheckedChange={(absentIsFail) => setDraft((d) => ({ ...d, pass: { ...d.pass, absentIsFail } }))} />
            <div className="flex items-center justify-between gap-3 py-3">
              <span className="text-sm font-medium text-fg">Grace marks for borderline cases</span>
              <NumberStepper value={draft.pass.graceMarks} onChange={(graceMarks) => setDraft((d) => ({ ...d, pass: { ...d.pass, graceMarks } }))} min={0} max={5} label="Grace marks" suffix="marks" />
            </div>
          </Card>
        )}

        {section === "calculation" && (
          <Card title="Result Calculation" icon={Calculator} subtitle="Each part's share of the final result">
            <div className="grid items-center gap-6 md:grid-cols-[14rem_minmax(0,1fr)]">
              <DonutChart bare title="Final result weightage" height={200} data={draft.weights.map((w, i) => ({ label: w.label, value: w.pct, color: weightStyle(i).color }))} center={{ value: `${total}%`, label: "Final Result" }} valueFormatter={(v) => `${v}%`} />
              <ul className="space-y-3">
                {draft.weights.map((w, i) => (
                  <li key={w.id} className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-sm text-fg">
                      <span aria-hidden className={cn("h-2.5 w-2.5 rounded-pill", weightStyle(i).dot)} />
                      {w.label}
                    </span>
                    <NumberStepper value={w.pct} onChange={(pct) => setDraft((d) => ({ ...d, weights: d.weights.map((x) => (x.id === w.id ? { ...x, pct } : x)) }))} min={0} max={100} step={5} suffix="%" label={`${w.label} share`} />
                  </li>
                ))}
              </ul>
            </div>
            {total !== 100 && (
              <Callout tone="danger" title="Must add up to 100%" className="mt-4">
                It's {total}% now.
              </Callout>
            )}
          </Card>
        )}

        {section === "ranking" && (
          <Card title="Ranking" icon={Trophy}>
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm font-medium text-fg">Rank by</span>
                <SegmentedControl ariaLabel="Rank by" value={draft.ranking.by} onChange={(by) => setDraft((d) => ({ ...d, ranking: { ...d.ranking, by } }))} options={[{ value: "gpa", label: "GPA" }, { value: "percentage", label: "Percentage" }]} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm font-medium text-fg">Rank within</span>
                <SegmentedControl ariaLabel="Rank within" value={draft.ranking.scope} onChange={(scope) => setDraft((d) => ({ ...d, ranking: { ...d.ranking, scope } }))} options={[{ value: "section", label: "Section" }, { value: "class", label: "Whole class" }]} />
              </div>
              <RuleToggleRow title="Rank students who failed" description="Off: they get no rank (shown as —)." checked={draft.ranking.rankFailed} onCheckedChange={(rankFailed) => setDraft((d) => ({ ...d, ranking: { ...d.ranking, rankFailed } }))} />
              <p className="text-xs text-fg-muted">Equal scores share a rank and the next rank is skipped (1, 2, 2, 4).</p>
            </div>
          </Card>
        )}

        {section === "remarks" && (
          <Card title="Remarks" icon={MessageSquareText}>
            <SegmentedControl ariaLabel="Remarks" value={draft.remarks.mode} onChange={(mode) => setDraft((d) => ({ ...d, remarks: { mode } }))} options={[{ value: "ai", label: "AI draft (editable)" }, { value: "manual", label: "Teachers write them" }]} />
            <p className="mt-3 text-sm text-fg-muted">{draft.remarks.mode === "ai" ? "Each report card gets a short, personal remark from the results; class teachers can edit it." : "Report cards wait for the class teacher's remark before they can be sent."}</p>
          </Card>
        )}
      </SettingsLayout>

      <UnsavedChangesBar visible={dirty} onDiscard={() => setDraft(base)} onSave={onSave} saving={save.isPending} />
      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        variant="danger"
        title="Reset grading to the default?"
        description="The NEB letter-grade scale, descriptive grading for the early classes, 20/30/40/10 weightage and the default rules. Published results don't change."
        confirmLabel="Reset"
        onConfirm={() =>
          reset.mutate(undefined, {
            onSuccess: (g) => {
              setConfirmReset(false);
              if (g) {
                setBase(g);
                setDraft(g);
              }
              toast.success("Grading reset to the default.");
            },
          })
        }
      />
      <ConfirmDialog
        open={blocker.state === "blocked"}
        onOpenChange={(o) => !o && blocker.state === "blocked" && blocker.reset()}
        variant="danger"
        title="Leave without saving?"
        description="Your grading changes will be lost."
        confirmLabel="Leave"
        cancelLabel="Stay"
        onConfirm={() => blocker.state === "blocked" && blocker.proceed()}
      />
    </ExamPage>
  );
}
