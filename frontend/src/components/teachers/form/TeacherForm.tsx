import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, BookOpen, Briefcase, FileText, GraduationCap, KeyRound, User } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stepper } from "@/components/ui/Stepper";
import { stepSlide } from "@/lib/motion";

import { TeacherFormContext, type TeacherFormContextValue } from "./teacherFormContext";
import { DocumentsSection, LoginSection, PersonalSection, QualificationSection, SalarySection, SubjectsSection } from "./TeacherFormSections";
import { CREATE_STEPS, EDIT_TABS, type SectionId } from "./teacherFormSchema";

const TAB_ICONS: Record<SectionId, typeof User> = {
  personal: User,
  qualification: GraduationCap,
  subjects: BookOpen,
  salary: Briefcase,
  documents: FileText,
  login: KeyRound,
};

const SECTION: Record<SectionId, () => ReactNode> = {
  personal: () => <PersonalSection />,
  qualification: () => <QualificationSection />,
  subjects: () => <SubjectsSection />,
  salary: () => <SalarySection />,
  documents: () => <DocumentsSection />,
  login: () => <LoginSection />,
};

/**
 * The one teacher form, used by Add (mode "create": 5-step stepper with Back
 * / Next) and Edit (mode "edit": six pill tabs, every section reachable).
 * The page owns the react-hook-form instance and what Next / Save do.
 */
export function TeacherForm({
  ctx,
  step,
  direction,
  onStepChange,
  completed = [],
  onNext,
  nextLabel,
}: {
  ctx: TeacherFormContextValue;
  step: number;
  /** +1 forward, -1 back: decides which way the content slides. */
  direction: number;
  onStepChange: (step: number) => void;
  completed?: number[];
  onNext?: () => void;
  nextLabel?: string;
}) {
  const create = ctx.mode === "create";
  const sections: SectionId[] = create ? CREATE_STEPS[step].sections : [EDIT_TABS[step].id];
  const key = create ? CREATE_STEPS[step].id : EDIT_TABS[step].id;
  const label = create ? CREATE_STEPS[step].label : EDIT_TABS[step].label;

  return (
    <TeacherFormContext.Provider value={ctx}>
      <Card className="overflow-hidden">
        <div className="space-y-8 p-card sm:p-7">
          {create ? (
            <Stepper
              steps={CREATE_STEPS.map((s) => ({ id: s.id, label: s.short }))}
              current={step}
              completed={completed}
              onStepClick={onStepChange}
              reachable={(i) => i < step || completed.includes(i)}
            />
          ) : (
            <SegmentedControl
              options={EDIT_TABS.map((t, i) => ({ value: String(i), label: t.label, icon: TAB_ICONS[t.id] }))}
              value={String(step)}
              onChange={(v) => onStepChange(Number(v))}
              variant="pills"
              size="lg"
              ariaLabel="Form sections"
            />
          )}

          <div className="relative overflow-x-hidden">
            <AnimatePresence mode="wait" initial={false} custom={direction}>
              <motion.section key={key} custom={direction} variants={stepSlide} initial="enter" animate="center" exit="exit" aria-label={label} className="space-y-10">
                {sections.map((s) => (
                  <div key={s}>{SECTION[s]()}</div>
                ))}
              </motion.section>
            </AnimatePresence>
          </div>

          {create && (
            <div className="flex items-center justify-between gap-3 border-t border-border pt-6">
              <Button variant="outline" shape="pill" size="lg" onClick={() => onStepChange(step - 1)} disabled={step === 0} className="px-7">
                <ArrowLeft aria-hidden />
                Back
              </Button>
              <Button shape="pill" size="lg" onClick={onNext} loading={ctx.form.formState.isSubmitting} className="px-7">
                {nextLabel}
                <ArrowRight aria-hidden />
              </Button>
            </div>
          )}
        </div>
      </Card>
    </TeacherFormContext.Provider>
  );
}
