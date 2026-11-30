import { useEffect, useState } from "react";
import { UserX } from "lucide-react";
import { useForm, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { StudentForm } from "@/components/students/admission/StudentForm";
import { LastUpdatedCard, StudentMiniCard } from "@/components/students/admission/StudentFormAside";
import {
  emptyStudentForm,
  FORM_STEPS,
  fromProfile,
  STEP_FIELDS,
  studentFormSchema,
  toInput,
  type StepId,
  type StudentFormValues,
} from "@/components/students/admission/studentFormSchema";
import { useStudentDangerActions } from "@/components/students/list/useStudentDangerActions";
import { Button } from "@/components/ui/button";
import { DangerZoneCard } from "@/components/ui/DangerZoneCard";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { UnsavedChangesBar } from "@/components/ui/UnsavedChangesBar";
import { useStudent, useStudentAcademics, useUpdateStudent } from "@/hooks/students/useStudents";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { useUrlState } from "@/hooks/useUrlState";
import { useDraftSnapshot } from "@/hooks/useDraftSnapshot";

const TAB_IDS = FORM_STEPS.map((s) => s.id);

/** Students › {name} › Edit (design image 4). */
export function StudentEditPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const student = useStudent(id);
  const academics = useStudentAcademics();
  const update = useUpdateStudent(id);
  const [state, setUrl] = useUrlState({ tab: "student" });
  const step = Math.max(0, TAB_IDS.indexOf(state.tab as StepId));
  const [direction, setDirection] = useState(1);

  const form = useForm<StudentFormValues>({ resolver: zodResolver(studentFormSchema), defaultValues: emptyStudentForm(), mode: "onTouched" });
  const s = student.data;
  useEffect(() => {
    // A refetch must not wipe what the person has typed (or had restored).
    if (s) form.reset(fromProfile(s), { keepDirtyValues: true });
  }, [s, form]);

  const dirty = form.formState.isDirty;
  useDraftSnapshot<StudentFormValues>(`student:${id}`, dirty ? () => form.getValues() : null, (values) => (Object.keys(values) as (keyof StudentFormValues)[]).forEach((k) => form.setValue(k, values[k], { shouldDirty: true })), !!s);
  const { blocker, allowNextNavigation } = useUnsavedChangesGuard(dirty);
  const danger = useStudentDangerActions({
    onDeleted: () => {
      allowNextNavigation();
      navigate("/students/list");
    },
  });

  const goTo = (i: number) => {
    setDirection(i > step ? 1 : -1);
    setUrl({ tab: TAB_IDS[i] });
  };

  const save = form.handleSubmit(
    async (v) => {
      try {
        const saved = await update.mutateAsync(toInput(v));
        form.reset(fromProfile(saved));
        toast.success("Changes saved.");
        allowNextNavigation();
        navigate(`/students/${id}`);
      } catch {
        toast.error("Couldn't save changes. Please try again.");
      }
    },
    (errors: FieldErrors<StudentFormValues>) => {
      const i = FORM_STEPS.findIndex((st) => STEP_FIELDS[st.id].some((f) => errors[f]));
      if (i >= 0 && i !== step) goTo(i);
      toast.error("Please fix the highlighted fields.");
    },
  );

  if (student.isPending) return <PageSkeleton variant="form" />;
  if (!s) {
    return (
      <Card className="p-card">
        <EmptyState icon={UserX} title="Student not found" action={<Button shape="pill" onClick={() => navigate("/students/list")}>Back to students</Button>} />
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Students", to: "/students/list" }, { label: s.name, to: `/students/${id}` }, { label: "Edit" }]}
        title="Edit Student"
        description={`Update details for ${s.name} · ${s.admissionNo}`}
        actions={
          <>
            <Button variant="outline-primary" size="lg" shape="pill" onClick={() => navigate(`/students/${id}`)}>
              Cancel
            </Button>
            <Button size="lg" shape="pill" onClick={() => void save()} loading={update.isPending} disabled={!dirty}>
              Save Changes
            </Button>
          </>
        }
      />

      <Stagger className="grid gap-grid xl:grid-cols-form-aside">
        <StaggerItem>
          <StudentForm form={form} mode="edit" academics={academics.data} step={step} direction={direction} onStepChange={goTo} />
        </StaggerItem>
        <StaggerItem className="space-y-grid">
          <StudentMiniCard student={s} />
          <LastUpdatedCard student={s} />
          <DangerZoneCard area="students" entity="Student" canDeactivate={s.status === "active"} onDeactivate={() => danger.askDeactivate(s)} onDelete={() => danger.askDelete([s])} />
        </StaggerItem>
      </Stagger>

      <UnsavedChangesBar visible={dirty} onDiscard={() => form.reset(fromProfile(s))} onSave={() => void save()} saving={update.isPending} />

      <ConfirmDialog
        open={blocker.state === "blocked"}
        onOpenChange={(o) => !o && blocker.state === "blocked" && blocker.reset()}
        variant="danger"
        title="Leave without saving?"
        description="Your changes to this student will be lost."
        confirmLabel="Leave"
        cancelLabel="Stay"
        onConfirm={() => blocker.state === "blocked" && blocker.proceed()}
      />
      {danger.dialogs}
    </div>
  );
}
