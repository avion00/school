import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, CalendarCheck, CheckCircle2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { withTwoStep } from "@/components/access/twoStep";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable } from "@/components/ui/DataTable";
import { ErrorState } from "@/components/ui/EmptyState";
import { KeyValueGrid } from "@/components/ui/InfoItem";
import { Skeleton } from "@/components/ui/skeleton";
import { Stepper } from "@/components/ui/Stepper";
import { Switch } from "@/components/ui/switch";
import { useFormat } from "@/hooks/useFormat";
import { stepSlide } from "@/lib/motion";
import { validateYears } from "@/lib/settings/validate";
import { ROLLOVER_STEPS, rolloverService, type RolloverPlan } from "@/services/rolloverService";
import { schoolSetting } from "@/services/settingsStore";
import type { AcademicYearSetting } from "@/types/settings";

import { TermTable } from "./TermTable";

/**
 * The New Year Rollover: a preview at every step; nothing changes until the
 * final confirmation, which needs the 2-step code.
 */
export function RolloverWizard({ onClose }: { onClose: () => void }) {
  const client = useQueryClient();
  const format = useFormat();
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [edited, setEdited] = useState<AcademicYearSetting | undefined>();
  const [applyPromotions, setApply] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const [finished, setFinished] = useState<RolloverPlan | null>(null);
  const query = useQuery({ queryKey: ["settings", "rollover", edited ?? null], queryFn: () => rolloverService.getPlan(edited), placeholderData: keepPreviousData, staleTime: 0 });
  const plan = query.data;

  const run = useMutation({
    mutationFn: () => rolloverService.run({ to: edited ?? plan!.to, applyPromotions }),
    onSuccess: (result) => {
      setConfirm(false);
      setFinished(result.plan);
      toast.success(result.ran.length ? `${result.plan.to.name} is now the current year.` : "This rollover was already done. Nothing was changed.");
      void client.invalidateQueries();
    },
    onError: (e: Error) => {
      setConfirm(false);
      toast.error(e.message);
    },
  });

  const go = (to: number) => {
    setDirection(to > step ? 1 : -1);
    setStep(to);
  };

  if (query.isError) return <ErrorState onRetry={() => void query.refetch()} retrying={query.isRefetching} />;
  if (!plan) return <Skeleton className="h-96 w-full rounded-card" />;

  if (finished) {
    return (
      <Card className="space-y-4 p-card text-center" role="status">
        <CheckCircle2 aria-hidden className="mx-auto h-12 w-12 text-success" />
        <h2 className="text-xl font-semibold text-fg">{finished.to.name} is ready</h2>
        <p className="text-sm text-fg-muted">
          {finished.from.name} is archived. Finish the yearly steps on the Setup Checklist: review promotions, publish the timetable and check the fees.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button asChild shape="pill">
            <Link to="/settings/setup">Open the new year checklist</Link>
          </Button>
          <Button variant="outline" shape="pill" onClick={onClose}>
            Back to Academic Year
          </Button>
        </div>
      </Card>
    );
  }

  const to = edited ?? plan.to;
  const problems = validateYears([...schoolSetting("academic.years").filter((y) => y.id !== to.id), { ...to, status: "next" }]);
  const totals = plan.promotions.reduce((t, r) => ({ promote: t.promote + r.promote, retain: t.retain + r.retain, leave: t.leave + r.leave }), { promote: 0, retain: 0, leave: 0 });
  const doneNote = (id: (typeof ROLLOVER_STEPS)[number]["id"]) => (plan.done.includes(id) ? <Callout tone="info" title="Already done">This step ran before and won't run again.</Callout> : null);
  const last = step === ROLLOVER_STEPS.length - 1;
  const blocked = step === 0 && problems.length > 0;

  const panels = [
    <>
      <p className="text-sm text-fg-muted">
        Create <strong className="text-fg">{to.name}</strong> after {plan.from.name}. Check the dates; you can change them.
      </p>
      {doneNote("year")}
      <TermTable year={to} onChange={setEdited} readOnly={plan.done.includes("year")} />
      <div aria-live="polite">{problems.length > 0 && <Callout tone="danger" title="Fix the dates">{problems[0]}</Callout>}</div>
    </>,
    <>
      <p className="text-sm text-fg-muted">Classes, sections and subjects carry over unchanged. Edit them in their own modules.</p>
      {doneNote("structure")}
      <KeyValueGrid
        columns={3}
        size="lg"
        items={[
          { label: "Classes", value: format.number(plan.structure.classes) },
          { label: "Sections", value: format.number(plan.structure.sections) },
          { label: "Subjects", value: format.number(plan.structure.subjects) },
          { label: "Curriculum rows", value: format.number(plan.structure.curriculum) },
          { label: "Chapters", value: format.number(plan.structure.chapters) },
          { label: "Houses", value: format.number(plan.structure.houses) },
        ]}
      />
    </>,
    <>
      <p className="text-sm text-fg-muted">
        Suggested from the final results: {format.number(totals.promote)} move up, {format.number(totals.retain)} repeat and {format.number(totals.leave)} leave after Class 10.{" "}
        <Link to="/students/promotion" className="font-medium text-primary hover:underline">
          Review in Student Promotion
        </Link>
      </p>
      {doneNote("promotions")}
      <label className="flex items-center gap-3 text-sm text-fg">
        <Switch checked={applyPromotions} onCheckedChange={setApply} disabled={plan.done.includes("promotions")} aria-label="Apply the suggested promotions" />
        Apply the suggested promotions
      </label>
      <DataTable
        caption="Suggested promotions by class"
        density="compact"
        rows={plan.promotions}
        rowKey={(r) => r.classId}
        empty={{ title: "No students waiting to be promoted" }}
        columns={[
          { key: "class", header: "Class", render: (r) => r.className },
          { key: "promote", header: "Promote", align: "right", render: (r) => format.number(r.promote) },
          { key: "retain", header: "Retain", align: "right", render: (r) => format.number(r.retain) },
          { key: "leave", header: "Leave", align: "right", render: (r) => format.number(r.leave) },
        ]}
      />
    </>,
    <>
      <p className="text-sm text-fg-muted">
        {plan.fees.alreadyThere ? `${to.name} already has ${plan.fees.alreadyThere} fee lines; nothing will be copied.` : `${format.number(plan.fees.lines)} fee lines are copied with the same amounts. Change them afterwards in Fee Structure.`}
      </p>
      {doneNote("fees")}
      <DataTable
        caption="A year of regular fees by class"
        density="compact"
        rows={plan.fees.classes}
        rowKey={(r) => r.classId}
        empty={{ title: "No fee structure to copy" }}
        columns={[
          { key: "class", header: "Class", render: (r) => `Class ${r.classId.slice(1)}` },
          { key: "annual", header: "Per student, per year", align: "right", render: (r) => format.money(r.annual) },
        ]}
      />
    </>,
    <>
      <p className="text-sm text-fg-muted">
        {plan.timetable.version ? `Version ${plan.timetable.version} is copied into a draft` : "There is no published timetable to copy"}
        {plan.timetable.hasDraft ? " (a draft already exists and is kept)" : ""}. Nobody sees it until you publish.
      </p>
      {doneNote("timetable")}
    </>,
    <>
      <Callout tone="warning" title="This is the step that changes things">
        {plan.from.name} is archived and {to.name} becomes the current year everywhere.
      </Callout>
      <ul className="space-y-2 text-sm text-fg">
        {[
          `Create ${to.name} (${format.date(to.start)} – ${format.date(to.end)}) with ${to.terms.length} terms`,
          "Carry over classes, sections and subjects",
          applyPromotions ? `Promote ${format.number(totals.promote)} students (${totals.retain} repeat, ${totals.leave} leave)` : "Leave promotions for review",
          plan.fees.alreadyThere ? "Keep the existing fee structure" : `Copy ${format.number(plan.fees.lines)} fee lines`,
          "Copy the timetable as a draft",
          `Archive ${plan.from.name} and switch to ${to.name}`,
        ].map((line) => (
          <li key={line} className="flex items-start gap-2">
            <CalendarCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            {line}
          </li>
        ))}
      </ul>
    </>,
  ];

  return (
    <Card title={`New year rollover: ${to.name}`} subtitle="Nothing changes until you confirm the last step" actions={<Button variant="ghost" size="sm" shape="pill" onClick={onClose}>Close</Button>} wrapHeader>
      <Stepper steps={ROLLOVER_STEPS} current={step} completed={ROLLOVER_STEPS.flatMap((s, i) => (plan.done.includes(s.id) ? [i] : []))} onStepClick={go} labelPlacement="below" />
      <div className="relative mt-6 overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false} custom={direction}>
          <motion.section key={step} custom={direction} variants={stepSlide} initial="enter" animate="center" exit="exit" aria-label={ROLLOVER_STEPS[step].label} className="space-y-4">
            {panels[step]}
          </motion.section>
        </AnimatePresence>
      </div>
      <div className="mt-6 flex flex-wrap justify-between gap-2 border-t border-border pt-4">
        <Button variant="outline" shape="pill" disabled={step === 0} onClick={() => go(step - 1)}>
          <ArrowLeft aria-hidden />
          Back
        </Button>
        {last ? (
          <Button shape="pill" disabled={problems.length > 0} onClick={() => setConfirm(true)}>
            Confirm rollover
          </Button>
        ) : (
          <Button shape="pill" disabled={blocked} onClick={() => go(step + 1)}>
            Next
            <ArrowRight aria-hidden />
          </Button>
        )}
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        variant="danger"
        title={`Start ${to.name}?`}
        description="The current year is archived. This is recorded in Change History."
        confirmLabel="Run rollover"
        loading={run.isPending}
        onConfirm={() => {
          setConfirm(false);
          withTwoStep("settings.academic.edit", () => run.mutate());
        }}
      />
      {run.isPending && (
        <p role="status" className="mt-3 text-sm text-fg-muted">
          Carrying out the rollover…
        </p>
      )}
    </Card>
  );
}
