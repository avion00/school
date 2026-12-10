/** One class's curriculum, edited in place (Class details; the grid's phone layout). */
import { useState } from "react";
import { Copy, MoreVertical, Plus, Trash2 } from "lucide-react";

import { inputOfEntry, newEntry, useCurriculumChange } from "@/components/academics/curriculum";
import { CopyCurriculumDialog, ImpactDialog } from "@/components/academics/CurriculumDialogs";
import { CellPick, SubjectDot } from "@/components/academics/shared";
import { useMay } from "@/components/academics/state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dropdown } from "@/components/ui/Dropdown";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/icon-button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { useAcademicYears, useClasses, useCurriculum } from "@/hooks/academics";
import { useFormat } from "@/hooks/useFormat";
import { passMarks } from "@/lib/academics/templates";
import { sectionPeriods } from "@/lib/academics/validate";
import type { CurriculumInput } from "@/services/academicsService";
import type { CurriculumEntry, Subject } from "@/types/academics";

type Field = "periodsPerWeek" | "theoryFM" | "theoryPM" | "practicalFM" | "practicalPM" | "creditHours" | "examDurationMinutes";

const COLUMNS: { key: Field; label: string; practical?: boolean; senior?: boolean }[] = [
  { key: "periodsPerWeek", label: "Periods / week" },
  { key: "theoryFM", label: "Theory full" },
  { key: "theoryPM", label: "Theory pass" },
  { key: "practicalFM", label: "Practical full", practical: true },
  { key: "practicalPM", label: "Practical pass", practical: true },
  { key: "creditHours", label: "Credit hours", senior: true },
  { key: "examDurationMinutes", label: "Exam minutes" },
];

function NumberCell({ value, label, onCommit, disabled }: { value: number; label: string; onCommit: (v: number) => void; disabled: boolean }) {
  const format = useFormat();
  if (disabled) return <span className="tabular">{format.number(value)}</span>;
  return (
    <input
      key={value}
      type="number"
      min={0}
      defaultValue={value}
      aria-label={label}
      onBlur={(e) => Number(e.target.value) !== value && onCommit(Number(e.target.value))}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") e.currentTarget.value = String(value);
      }}
      className="h-8 w-16 rounded-control border border-border/60 bg-transparent px-1.5 text-right text-sm tabular text-fg focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
    />
  );
}

export function CurriculumTab({ classId, yearId, readOnly }: { classId: string; yearId?: string; readOnly: boolean }) {
  const format = useFormat();
  const may = useMay(readOnly);
  const canEdit = may("academics.curriculum.edit");
  const query = useCurriculum(yearId);
  const classes = useClasses(yearId);
  const years = useAcademicYears();
  const change = useCurriculumChange();
  const [stream, setStream] = useState("");
  const [copy, setCopy] = useState<"template" | "class" | "year" | null>(null);

  const data = query.data;
  if (!data) return <Skeleton className="h-96 w-full rounded-card" />;
  const cls = data.classes.find((c) => c.id === classId);
  if (!cls) return null;

  const streamId = cls.streams.length ? (cls.streams.find((s) => s.id === stream)?.id ?? cls.streams[0].id) : null;
  const subjects = new Map(data.subjects.map((s) => [s.id, s]));
  const entries = data.entries.filter((e) => e.classId === classId && (e.streamId === null || e.streamId === streamId)).sort((a, b) => a.order - b.order);
  const groups = data.groups.filter((g) => g.classId === classId);
  const periods = sectionPeriods(entries, groups);
  const over = periods > data.slotsPerWeek;
  const columns = COLUMNS.filter((c) => !c.senior || cls.level >= 11);
  const previous = (years.data?.years ?? []).filter((y) => y.id < (years.data?.current ?? "")).sort((a, b) => b.id.localeCompare(a.id))[0] ?? null;
  const unused = data.subjects.filter((s) => !entries.some((e) => e.subjectId === s.id));

  const sets: { id: string; title: string; hint?: string; rows: CurriculumEntry[] }[] = [
    { id: "core", title: "Compulsory", rows: entries.filter((e) => !e.optionalGroupId) },
    ...groups.map((g) => ({ id: g.id, title: g.name, hint: `Students choose ${g.chooseCount}; taught side by side`, rows: entries.filter((e) => e.optionalGroupId === g.id) })),
  ].filter((s) => s.rows.length);

  const set = (entry: CurriculumEntry, field: Field, value: number) => {
    const patch: Partial<CurriculumInput> = { [field]: value };
    // A new full mark brings the usual pass mark with it.
    if (field === "theoryFM") patch.theoryPM = passMarks(value);
    if (field === "practicalFM") patch.practicalPM = passMarks(value);
    void change.save({ ...inputOfEntry(entry), ...patch });
  };

  const row = (entry: CurriculumEntry, subject: Subject) => (
    <tr key={entry.id} className="border-t border-border">
      <th scope="row" className="sticky left-0 z-10 bg-card py-2 pr-3 text-left font-medium text-fg">
        <span className="flex items-center gap-2 whitespace-nowrap">
          <SubjectDot colorIndex={subject.colorIndex} />
          {subject.name}
        </span>
        {groups.length > 0 && canEdit && (
          <span className="block pl-4 text-xs font-normal text-fg-muted">
            <CellPick
              label={`How ${subject.name} is taken`}
              value={entry.optionalGroupId ?? ""}
              text={entry.optionalGroupId ? "Optional" : "Compulsory"}
              options={[{ value: "", label: "Compulsory" }, ...groups.map((g) => ({ value: g.id, label: `Optional: ${g.name}` }))]}
              onPick={(v) => void change.save({ ...inputOfEntry(entry), optionalGroupId: v || null, required: !v })}
            />
          </span>
        )}
      </th>
      {columns.map((c) => (
        <td key={c.key} className="px-2 py-2 text-right">
          {c.practical && !subject.components.practical ? (
            <span className="text-fg-muted">—</span>
          ) : (
            <NumberCell value={entry[c.key] ?? 0} label={`${c.label} of ${subject.name}`} disabled={!canEdit} onCommit={(v) => set(entry, c.key, v)} />
          )}
        </td>
      ))}
      <td className="px-2 py-2 text-right font-semibold tabular text-fg">{format.number(entry.theoryFM + entry.practicalFM)}</td>
      {canEdit && (
        <td className="py-2 pl-1 text-right">
          <Dropdown
            items={[{ value: "remove", label: "Remove from curriculum", icon: Trash2, tone: "danger" }]}
            onSelect={() => void change.remove(entry.id)}
            trigger={<IconButton icon={MoreVertical} label={`Actions for ${subject.name}`} size="xs" variant="ghost" />}
          />
        </td>
      )}
    </tr>
  );

  return (
    <Card
      title={`Curriculum of ${cls.name}`}
      subtitle={`${format.number(periods)} of ${format.number(data.slotsPerWeek)} teaching periods a week used${over ? ": more than the bell schedule has" : ""}`}
      wrapHeader
      actions={
        canEdit ? (
          <>
            {unused.length > 0 && (
              <Dropdown
                className="max-h-64 overflow-y-auto"
                items={unused.map((s) => ({ value: s.id, label: s.name }))}
                onSelect={(id) => void change.save(newEntry(cls.id, streamId, subjects.get(id)!, cls.level))}
                trigger={
                  <Button size="sm" variant="outline">
                    <Plus aria-hidden /> Subject
                  </Button>
                }
              />
            )}
            <Dropdown
              items={[
                { value: "class", label: "Copy from another class" },
                { value: "year", label: "Copy from last year" },
                { value: "template", label: "Apply a template" },
              ]}
              onSelect={(v) => setCopy(v as "class")}
              trigger={
                <Button size="sm" variant="outline">
                  <Copy aria-hidden /> Copy from
                </Button>
              }
            />
          </>
        ) : undefined
      }
    >
      {cls.streams.length > 1 && <SegmentedControl options={cls.streams.map((s) => ({ value: s.id, label: s.name }))} value={streamId ?? ""} onChange={setStream} ariaLabel="Stream" size="sm" className="mb-3" />}
      <div role="meter" aria-label={`${periods} of ${data.slotsPerWeek} periods used`} aria-valuemin={0} aria-valuemax={data.slotsPerWeek} aria-valuenow={periods} className="mb-4 h-1.5 overflow-hidden rounded-pill bg-surface-muted">
        <div className={`h-full origin-left rounded-pill transition-transform duration-normal ${over ? "bg-danger" : "bg-primary"}`} style={{ transform: `scaleX(${Math.min(1, periods / Math.max(1, data.slotsPerWeek))})` }} />
      </div>
      {entries.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm">
            <caption className="sr-only">Curriculum of {cls.name}</caption>
            <thead>
              <tr className="text-xs text-fg-muted">
                <th scope="col" className="sticky left-0 bg-card py-2 pr-3 text-left font-medium">
                  Subject
                </th>
                {columns.map((c) => (
                  <th key={c.key} scope="col" className="px-2 py-2 text-right font-medium">
                    {c.label}
                  </th>
                ))}
                <th scope="col" className="px-2 py-2 text-right font-medium">
                  Total marks
                </th>
                {canEdit && <th scope="col" className="w-8" aria-label="Actions" />}
              </tr>
            </thead>
            {sets.map((s) => (
              <tbody key={s.id}>
                <tr>
                  <th scope="colgroup" colSpan={columns.length + 3} className="pb-1 pt-3 text-left text-xs font-semibold uppercase tracking-wide text-fg-muted">
                    {s.title}
                    {s.hint && <span className="ml-2 font-normal normal-case tracking-normal">{s.hint}</span>}
                  </th>
                </tr>
                {s.rows.map((e) => (subjects.has(e.subjectId) ? row(e, subjects.get(e.subjectId)!) : null))}
              </tbody>
            ))}
          </table>
        </div>
      ) : (
        <EmptyState title="No subjects yet" description="Add subjects, or apply a template to start." compact />
      )}
      <ImpactDialog change={change} />
      <CopyCurriculumDialog
        open={!!copy}
        onClose={() => setCopy(null)}
        initialKind={copy ?? "template"}
        targets={[{ value: classId, label: cls.name, classId, streamId }]}
        classes={(classes.data ?? []).map((c) => ({ id: c.id, name: c.name }))}
        previousYear={previous}
      />
    </Card>
  );
}
