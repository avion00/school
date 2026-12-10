import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CalendarDays, ClipboardCheck, History, Layers, SlidersHorizontal, Sparkles, Wand2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { PeriodsStep, PreferencesStep, ReadinessStep, ResultPanel, RunPanel, ScopeStep, SummaryAside } from "@/components/timetable/generate/GenerateSteps";
import { PublishDialog } from "@/components/timetable/PublishDialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Callout } from "@/components/ui/Callout";
import { ErrorState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { Stepper } from "@/components/ui/Stepper";
import {
  useApplyGenerated,
  useBellSchedules,
  useGenerator,
  useLastGenerationConfig,
  usePublishTimetable,
  useTimetableMetrics,
  useTimetableReference,
  useTimetableRules,
} from "@/hooks/timetable/useTimetable";
import { useUrlState } from "@/hooks/useUrlState";
import { useMay } from "@/components/access/useAccess";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { DEFAULT_PREFERENCES, DEFAULT_TIMETABLE_RULES } from "@/lib/timetable/rulesDefaults";
import { readinessOf } from "@/lib/timetable/readiness";
import { timetableService } from "@/services/timetableService";
import type { GenerationConfig } from "@/types/timetable";

const STEPS = [
  { id: "scope", label: "Scope", icon: Layers },
  { id: "periods", label: "Periods & Days", icon: CalendarDays },
  { id: "subjects", label: "Subjects & Teachers", icon: ClipboardCheck },
  { id: "preferences", label: "Preferences", icon: SlidersHorizontal },
  { id: "review", label: "Review & Publish", icon: Sparkles },
] as const;

const TITLES = [
  { title: "Which classes?", hint: "Build the whole school, or only the classes you pick." },
  { title: "Periods and days", hint: "The week the generator fills, from the Bell Schedule." },
  { title: "Subjects and teachers", hint: "From the curriculum and Teacher Assignments. Fix gaps before you generate." },
  { title: "Your preferences", hint: "What a good week looks like for your school." },
  { title: "Review and publish", hint: "Check the result, then apply it as a draft or publish it." },
];

function freshConfig(scheduleId: string, days: GenerationConfig["days"]): GenerationConfig {
  return { sectionIds: [], keepLocked: true, scheduleId, days, preferences: { ...DEFAULT_PREFERENCES }, timeBudgetMs: 3500, seed: Math.floor(Math.random() * 1e9), startFrom: "empty" };
}

/** Timetable › Generate: a five-step wizard; the timetable builds in a Web Worker. */
export function GenerateTimetablePage() {
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const [url, update] = useUrlState({ step: "scope" });
  const step = Math.max(0, STEPS.findIndex((s) => s.id === url.step));
  const go = (i: number) => update({ step: STEPS[Math.min(STEPS.length - 1, Math.max(0, i))].id });

  const reference = useTimetableReference();
  const schedules = useBellSchedules();
  const last = useLastGenerationConfig();
  const current = useTimetableMetrics();
  const rules = useTimetableRules();
  const apply = useApplyGenerated();
  const publish = usePublishTimetable();
  const gen = useGenerator();
  const canCreate = useMay("timetable.create");
  const canPublish = useMay("timetable.approve");

  const [config, setConfig] = useState<GenerationConfig | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [applied, setApplied] = useState(false);

  // The scheduler's view of the school (cached by the service): days, periods, assignments.
  const input = useMemo(() => (reference.data ? timetableService.getGenerationInput(config ?? freshConfig("", [])) : null), [reference.data, config]);
  const ctx = input?.ctx ?? null;

  useEffect(() => {
    if (config || !ctx || !schedules.data) return;
    const regular = schedules.data.find((s) => s.type === "regular") ?? schedules.data[0];
    setConfig(freshConfig(regular?.id ?? "", ctx.days));
  }, [config, ctx, schedules.data]);

  const readiness = useMemo(() => (ctx && config ? readinessOf(ctx, config.sectionIds, config.days) : null), [ctx, config]);
  const patch = (p: Partial<GenerationConfig>) => {
    setConfig((c) => (c ? { ...c, ...p } : c));
    if (gen.status !== "idle") gen.reset();
    setApplied(false);
  };

  const start = () => {
    if (!config || !readiness) return;
    if (!readiness.ready) {
      toast.error(readiness.sections.length ? "Some classes need more periods than the week has." : "Pick at least one class.");
      go(readiness.sections.length ? 2 : 0);
      return;
    }
    const run = { ...config, seed: Math.floor(Math.random() * 1e9) };
    setConfig(run);
    setApplied(false);
    gen.start(run);
    go(4);
  };

  const loadLast = () => {
    if (!last.data) return toast.info("No earlier settings yet. They're saved when you apply a generated timetable.");
    patch({ ...last.data });
    toast.success("Loaded the settings you used last time.");
  };

  const applyDraft = async (open: boolean) => {
    if (!gen.result || !config) return false;
    try {
      if (!applied) await apply.mutateAsync({ lessons: gen.result.lessons, config });
      setApplied(true);
      if (open) {
        toast.success("Saved as a draft. Review it, then publish.");
        navigate("/timetable/class?mode=edit");
      }
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save the draft.");
      return false;
    }
  };

  if (reference.isError || schedules.isError) return <ErrorState onRetry={() => void (reference.refetch(), schedules.refetch())} />;

  const scheduleOf = (id: string) => schedules.data?.find((s) => s.id === id) ?? schedules.data?.[0] ?? null;
  const busy = apply.isPending || publish.isPending;
  const running = gen.status === "running";
  const sectionIds = readiness?.sections.map((s) => s.sectionId) ?? [];
  const completed = Array.from({ length: step }, (_, i) => i).concat(gen.status === "done" ? [4] : []);

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Timetable", to: "/timetable" }, { label: "Generate" }]}
        title="Generate Timetable"
        description="Set your preferences — the timetable builds itself in seconds."
        actions={
          <>
            <Button variant="outline" size="lg" shape="pill" onClick={loadLast} disabled={!config || running}>
              <History aria-hidden />
              Load Last Settings
            </Button>
            {canCreate && (
              <Button variant="ai" size="lg" shape="pill" onClick={start} disabled={!config || running} loading={running}>
                <Wand2 aria-hidden />
                Generate
              </Button>
            )}
          </>
        }
      />

      <Card className="p-card">
        <Stepper steps={STEPS.map((s) => ({ ...s }))} current={step} completed={completed} onStepClick={(i) => !running && go(i)} reachable={() => !running} />
      </Card>

      {!config || !ctx || !readiness || !reference.data || !schedules.data ? (
        <Skeleton className="h-[28rem] w-full rounded-card" />
      ) : step === 4 ? (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={gen.status} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0 }} transition={{ duration: DURATION.normal, ease: EASE_OUT }}>
            {gen.status === "running" ? (
              <Card>
                <RunPanel pct={gen.progress?.pct ?? 0} message={gen.progress?.message ?? "Starting…"} log={gen.log} onCancel={() => (gen.cancel(), toast.info("Generation cancelled. Nothing changed."))} />
              </Card>
            ) : gen.status === "done" && gen.result ? (
              <ResultPanel
                result={gen.result}
                current={current.data ?? null}
                reference={reference.data}
                ctx={ctx}
                schedule={scheduleOf(config.scheduleId)}
                sectionIds={sectionIds}
                busy={busy}
                canPublish={canPublish}
                onApply={() => void applyDraft(true)}
                onPublish={() => void applyDraft(false).then((ok) => ok && setPublishOpen(true))}
                onRegenerate={start}
              />
            ) : (
              <Card>
                <div className="flex flex-col items-center gap-4 px-card py-12 text-center">
                  <span className="grid h-14 w-14 place-items-center rounded-pill bg-ai-soft text-ai">
                    <Wand2 className="h-6 w-6" aria-hidden />
                  </span>
                  <div className="max-w-md space-y-1">
                    <p className="text-lg font-semibold text-fg">{gen.status === "error" ? "Generation stopped" : gen.status === "cancelled" ? "Generation cancelled" : "Ready when you are"}</p>
                    <p className="text-sm text-fg-muted">
                      {gen.status === "error"
                        ? (gen.error ?? "Something went wrong. Try again.")
                        : `${readiness.sections.length} classes, ${readiness.periods} periods a week. Nothing changes until you apply the result.`}
                    </p>
                  </div>
                  {canCreate && (
                    <Button variant="ai" size="lg" shape="pill" onClick={start}>
                      <Wand2 aria-hidden />
                      Generate
                    </Button>
                  )}
                </div>
              </Card>
            )}
          </motion.div>
        </AnimatePresence>
      ) : (
        <div className="grid gap-grid xl:grid-cols-[minmax(0,1fr)_22rem]">
          <Card className="min-w-0">
            <div className="border-b border-border px-card py-4">
              <h2 className="text-title font-semibold text-fg">{TITLES[step].title}</h2>
              <p className="mt-0.5 text-sm text-fg-muted">{TITLES[step].hint}</p>
            </div>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={step} className="p-card" initial={reduce ? false : { opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: -16 }} transition={{ duration: DURATION.normal, ease: EASE_OUT }}>
                {step === 0 && <ScopeStep reference={reference.data} config={config} onChange={patch} />}
                {step === 1 && <PeriodsStep schedules={schedules.data} ctx={ctx} config={config} onChange={patch} />}
                {step === 2 && <ReadinessStep readiness={readiness} />}
                {step === 3 && <PreferencesStep config={config} onChange={patch} />}
              </motion.div>
            </AnimatePresence>
            <div className="flex items-center gap-3 border-t border-border px-card py-4">
              <Button variant="outline" shape="pill" onClick={() => go(step - 1)} disabled={step === 0}>
                Back
              </Button>
              <span className="ml-auto text-sm text-fg-muted">
                Step {step + 1} of {STEPS.length}
              </span>
              {step < 3 ? (
                <Button shape="pill" onClick={() => go(step + 1)}>
                  Next
                </Button>
              ) : (
                canCreate && (
                  <Button variant="ai" shape="pill" onClick={start}>
                    <Wand2 aria-hidden />
                    Generate
                  </Button>
                )
              )}
            </div>
          </Card>
          <div className="space-y-grid">
            <SummaryAside readiness={readiness} config={config} onGoTo={go} />
            {!readiness.ready && readiness.sections.length > 0 && (
              <Callout tone="danger" title="Not ready yet">
                {readiness.overfull} {readiness.overfull === 1 ? "class needs" : "classes need"} more periods than the week has. Reduce periods in Subjects or add teaching days.
              </Callout>
            )}
          </div>
        </div>
      )}

      <PublishDialog
        open={publishOpen}
        onOpenChange={setPublishOpen}
        section={null}
        changes={{ thisClass: 0, all: timetableService.draftChangeCount() }}
        classesWithChanges={timetableService.draftClassCount()}
        defaults={rules.data?.publishing ?? DEFAULT_TIMETABLE_RULES.publishing}
        onPublish={async (req) => {
          try {
            const v = await publish.mutateAsync(req);
            gen.reset();
            setApplied(false);
            return v;
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Couldn't publish.");
            throw e;
          }
        }}
      />
    </div>
  );
}
