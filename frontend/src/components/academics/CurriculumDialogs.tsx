/** The cell editor, the effect confirmation and "copy from…" for curriculum. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Trash2 } from "lucide-react";

import type { CurriculumChange } from "@/components/academics/curriculum";
import { ActionDialog, PreviewList, SubjectDot } from "@/components/academics/shared";
import { report } from "@/components/academics/state";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { FormField } from "@/components/ui/form-field";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { useAcademicsWrite, useCopyPreview } from "@/hooks/academics";
import { useFormat } from "@/hooks/useFormat";
import { CURRICULUM_TEMPLATES, passMarks, TEMPLATE_NOTE } from "@/lib/academics/templates";
import { academicsService, type CopySource, type CurriculumInput } from "@/services/academicsService";
import type { OptionalGroup, Subject } from "@/types/academics";

/* ── Effect of a change ───────────────────────────────────────────────── */

export function ImpactDialog({ change }: { change: CurriculumChange }) {
  const pending = change.pending;
  return (
    <ActionDialog
      open={!!pending}
      onClose={change.cancel}
      title={pending?.kind === "remove" ? "Remove from the curriculum?" : "This change affects other work"}
      confirm={pending?.kind === "remove" ? "Remove" : "Save change"}
      danger={pending?.kind === "remove"}
      onConfirm={change.confirm}
      disabled={pending?.blocked}
      busy={change.busy}
    >
      {pending?.lines.length ? (
        pending.lines.map((line) => (
          <Callout key={line} tone={pending.blocked ? "danger" : "warning"}>
            {line}
          </Callout>
        ))
      ) : (
        <p className="text-sm text-fg-muted">Nothing else depends on it.</p>
      )}
    </ActionDialog>
  );
}

/* ── Cell editor ──────────────────────────────────────────────────────── */

export interface CellTarget {
  anchor: HTMLElement | null;
  value: CurriculumInput;
  isNew: boolean;
  className: string;
  level: number;
}

const WIDTH = 20 * 16;

/** Places the editor beside its cell, inside the window. */
function useAnchored(anchor: HTMLElement | null, open: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<{ left: number; top: number }>({ left: 16, top: 16 });
  useLayoutEffect(() => {
    if (!open || !anchor) return;
    const rect = anchor.getBoundingClientRect();
    const height = ref.current?.offsetHeight ?? 420;
    const left = rect.right + 8 + WIDTH < window.innerWidth ? rect.right + 8 : Math.max(8, rect.left - WIDTH - 8);
    setStyle({ left, top: Math.max(8, Math.min(rect.top, window.innerHeight - height - 8)) });
  }, [anchor, open]);
  return { ref, style };
}

export function CellEditor({ target, subject, groups, change, onClose }: { target: CellTarget | null; subject: Subject | null; groups: OptionalGroup[]; change: CurriculumChange; onClose: () => void }) {
  const [form, setForm] = useState<CurriculumInput | null>(null);
  useEffect(() => setForm(target?.value ?? null), [target]);
  const { ref, style } = useAnchored(target?.anchor ?? null, !!target);
  if (!target || !form || !subject) return null;
  const set = (patch: Partial<CurriculumInput>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const classGroups = groups.filter((g) => g.classId === form.classId);

  const number = (label: string, value: number, onChange: (v: number) => void, max = 200) => (
    <FormField label={label}>
      <NumberStepper value={value} onChange={onChange} min={0} max={max} label={label} />
    </FormField>
  );

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50" />
        <DialogPrimitive.Content
          ref={ref}
          aria-describedby={undefined}
          style={{ ...style, width: `min(${WIDTH}px, calc(100vw - 16px))` }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            target.anchor?.focus();
          }}
          className="fixed z-50 max-h-[calc(100vh-16px)] overflow-y-auto rounded-card border border-border bg-surface p-4 shadow-pop data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <DialogPrimitive.Title className="flex items-center gap-2 text-sm font-semibold text-fg">
            <SubjectDot colorIndex={subject.colorIndex} />
            {subject.name} · {target.className}
          </DialogPrimitive.Title>
          <form
            className="mt-3 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void change.save(form);
              onClose();
            }}
          >
            <FormField label="Taken as">
              <PremiumSelect
                value={form.optionalGroupId ?? ""}
                onChange={(v) => set({ optionalGroupId: v || null, required: !v })}
                options={[{ value: "", label: "Compulsory" }, ...classGroups.map((g) => ({ value: g.id, label: `Optional: ${g.name}` }))]}
              />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              {number("Periods a week", form.periodsPerWeek, (periodsPerWeek) => set({ periodsPerWeek }), 20)}
              {number("Exam minutes", form.examDurationMinutes ?? 0, (examDurationMinutes) => set({ examDurationMinutes }), 300)}
              {number("Theory full", form.theoryFM, (theoryFM) => set({ theoryFM, theoryPM: passMarks(theoryFM) }))}
              {number("Theory pass", form.theoryPM, (theoryPM) => set({ theoryPM }))}
              {subject.components.practical && number("Practical full", form.practicalFM, (practicalFM) => set({ practicalFM, practicalPM: passMarks(practicalFM) }))}
              {subject.components.practical && number("Practical pass", form.practicalPM, (practicalPM) => set({ practicalPM }))}
              {target.level >= 11 && number("Credit hours", form.creditHours ?? 0, (creditHours) => set({ creditHours }), 10)}
            </div>
            <div className="flex items-center gap-2 pt-1">
              {!target.isNew && form.id && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-danger"
                  onClick={() => {
                    void change.remove(form.id!);
                    onClose();
                  }}
                >
                  <Trash2 aria-hidden /> Remove
                </Button>
              )}
              <Button type="button" variant="outline" size="sm" className="ml-auto" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" size="sm">
                {target.isNew ? "Add" : "Save"}
              </Button>
            </div>
          </form>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/* ── Copy from a class, last year or a template ───────────────────────── */

export interface CopyTargetOption {
  value: string;
  label: string;
  classId: string;
  streamId: string | null;
}

export function CopyCurriculumDialog({
  open,
  onClose,
  targets,
  initialTarget,
  initialKind = "template",
  classes,
  previousYear,
}: {
  open: boolean;
  onClose: () => void;
  targets: CopyTargetOption[];
  initialTarget?: string;
  initialKind?: CopySource["kind"];
  classes: { id: string; name: string }[];
  previousYear: { id: string; name: string } | null;
}) {
  const format = useFormat();
  const [targetValue, setTarget] = useState("");
  const [kind, setKind] = useState<CopySource["kind"]>(initialKind);
  const [classId, setClassId] = useState("");
  const [templateId, setTemplateId] = useState(CURRICULUM_TEMPLATES[0].id);
  useEffect(() => {
    if (!open) return;
    setTarget(initialTarget ?? targets[0]?.value ?? "");
    setKind(initialKind);
    setClassId("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const target = targets.find((t) => t.value === targetValue) ?? targets[0];
  const source: CopySource | null = !open ? null : kind === "template" ? { kind, templateId } : kind === "class" ? (classId ? { kind, classId } : null) : previousYear ? { kind, yearId: previousYear.id } : null;
  const preview = useCopyPreview(target?.classId ?? "", target?.streamId ?? null, source);
  const apply = useAcademicsWrite((s: CopySource) => academicsService.copyCurriculum(target.classId, target.streamId, s));
  const rows = source ? (preview.data?.rows ?? []) : [];

  const submit = async () => {
    if (!source) return;
    const done = await report(apply.mutateAsync(source), (n) => `${format.number(n)} subjects copied`);
    if (done !== undefined) onClose();
  };

  return (
    <ActionDialog open={open} onClose={onClose} wide title="Copy curriculum" description="What is copied becomes the class's own; later changes to the source don't follow." confirm="Apply" onConfirm={() => void submit()} disabled={!rows.length} busy={apply.isPending}>
      {targets.length > 1 && (
        <FormField label="Into">
          <PremiumSelect value={target?.value ?? ""} onChange={setTarget} options={targets.map(({ value, label }) => ({ value, label }))} />
        </FormField>
      )}
      <SegmentedControl
        options={[
          { value: "template", label: "Template" },
          { value: "class", label: "Another class" },
          { value: "year", label: "Last year", disabled: !previousYear },
        ]}
        value={kind}
        onChange={(v) => setKind(v as CopySource["kind"])}
        ariaLabel="Copy from"
        size="sm"
      />
      {kind === "template" && (
        <>
          <PremiumSelect aria-label="Template" value={templateId} onChange={setTemplateId} options={CURRICULUM_TEMPLATES.map((t) => ({ value: t.id, label: t.label }))} />
          <Callout tone="info">{TEMPLATE_NOTE}</Callout>
        </>
      )}
      {kind === "class" && <PremiumSelect aria-label="Class to copy from" value={classId} onChange={setClassId} placeholder="Choose a class" options={classes.filter((c) => c.id !== target?.classId).map((c) => ({ value: c.id, label: c.name }))} />}
      {kind === "year" && previousYear && <p className="text-sm text-fg-muted">From {previousYear.name}.</p>}
      {source &&
        (preview.isPending ? (
          <Skeleton className="h-32 w-full" />
        ) : (
          <>
            <PreviewList
              empty="Nothing would change."
              items={rows.map((r) => ({
                id: r.subjectId,
                content: (
                  <span className="flex flex-wrap items-center gap-2">
                    <StatusChip tone={r.change === "added" ? "success" : "warning"} size="sm">
                      {r.change === "added" ? "Added" : "Changed"}
                    </StatusChip>
                    <span className="font-medium">{r.subject}</span>
                    <span className="ml-auto text-xs text-fg-muted">
                      {r.before ? `${r.before} → ` : ""}
                      {r.after}
                    </span>
                  </span>
                ),
              }))}
            />
            {!!preview.data?.kept.length && <p className="text-xs text-fg-muted">Kept as they are: {preview.data.kept.join(", ")}.</p>}
          </>
        ))}
    </ActionDialog>
  );
}

