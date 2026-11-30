import { useEffect, useState } from "react";
import { Check, UserX, X } from "lucide-react";
import { useForm, useWatch, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { useTeacherDangerActions } from "@/components/teachers/list/useTeacherDangerActions";
import { FormOptionsWarning } from "@/components/teachers/form/FormOptionsWarning";
import { TeacherForm } from "@/components/teachers/form/TeacherForm";
import { ChangeHistoryCard, LoginAccessCard, TeacherMiniCard } from "@/components/teachers/form/TeacherFormAside";
import {
  EDIT_TABS,
  emptyTeacherForm,
  fromInput,
  SECTION_FIELDS,
  teacherFormSchema,
  toInput,
  type SectionId,
  type TeacherFormValues,
} from "@/components/teachers/form/teacherFormSchema";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DangerZoneCard } from "@/components/ui/DangerZoneCard";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { UnsavedChangesBar } from "@/components/ui/UnsavedChangesBar";
import { useTeacher, useTeacherFormOptions, useTeacherInput, useUpdateTeacher } from "@/hooks/teachers/useTeachers";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { useUrlState } from "@/hooks/useUrlState";
import { useDraftSnapshot } from "@/hooks/useDraftSnapshot";

const TAB_IDS = EDIT_TABS.map((t) => t.id);

/** Teachers › {name} › Edit (design image 4). */
export function TeacherEditPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const teacher = useTeacher(id);
  const input = useTeacherInput(id);
  const options = useTeacherFormOptions();
  const update = useUpdateTeacher(id);
  const [state, setUrl] = useUrlState({ tab: "personal" });
  const step = Math.max(0, TAB_IDS.indexOf(state.tab as SectionId));
  const [direction, setDirection] = useState(1);

  const form = useForm<TeacherFormValues>({ resolver: zodResolver(teacherFormSchema), defaultValues: emptyTeacherForm(), mode: "onTouched" });
  const saved = input.data;
  useEffect(() => {
    // A refetch must not wipe what the person has typed (or had restored).
    if (saved) form.reset(fromInput(saved), { keepDirtyValues: true });
  }, [saved, form]);
  const department = useWatch({ control: form.control, name: "department" });

  const dirty = form.formState.isDirty;
  useDraftSnapshot<TeacherFormValues>(`teacher:${id}`, dirty ? () => form.getValues() : null, (values) => (Object.keys(values) as (keyof TeacherFormValues)[]).forEach((k) => form.setValue(k, values[k], { shouldDirty: true })), !!saved);
  const { blocker, allowNextNavigation } = useUnsavedChangesGuard(dirty);
  const danger = useTeacherDangerActions({
    onDone: () => {
      allowNextNavigation();
      navigate("/teachers/list");
    },
  });

  const goTo = (i: number) => {
    setDirection(i > step ? 1 : -1);
    setUrl({ tab: TAB_IDS[i] });
  };

  const save = form.handleSubmit(
    async (v) => {
      try {
        await update.mutateAsync(toInput(v));
        form.reset(v);
        toast.success("Changes saved.");
        allowNextNavigation();
        navigate(`/teachers/${id}`);
      } catch {
        toast.error("Couldn't save changes. Please try again.");
      }
    },
    (errors: FieldErrors<TeacherFormValues>) => {
      const i = EDIT_TABS.findIndex((t) => SECTION_FIELDS[t.id].some((f) => errors[f]));
      if (i >= 0 && i !== step) goTo(i);
      toast.error("Please fix the highlighted fields.");
    },
  );

  if (teacher.isPending || input.isPending) return <PageSkeleton variant="form" />;
  if (teacher.isError && !teacher.data) return <Card className="p-card"><ErrorState onRetry={() => void teacher.refetch()} /></Card>;
  const t = teacher.data?.teacher;
  if (!t || !saved) {
    return (
      <Card className="p-card">
        <EmptyState icon={UserX} title="Teacher not found" action={<Button shape="pill" onClick={() => navigate("/teachers/list")}>Back to teachers</Button>} />
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Teachers", to: "/teachers" }, { label: t.fullName, to: `/teachers/${id}` }, { label: "Edit" }]}
        title="Edit Teacher"
        description={`Update details for ${t.fullName} · ${t.employeeId}`}
        actions={
          <>
            <Button variant="outline-primary" size="lg" shape="pill" onClick={() => navigate(`/teachers/${id}`)}>
              <X aria-hidden />
              Cancel
            </Button>
            <Button size="lg" shape="pill" onClick={() => void save()} loading={update.isPending} disabled={!dirty}>
              <Check aria-hidden />
              Save Changes
            </Button>
          </>
        }
      />

      {options.isError && <FormOptionsWarning onRetry={() => void options.refetch()} retrying={options.isFetching} />}
      <Stagger className="grid gap-grid xl:grid-cols-form-aside">
        <StaggerItem>
          <TeacherForm ctx={{ form, mode: "edit", sections: options.data?.sections ?? [], autoFilled: {} }} step={step} direction={direction} onStepChange={goTo} />
        </StaggerItem>
        <StaggerItem className="space-y-grid">
          <TeacherMiniCard teacher={t} department={department} />
          <ChangeHistoryCard teacherId={id} />
          <LoginAccessCard teacher={t} />
          <DangerZoneCard
            area="teachers"
            entity="Teacher"
            canDeactivate={t.status === "active"}
            onDeactivate={() => danger.askDeactivate([{ id, name: t.fullName }])}
            onDelete={() => danger.askDelete([{ id, name: t.fullName }])}
          />
        </StaggerItem>
      </Stagger>

      <UnsavedChangesBar visible={dirty} onDiscard={() => form.reset(fromInput(saved))} onSave={() => void save()} saving={update.isPending} />

      <ConfirmDialog
        open={blocker.state === "blocked"}
        onOpenChange={(o) => !o && blocker.state === "blocked" && blocker.reset()}
        variant="danger"
        title="Leave without saving?"
        description="Your changes to this teacher will be lost."
        confirmLabel="Leave"
        cancelLabel="Stay"
        onConfirm={() => blocker.state === "blocked" && blocker.proceed()}
      />
      {danger.dialogs}
    </div>
  );
}
