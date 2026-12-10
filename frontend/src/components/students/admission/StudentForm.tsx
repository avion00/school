import { useEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, FileText, GraduationCap, User, Users } from "lucide-react";
import type { UseFormReturn } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stepper } from "@/components/ui/Stepper";
import { stepSlide } from "@/lib/motion";
import type { AcademicOptions } from "@/types/student";

import { AcademicSection, DocumentsSection, ParentsSection, StudentInfoSection } from "./StudentFormSections";
import { FORM_STEPS, type StepId, type StudentFormValues } from "./studentFormSchema";

const TAB_ICONS: Record<StepId, typeof User> = { student: User, parents: Users, academic: GraduationCap, documents: FileText };

/**
 * The one student form, used by Add (mode "create": stepper + Back / Next)
 * and Edit (mode "edit": pill tabs, every section reachable). The page owns
 * the react-hook-form instance, the current step and what Next / Save do.
 */
export function StudentForm({
  form,
  mode,
  academics,
  step,
  direction,
  onStepChange,
  completed = [],
  onNext,
  nextLabel,
  footer,
}: {
  form: UseFormReturn<StudentFormValues>;
  mode: "create" | "edit";
  academics: AcademicOptions | undefined;
  step: number;
  /** +1 forward, -1 back: decides which way the content slides. */
  direction: number;
  onStepChange: (step: number) => void;
  /** Steps marked done in the stepper (create). */
  completed?: number[];
  /** Create: validates the step and moves on (or submits on the last step). */
  onNext?: () => void;
  nextLabel?: string;
  /** Extra content under the form (edit: nothing; create: nav buttons are built in). */
  footer?: ReactNode;
}) {
  const id = FORM_STEPS[step].id;
  const rootRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);

  // A new step starts at the top of the form, not wherever the last one was scrolled to.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const el = rootRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight / 2) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
    if (mode !== "create") return;
    // Focus the first field once the new step has slid in.
    const t = window.setTimeout(() => {
      el.querySelector<HTMLElement>("section input:not([type=hidden]):not([type=file]), section textarea")?.focus({ preventScroll: true });
    }, 320);
    return () => window.clearTimeout(t);
  }, [step, mode]);

  const section =
    id === "student" ? <StudentInfoSection form={form} mode={mode} />
    : id === "parents" ? <ParentsSection form={form} mode={mode} />
    : id === "academic" ? <AcademicSection form={form} mode={mode} academics={academics} />
    : <DocumentsSection form={form} />;

  return (
    <div ref={rootRef} className="scroll-mt-6">
      <Card className="overflow-hidden">
        <div className="space-y-8 p-card sm:p-7">
          {mode === "create" ? (
            <Stepper
              steps={FORM_STEPS.map((s) => ({ id: s.id, label: s.label }))}
              current={step}
              completed={completed}
              onStepClick={onStepChange}
              reachable={(i) => i < step || completed.includes(i)}
            />
          ) : (
            <SegmentedControl
              options={FORM_STEPS.map((s, i) => ({ value: String(i), label: s.short, icon: TAB_ICONS[s.id] }))}
              value={String(step)}
              onChange={(v) => onStepChange(Number(v))}
              variant="pills"
              size="lg"
              ariaLabel="Form sections"
            />
          )}

          {/* overflow-hidden keeps the sliding content from showing a scrollbar mid-animation */}
          <div className="relative overflow-x-hidden">
            <AnimatePresence mode="wait" initial={false} custom={direction}>
              <motion.section
                key={id}
                custom={direction}
                variants={stepSlide}
                initial="enter"
                animate="center"
                exit="exit"
                aria-label={FORM_STEPS[step].label}
              >
                {section}
              </motion.section>
            </AnimatePresence>
          </div>

          {mode === "create" && (
            <div className="flex items-center justify-between gap-3 border-t border-border pt-6">
              <Button variant="outline" shape="pill" size="lg" onClick={() => onStepChange(step - 1)} disabled={step === 0} className="px-7">
                <ArrowLeft aria-hidden />
                Back
              </Button>
              <Button shape="pill" size="lg" onClick={onNext} loading={form.formState.isSubmitting} className="px-7">
                {nextLabel}
                <ArrowRight aria-hidden />
              </Button>
            </div>
          )}
          {footer}
        </div>
      </Card>
    </div>
  );
}
