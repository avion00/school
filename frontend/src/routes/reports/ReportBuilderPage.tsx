import { useEffect, useRef, useState, type FormEvent } from "react";
import { useFeature } from "@/hooks/useFeature";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, CalendarClock, Eye, FileText, Info, ListChecks, Pencil, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { ColumnChart } from "@/components/charts/ColumnChart";
import { FieldStep, LayoutStep, RuleStep, TopicStep } from "@/components/reports/BuilderSteps";
import { formatCell, formatValue, isNumericColumn } from "@/components/reports/meta";
import { ScheduleDialog } from "@/components/reports/ReportDialogs";
import { ReportsPage } from "@/components/reports/ReportsPage";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { Stepper } from "@/components/ui/Stepper";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { TableSkeleton } from "@/components/ui/DataTable";
import { useBuilderPreview, useDescribeReport, useSavedReport, useSaveReport, useSaveSchedule } from "@/hooks/reports/useReports";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { useUrlState } from "@/hooks/useUrlState";
import { fadeIn, stepSlide } from "@/lib/motion";
import { emptySpec, normaliseSpec, specProblems, subjectOf, suggestTitle, TOPICS } from "@/lib/reports/builder";
import type { BuilderSpec, ReportRow, SavedReport } from "@/types/reports";
import { formatNumber } from "@/lib/format";

const STEPS = [
  { id: "about", label: "What is it about?" },
  { id: "show", label: "What should it show?" },
  { id: "which", label: "Which ones?" },
  { id: "look", label: "How should it look?" },
];

function Preview({ spec, onTitle, onChart }: { spec: BuilderSpec; onTitle: (title: string) => void; onChart: (on: boolean) => void }) {
  const debounced = useDebouncedValue(spec, 300);
  const query = useBuilderPreview(debounced);
  const staff = subjectOf(spec) === "staff";
  return (
    <Card title="Live Preview" icon={Eye} iconStyle="tile">
      <div className="space-y-3">
        <label className="flex items-center gap-2 rounded-control border border-border px-3 focus-within:ring-2 focus-within:ring-primary/60">
          <span className="sr-only">Report name</span>
          <input value={spec.title} placeholder={spec.topics.length ? suggestTitle(spec) : "Your report"} onChange={(e) => onTitle(e.target.value)} className="h-10 min-w-0 flex-1 bg-transparent text-base font-medium text-fg placeholder:text-fg focus:outline-none" />
          <Pencil className="h-4 w-4 text-fg-muted" aria-hidden />
        </label>
        <AsyncContent query={query} skeleton={<TableSkeleton rows={6} />} empty={{ title: "Your preview appears here", description: "Choose what the report is about.", icon: Eye }}>
          {(data) => {
            if (!data) return null;
            const columns: DataTableColumn<ReportRow>[] = data.columns.map((c, i) => ({
              key: c.key,
              header: c.label,
              align: isNumericColumn(c.type) ? "right" : "left",
              card: i === 0 ? "title" : undefined,
              render: (r) => (c.type === "percent" ? <StatusChip tone="warning">{formatCell(r.cells[c.key], c.type)}</StatusChip> : <span className="tabular">{formatCell(r.cells[c.key], c.type)}</span>),
            }));
            const noun = data.subject === "staff" ? "staff" : "students";
            return (
              <motion.div key={JSON.stringify([data.columns.map((c) => c.key), data.total])} variants={fadeIn} initial="hidden" animate="show" className="space-y-3">
                <p className="text-sm text-fg-muted" aria-live="polite">
                  Showing {data.rows.length < data.total ? `the first ${data.rows.length} of ` : ""}
                  {formatNumber(data.total)} {noun} · updates as you go
                </p>
                {data.total ? (
                  <DataTable empty={{ title: "No rows for these choices", description: "Change the filters or add columns." }} caption={data.title} density="tight" ruled cardsOnPhone columns={columns} rows={data.rows} rowKey={(r) => r.id} />
                ) : (
                  <EmptyState compact icon={ListChecks} title={`No ${noun} match`} description="Loosen a condition in step 3." />
                )}
                {spec.layout !== "table" && data.chart && (
                  <ColumnChart title={data.chart.title} data={data.chart.points.map((p) => ({ label: p.label.split(" ")[0], value: p.value, fullLabel: p.label }))} formatValue={(v) => formatValue(v, data.chart!.unit, true)} height={90} defaultActive={-1} />
                )}
              </motion.div>
            );
          }}
        </AsyncContent>
        <label className="flex items-center gap-3 text-sm text-fg">
          <Switch checked={spec.layout !== "table"} onCheckedChange={onChart} />
          Also show a chart
        </label>
        <p className="flex items-start gap-2 rounded-tile bg-primary-soft p-3 text-sm text-fg">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
          You can find this later in My Reports, run it any time, or have it emailed every month{staff ? " to the Principal" : ""}.
        </p>
      </div>
    </Card>
  );
}

function Builder({ saved }: { saved: SavedReport | null }) {
  const [url, setUrl] = useUrlState({ step: "1", ask: "" });
  const navigate = useNavigate();
  const initial = useRef(saved?.spec ? { ...saved.spec, title: saved.name } : emptySpec());
  const [spec, setSpec] = useState<BuilderSpec>(initial.current);
  const [text, setText] = useState(url.ask);
  const [flash, setFlash] = useState(0);
  const [scheduling, setScheduling] = useState<SavedReport | null>(null);
  const describe = useDescribeReport();
  const save = useSaveReport();
  const schedule = useSaveSchedule();

  const step = Math.min(4, Math.max(1, Number(url.step) || 1)) - 1;
  const previousStep = useRef(step);
  const direction = step >= previousStep.current ? 1 : -1;
  useEffect(() => {
    previousStep.current = step;
  }, [step]);

  const dirty = JSON.stringify(spec) !== JSON.stringify(initial.current);
  const { blocker, allowNextNavigation } = useUnsavedChangesGuard(dirty);
  const problems = specProblems(normaliseSpec(spec));
  const go = (i: number) => setUrl({ step: String(i + 1) });
  const reachable = (i: number) => i === 0 || (spec.topics.length > 0 && (i === 1 || spec.fields.length > 0));

  const build = (sentence: string) => {
    if (!sentence.trim()) return;
    // Awaited rather than passed as a callback, so it also runs for words that arrive with the page.
    void describe.mutateAsync(sentence).then(
      (result) => {
        if (!result) {
          toast.error("I couldn't work that out.", { description: "Try naming what to show, e.g. “students below 80% attendance with parent phone numbers”." });
          return;
        }
        setSpec(result.spec);
        setFlash((n) => n + 1);
        setUrl({ step: "2", ask: "" });
        toast.success("Filled in for you.", { description: result.understood.map((u) => u.label).join(" · ") });
      },
      () => toast.error("Couldn't build the report. Try again."),
    );
  };
  // Arriving from the library's search: fill the steps from those words.
  // Started a tick after mounting, so it belongs to the component that stays (development mounts twice).
  const arrivedWith = useRef(url.ask);
  const buildRef = useRef(build);
  buildRef.current = build;
  useEffect(() => {
    if (!arrivedWith.current) return;
    const id = window.setTimeout(() => buildRef.current(arrivedWith.current), 0);
    return () => window.clearTimeout(id);
  }, []);

  const persist = (then: (r: SavedReport) => void) => {
    if (problems.length) {
      toast.error(problems[0]);
      return;
    }
    save.mutate(
      { id: saved?.id, name: spec.title.trim() || suggestTitle(spec), reportId: "custom", filters: {}, spec },
      { onSuccess: (r) => r && then(r) },
    );
  };
  const open = (r: SavedReport) => {
    allowNextNavigation();
    navigate(`/reports/run/${r.reportId}`);
  };

  const about = TOPICS.filter((t) => spec.topics.includes(t.id)).map((t) => t.label).join(" + ");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    build(text);
  };
  const newBuilder = useFeature("new-report-builder");

  return (
    <ReportsPage
      crumbs={[{ label: "Reports Library", to: "/reports/library" }, { label: saved ? "Edit Custom Report" : "Create Custom Report" }]}
      title={saved ? "Edit Your Report" : "Create Your Own Report"}
      description={newBuilder ? "The new report builder (early access): answer 4 simple questions. The preview updates as you go." : "Answer 4 simple questions. The preview updates as you go."}
      actions={
        <>
          <Button asChild variant="outline-primary" size="lg" shape="pill">
            <Link to={saved ? "/reports/mine" : "/reports/library"}>Cancel</Link>
          </Button>
          <Button permission="reports.create"
            variant="outline-primary"
            size="lg"
            shape="pill"
            disabled={problems.length > 0}
            onClick={() =>
              persist((r) => {
                // The saved report is what gets scheduled; no unsaved changes remain.
                initial.current = spec;
                setScheduling(r);
              })
            }
          >
            <CalendarClock aria-hidden /> Schedule
          </Button>
          <Button permission="reports.create" size="lg" shape="pill" loading={save.isPending} disabled={problems.length > 0} onClick={() => persist((r) => { toast.success("Saved to My Reports."); open(r); })}>
            Save Report
          </Button>
        </>
      }
    >
      <Stepper steps={STEPS} current={step} onStepClick={go} reachable={reachable} completed={spec.fields.length ? [0, 1] : []} size="lg" />

      <form onSubmit={submit} className="flex flex-wrap items-center gap-3 rounded-pill border border-ai/20 bg-ai-light px-5 py-2 focus-within:ring-2 focus-within:ring-ai/50">
        <Sparkles className="h-5 w-5 shrink-0 text-ai" aria-hidden />
        <input
          aria-label="Or just describe it"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Or just describe it: “students below 80% attendance with parent phone numbers”"
          className="h-9 min-w-0 flex-1 bg-transparent text-sm text-fg placeholder:text-fg-muted focus:outline-none"
        />
        <Button type="submit" variant="ai" size="sm" shape="pill" loading={describe.isPending} disabled={!text.trim()}>
          Build it
        </Button>
      </form>

      <div className="grid grid-cols-1 items-start gap-grid xl:grid-cols-2">
        <Card title={STEPS[step].label} icon={FileText} iconStyle="tile" className="overflow-hidden">
          <div className="space-y-4">
            {step > 0 && spec.topics.length > 0 && (
              <p className="flex flex-wrap items-center justify-between gap-2 rounded-tile bg-primary-soft px-3 py-2 text-sm text-fg">
                <span className="flex items-center gap-2">
                  <Info className="h-4 w-4 text-primary" aria-hidden /> About: {about}
                </span>
                <button type="button" className="font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60" onClick={() => go(0)}>
                  Change
                </button>
              </p>
            )}
            <AnimatePresence mode="popLayout" initial={false} custom={direction}>
              <motion.div key={step} custom={direction} variants={stepSlide} initial="hidden" animate="show" exit="exit">
                {step === 0 && <TopicStep spec={spec} onChange={setSpec} />}
                {step === 1 && <FieldStep spec={spec} onChange={setSpec} flash={flash} />}
                {step === 2 && <RuleStep spec={spec} onChange={setSpec} />}
                {step === 3 && <LayoutStep spec={spec} onChange={setSpec} />}
              </motion.div>
            </AnimatePresence>
            <div className="flex flex-wrap justify-between gap-3 border-t border-border pt-4">
              <Button variant="outline-primary" size="lg" shape="pill" disabled={step === 0} onClick={() => go(step - 1)}>
                <ArrowLeft aria-hidden /> Back
              </Button>
              {step < 3 ? (
                <Button size="lg" shape="pill" disabled={!reachable(step + 1)} onClick={() => go(step + 1)}>
                  Next: {STEPS[step + 1].label} <ArrowRight aria-hidden />
                </Button>
              ) : (
                <Button permission="reports.create" size="lg" shape="pill" loading={save.isPending} disabled={problems.length > 0} onClick={() => persist((r) => { toast.success("Saved to My Reports."); open(r); })}>
                  Save and run
                </Button>
              )}
            </div>
          </div>
        </Card>
        <Preview spec={spec} onTitle={(title) => setSpec((s) => ({ ...s, title }))} onChart={(on) => setSpec((s) => normaliseSpec({ ...s, layout: on ? "both" : "table" }))} />
      </div>

      {scheduling && (
        <ScheduleDialog
          reportId={scheduling.reportId}
          reportName={scheduling.name}
          filters={{}}
          pending={schedule.isPending}
          onClose={() => open(scheduling)}
          onSave={(input) =>
            schedule.mutate(input, {
              onSuccess: () => {
                toast.success("Saved and scheduled.");
                allowNextNavigation();
                navigate("/reports/mine?tab=scheduled");
              },
            })
          }
        />
      )}
      <ConfirmDialog
        open={blocker.state === "blocked"}
        onOpenChange={(o) => !o && blocker.state === "blocked" && blocker.reset()}
        variant="danger"
        title="Leave without saving?"
        description="Your report choices will be lost."
        confirmLabel="Leave"
        cancelLabel="Stay"
        onConfirm={() => blocker.state === "blocked" && blocker.proceed()}
      />
    </ReportsPage>
  );
}

/** /reports/builder and /reports/builder/:savedId */
export function ReportBuilderPage() {
  const { savedId } = useParams();
  const saved = useSavedReport(savedId);
  if (savedId && saved.isPending) {
    return (
      <ReportsPage crumbs={[{ label: "Edit Custom Report" }]} title="Edit Your Report">
        <Card className="p-card">
          <TableSkeleton rows={6} />
        </Card>
      </ReportsPage>
    );
  }
  if (savedId && !saved.data?.spec) {
    return (
      <ReportsPage crumbs={[{ label: "Edit Custom Report" }]} title="Edit Your Report">
        <Card className="p-card">
          <EmptyState icon={FileText} title="That saved report no longer exists" action={<Button asChild shape="pill"><Link to="/reports/mine">Open My Reports</Link></Button>} />
        </Card>
      </ReportsPage>
    );
  }
  return <Builder key={savedId ?? "new"} saved={saved.data ?? null} />;
}
