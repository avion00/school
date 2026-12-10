import { useEffect, useRef, useState } from "react";
import { Check, Save, Sparkles } from "lucide-react";
import { useForm, useWatch, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { PlanLimitWarning } from "@/components/tenancy/TenantNotices";
import { AdmissionAssistant } from "@/components/students/admission/AdmissionAssistant";
import { StudentForm } from "@/components/students/admission/StudentForm";
import { AdmissionSummaryCard, AdmissionTip } from "@/components/students/admission/StudentFormAside";
import {
  clearDraft,
  emptyStudentForm,
  FORM_STEPS,
  formProgress,
  loadDraft,
  saveDraft,
  STEP_FIELDS,
  studentFormSchema,
  toInput,
  type StudentFormValues,
} from "@/components/students/admission/studentFormSchema";
import { Button } from "@/components/ui/button";
import { FormProgressCard } from "@/components/ui/FormProgressCard";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { useCreateStudent, useNextAdmissionNo, useStudentAcademics } from "@/hooks/students/useStudents";

/** First step that has an error, so a failed submit lands where the problem is. */
function stepWithError(errors: FieldErrors<StudentFormValues>): number {
  const i = FORM_STEPS.findIndex((s) => STEP_FIELDS[s.id].some((f) => errors[f]));
  return i < 0 ? 0 : i;
}

/** Students › Add Student (design image 3). */
export function StudentCreatePage() {
  const navigate = useNavigate();
  const academics = useStudentAcademics();
  const nextNo = useNextAdmissionNo();
  const create = useCreateStudent();
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [assistant, setAssistant] = useState(false);
  const restored = useRef(false);

  const form = useForm<StudentFormValues>({
    resolver: zodResolver(studentFormSchema),
    defaultValues: emptyStudentForm(),
    mode: "onTouched",
  });
  const values = useWatch({ control: form.control });
  const { pct, stepsDone } = formProgress(values as Partial<StudentFormValues>);

  // Default the academic year to the current one once options arrive.
  useEffect(() => {
    const current = academics.data?.years.find((y) => y.isCurrent);
    if (current && !form.getValues("academicYearId")) form.setValue("academicYearId", current.id);
  }, [academics.data, form]);

  // Restore a saved draft once.
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const draft = loadDraft();
    if (!draft) return;
    form.reset({ ...emptyStudentForm(), ...draft.values, photo: null });
    setStep(Math.min(draft.step, FORM_STEPS.length - 1));
    toast.info("Draft restored", {
      description: "Photos and files aren't kept in drafts; add them again.",
      action: {
        label: "Discard",
        onClick: () => {
          clearDraft();
          form.reset(emptyStudentForm({ academicYearId: academics.data?.years.find((y) => y.isCurrent)?.id }));
          setStep(0);
        },
      },
    });
  }, [form, academics.data]);

  const goTo = (next: number) => {
    if (next < 0 || next >= FORM_STEPS.length) return;
    setDirection(next > step ? 1 : -1);
    setStep(next);
  };

  const submit = form.handleSubmit(
    async (v) => {
      try {
        const created = await create.mutateAsync(toInput(v));
        clearDraft();
        toast.success(`${created.name} admitted.`, { description: created.admissionNo ? `Admission no. ${created.admissionNo}` : undefined });
        navigate(`/students/${created.id}`);
      } catch {
        toast.error("Couldn't save the admission. Please try again.");
      }
    },
    (errors) => {
      goTo(stepWithError(errors));
      toast.error("Please fix the highlighted fields.");
    },
  );

  const next = async () => {
    const id = FORM_STEPS[step].id;
    const ok = await form.trigger(STEP_FIELDS[id], { shouldFocus: true });
    if (!ok) return;
    if (step < FORM_STEPS.length - 1) goTo(step + 1);
    else await submit();
  };

  const doneIdx = stepsDone.map((id) => FORM_STEPS.findIndex((s) => s.id === id));
  const nextLabel = step === FORM_STEPS.length - 1 ? "Complete Admission" : `Next: ${FORM_STEPS[step + 1].label.replace("/Guardian", " Details")}`;

  return (
    <div className="space-y-6">
      <PlanLimitWarning kind="students" />
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Students", to: "/students/list" }, { label: "Add Student" }]}
        title="New Admission"
        description="Fill in the student's details to complete admission."
        actions={
          <>
            <Button variant="ai-outline" size="lg" shape="pill" onClick={() => setAssistant(true)}>
              <Sparkles aria-hidden />
              Admit with AI
            </Button>
            <Button
              variant="outline-primary"
              size="lg"
              shape="pill"
              onClick={() => (saveDraft(form.getValues(), step) ? toast.success("Draft saved on this device.") : toast.error("Couldn't save the draft."))}
            >
              <Save aria-hidden />
              Save as Draft
            </Button>
            <Button size="lg" shape="pill" onClick={() => void next()} loading={form.formState.isSubmitting}>
              <Check aria-hidden />
              Save &amp; Continue
            </Button>
          </>
        }
      />

      <AdmissionAssistant
        open={assistant}
        onOpenChange={setAssistant}
        form={form}
        academics={academics.data}
        onReview={() => {
          setAssistant(false);
          // Land on the first step still missing something, or Documents.
          const open = FORM_STEPS.findIndex((s) => !stepsDone.includes(s.id));
          goTo(open < 0 ? FORM_STEPS.length - 1 : open);
        }}
        onComplete={() => {
          setAssistant(false);
          void submit();
        }}
      />

      <Stagger className="grid gap-grid xl:grid-cols-form-aside">
        <StaggerItem>
          <StudentForm
            form={form}
            mode="create"
            academics={academics.data}
            step={step}
            direction={direction}
            onStepChange={goTo}
            completed={doneIdx}
            onNext={() => void next()}
            nextLabel={nextLabel}
          />
        </StaggerItem>
        <StaggerItem className="space-y-grid">
          <AdmissionSummaryCard
            values={values as Partial<StudentFormValues>}
            academics={academics.data}
            admissionNo={nextNo.data ?? ""}
          />
          <FormProgressCard pct={pct} steps={FORM_STEPS} current={step} done={stepsDone} />
          <AdmissionTip />
        </StaggerItem>
      </Stagger>
    </div>
  );
}
