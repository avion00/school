import { useEffect, useState } from "react";
import { Download, Library, Plus, Rows3 } from "lucide-react";
import { toast } from "sonner";

import { ClassSubjects } from "@/components/academics/subjects/ClassSubjects";
import { SubjectsList } from "@/components/academics/subjects/SubjectsList";
import { SUBJECT_TYPE } from "@/components/academics/subjects/subjectMeta";
import { ReadOnlyNotice, YearSelect } from "@/components/academics/shared";
import { report, useAcademicYear, useMay } from "@/components/academics/state";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Dropdown } from "@/components/ui/Dropdown";
import { ColorSwatchPicker } from "@/components/ui/ColorSwatchPicker";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Switch } from "@/components/ui/switch";
import { useAcademicsWrite, useCurriculum, useFeeCategoryOptions, useSubjects } from "@/hooks/academics";
import { useUrlState } from "@/hooks/useUrlState";
import { downloadTable } from "@/lib/exportTable";
import { DEPARTMENTS } from "@/lib/teachers";
import { SUBJECT_COLOR_COUNT } from "@/lib/timetable/subjectColors";
import { academicsService, type SubjectInput, type SubjectView } from "@/services/academicsService";
import type { SubjectType } from "@/types/academics";

const TYPE = SUBJECT_TYPE;

const SWATCHES = Array.from({ length: SUBJECT_COLOR_COUNT }, (_, i) => ({ id: String(i + 1), label: `Colour ${i + 1}`, hex: `hsl(var(--color-subject-${i + 1}-fg))` }));


/* ── Subject drawer ───────────────────────────────────────────────────── */

function SubjectDrawer({ open, subject, onClose }: { open: boolean; subject: SubjectView | null; onClose: () => void }) {
  const fees = useFeeCategoryOptions();
  const save = useAcademicsWrite(academicsService.saveSubject);
  const blank = (): SubjectInput => ({
    id: subject?.id,
    name: subject?.name ?? "",
    shortName: subject?.shortName ?? "",
    nameNe: subject?.nameNe ?? "",
    code: subject?.code ?? "",
    type: subject?.type ?? "compulsory",
    components: subject?.components ?? { theory: true, practical: false },
    colorIndex: subject?.colorIndex ?? 1,
    departmentId: subject?.departmentId ?? null,
    creditHoursDefault: subject?.creditHoursDefault,
    linkedFeeCategoryId: subject?.linkedFeeCategoryId ?? null,
  });
  const [form, setForm] = useState<SubjectInput>(blank);
  useEffect(() => {
    if (open) setForm(blank());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, subject?.id]);
  const set = (patch: Partial<SubjectInput>) => setForm((f) => ({ ...f, ...patch }));

  const submit = async () => {
    const done = await report(save.mutateAsync(form), `${form.name} saved`);
    if (done) onClose();
  };

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={subject ? `Edit ${subject.name}` : "Add subject"}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save subject"}
          </Button>
        </div>
      }
    >
      <div className="space-y-4 p-5">
        <FormField label="Name" required>
          <Input value={form.name} onChange={(e) => set({ name: e.target.value })} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Short name" hint="Used in grids.">
            <Input value={form.shortName} onChange={(e) => set({ shortName: e.target.value })} />
          </FormField>
          <FormField label="Code" required>
            <Input value={form.code} onChange={(e) => set({ code: e.target.value })} />
          </FormField>
        </div>
        <FormField label="Name in Nepali">
          <Input lang="ne" value={form.nameNe ?? ""} onChange={(e) => set({ nameNe: e.target.value })} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Type">
            <PremiumSelect value={form.type} onChange={(v) => set({ type: v as SubjectType })} options={Object.entries(TYPE).map(([value, t]) => ({ value, label: t.label }))} />
          </FormField>
          <FormField label="Department">
            <PremiumSelect value={form.departmentId ?? ""} onChange={(v) => set({ departmentId: v || null })} options={[{ value: "", label: "None" }, ...DEPARTMENTS.map((d) => ({ value: d.id, label: d.name }))]} />
          </FormField>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-fg">Components</legend>
          {(["theory", "practical"] as const).map((part) => (
            <label key={part} className="flex items-center justify-between gap-3 text-sm capitalize text-fg">
              {part}
              <Switch checked={form.components[part]} onCheckedChange={(v) => set({ components: { ...form.components, [part]: v } })} />
            </label>
          ))}
        </fieldset>
        <FormField label="Colour" hint="Used in the timetable and the curriculum grid.">
          <ColorSwatchPicker ariaLabel="Subject colour" swatches={SWATCHES} value={SWATCHES[form.colorIndex - 1]?.hex ?? SWATCHES[0].hex} onChange={(hex) => set({ colorIndex: SWATCHES.findIndex((s) => s.hex === hex) + 1 || 1 })} />
        </FormField>
        <FormField label="Linked fee" hint="For optional subjects, only students who take it are charged.">
          <PremiumSelect value={form.linkedFeeCategoryId ?? ""} onChange={(v) => set({ linkedFeeCategoryId: v || null })} options={[{ value: "", label: "No extra fee" }, ...(fees.data ?? []).map((f) => ({ value: f.id, label: f.name }))]} />
        </FormField>
        <FormField label="Default credit hours" hint="Classes 11–12. 0 for none.">
          <NumberStepper value={form.creditHoursDefault ?? 0} onChange={(v) => set({ creditHoursDefault: v || undefined })} min={0} max={10} label="Default credit hours" />
        </FormField>
      </div>
    </Drawer>
  );
}

/* ── Page ─────────────────────────────────────────────────────────────── */

/** Academics › Subjects. */
export function SubjectsCurriculumPage() {
  const year = useAcademicYear();
  const may = useMay(year.readOnly);
  const [state, update] = useUrlState({ view: "class" });
  const view = state.view === "library" ? "library" : "class";
  const [drawer, setDrawer] = useState<{ subject: SubjectView | null } | null>(null);
  const curriculum = useCurriculum(year.yearId);
  const subjects = useSubjects(year.yearId);

  const exportSubjects = async () => {
    const rows = (subjects.data ?? []).map((s) => [
      s.name,
      s.code,
      s.nameNe ?? "",
      TYPE[s.type].label,
      [s.components.theory && "Theory", s.components.practical && "Practical"].filter(Boolean).join(" + "),
      DEPARTMENTS.find((d) => d.id === s.departmentId)?.name ?? "",
      s.classNames.join(", "),
      s.teachers.map((t) => t.name).join(", "),
      s.feeName ?? "",
      s.status === "active" ? "Active" : "Archived",
    ]);
    try {
      await downloadTable({ filename: `subjects-${year.name}`, sheet: "Subjects", headers: ["Subject", "Code", "Nepali name", "Type", "Components", "Department", "Classes", "Teachers", "Linked fee", "Status"], rows }, "excel");
    } catch {
      toast.error("Couldn't create the file. Try again.");
    }
  };

  const exportExcel = async () => {
    const data = curriculum.data;
    if (!data) return;
    const subject = new Map(data.subjects.map((s) => [s.id, s.name]));
    const cls = new Map(data.classes.map((c) => [c.id, c.name]));
    const stream = new Map(data.classes.flatMap((c) => c.streams.map((s) => [s.id, s.name] as const)));
    const rows = data.entries
      .filter((e) => cls.has(e.classId))
      .map((e) => [cls.get(e.classId), e.streamId ? stream.get(e.streamId) : "", subject.get(e.subjectId) ?? e.subjectId, e.optionalGroupId ? "Optional" : "Compulsory", e.periodsPerWeek, e.theoryFM, e.theoryPM, e.practicalFM, e.practicalPM, e.creditHours ?? "", e.examDurationMinutes ?? ""]);
    try {
      await downloadTable({ filename: `subjects-by-class-${year.name}`, sheet: "By class", headers: ["Class", "Stream", "Subject", "Type", "Periods / week", "Theory full", "Theory pass", "Practical full", "Practical pass", "Credit hours", "Exam minutes"], rows }, "excel");
    } catch {
      toast.error("Couldn't create the file. Try again.");
    }
  };

  const newSubject = () => setDrawer({ subject: null });
  const editSubject = (id: string) => {
    const s = subjects.data?.find((x) => x.id === id);
    if (s) setDrawer({ subject: s });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Academics" }, { label: "Subjects" }]}
        title="Subjects"
        description={`The subjects each class studies${year.name ? ` in ${year.name}` : ""}, with periods and marks.`}
        actions={
          <>
            <YearSelect year={year} />
            <Dropdown
              items={[
                { value: "class", label: "Subjects by class" },
                { value: "library", label: "All subjects" },
              ]}
              onSelect={(v) => void (v === "class" ? exportExcel() : exportSubjects())}
              trigger={
                <Button variant="outline" size="lg" shape="pill" disabled={!curriculum.data || !subjects.data}>
                  <Download aria-hidden /> Export
                </Button>
              }
            />
            {may("academics.subjects.edit") && (
              <Button size="lg" shape="pill" onClick={newSubject}>
                <Plus aria-hidden /> New Subject
              </Button>
            )}
          </>
        }
      />
      <ReadOnlyNotice year={year} />
      <SegmentedControl
        options={[
          { value: "class", label: "By class", icon: Rows3 },
          { value: "library", label: "All subjects", icon: Library },
        ]}
        value={view}
        onChange={(v) => update({ view: v })}
        size="md"
        variant="surface"
        ariaLabel="View"
      />
      {view === "class" ? (
        <ClassSubjects yearId={year.yearId} readOnly={year.readOnly} onEditSubject={(s) => editSubject(s.id)} onNewSubject={newSubject} />
      ) : (
        <SubjectsList yearId={year.yearId} readOnly={year.readOnly} onEdit={(subject) => setDrawer({ subject })} onAdd={newSubject} />
      )}
      <SubjectDrawer open={!!drawer} subject={drawer?.subject ?? null} onClose={() => setDrawer(null)} />
    </div>
  );
}
