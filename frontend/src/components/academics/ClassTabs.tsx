/** Class details: the Sections, Teachers and Overview tabs. */
import { useState } from "react";
import { Archive, ExternalLink, MoreVertical, Pencil, Plus } from "lucide-react";
import { Link } from "react-router-dom";

import { ArchiveDialog, SectionDrawer, type ArchiveTarget } from "@/components/academics/dialogs";
import { CapacityBar, CellPick, TeacherName } from "@/components/academics/shared";
import { SortableList } from "@/components/academics/SortableList";
import { SyllabusProgressBar } from "@/components/academics/SyllabusProgressBar";
import { PillBarChart } from "@/components/charts/ColumnChart";
import { RingChart } from "@/components/charts/RingChart";
import { PersonAvatar } from "@/components/ui/avatar";
import { report, sectionInput } from "@/components/academics/state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Dropdown } from "@/components/ui/Dropdown";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/icon-button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Skeleton } from "@/components/ui/skeleton";
import { useAcademicsWrite, useAcademicTeachers, useClassOverview, useRooms } from "@/hooks/academics";
import { useFormat } from "@/hooks/useFormat";
import { syllabusState } from "@/lib/academics/syllabus";
import { academicsService, type ClassView, type SectionInput } from "@/services/academicsService";
import type { SectionView } from "@/services/academicsFacts";
import type { ShiftId, Subject } from "@/types/academics";

const SHIFT_LABEL: Record<ShiftId, string> = { morning: "Morning", day: "Day" };


/* ── Sections ─────────────────────────────────────────────────────────── */

/** A value typed in place; saved when the field is left. */
function InlineInput({ value, label, onCommit, disabled, numeric, className }: { value: string; label: string; onCommit: (v: string) => void; disabled: boolean; numeric?: boolean; className?: string }) {
  if (disabled) return <span className={className}>{value}</span>;
  return (
    <input
      key={value}
      defaultValue={value}
      aria-label={label}
      inputMode={numeric ? "numeric" : undefined}
      onBlur={(e) => e.target.value !== value && onCommit(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") e.currentTarget.value = value;
      }}
      className={`h-7 rounded-control border border-transparent bg-transparent px-1.5 text-sm text-fg hover:border-border focus:border-border focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/30 ${className ?? ""}`}
    />
  );
}

export function SectionRow({ section, cls, canEdit, onEdit, onArchive }: { section: SectionView; cls: ClassView; canEdit: boolean; onEdit: () => void; onArchive: () => void }) {
  const format = useFormat();
  const rooms = useRooms();
  const teachers = useAcademicTeachers();
  const save = useAcademicsWrite(academicsService.saveSection);
  const apply = (patch: Partial<SectionInput>) => void report(save.mutateAsync({ ...sectionInput(section), ...patch }), `Section ${section.short} saved`);

  return (
    <div className="grid gap-x-4 gap-y-2 py-3 md:grid-cols-[minmax(8rem,1fr)_minmax(10rem,1.3fr)_minmax(8rem,1fr)_6rem_minmax(8rem,1fr)_auto] md:items-center">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-sm text-fg-muted">Section</span>
          <InlineInput value={section.name} label={`Name of section ${section.short}`} disabled={!canEdit} onCommit={(name) => apply({ name })} className="w-16 font-semibold" />
        </div>
        {cls.hasStreams && <CellPick label={`Stream of ${section.short}`} value={section.streamId ?? ""} text={<span className="text-xs">{section.streamName ?? "No stream"}</span>} disabled={!canEdit} options={cls.streams.map((s) => ({ value: s.id, label: s.name }))} onPick={(v) => apply({ streamId: v })} />}
      </div>
      <div className="min-w-0 text-sm">
        <CellPick
          label={`Class teacher of ${section.short}`}
          value={section.classTeacher?.id ?? ""}
          text={<TeacherName teacher={section.classTeacher} missing="No class teacher" />}
          disabled={!canEdit}
          options={[{ value: "", label: "Not assigned" }, ...(teachers.data ?? []).map((t) => ({ value: t.id, label: t.name }))]}
          onPick={(v) => apply({ classTeacherId: v || null })}
        />
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-1 text-sm">
        <CellPick label={`Room of ${section.short}`} value={section.roomId ?? ""} text={section.roomName ?? <span className="text-fg-muted">No room</span>} disabled={!canEdit} options={[{ value: "", label: "No room" }, ...(rooms.data ?? []).map((r) => ({ value: r.id, label: r.name }))]} onPick={(v) => apply({ roomId: v || null })} />
        <CellPick label={`Shift of ${section.short}`} value={section.shift} text={<span className="text-xs text-fg-muted">{SHIFT_LABEL[section.shift]}</span>} disabled={!canEdit} options={Object.entries(SHIFT_LABEL).map(([value, label]) => ({ value, label }))} onPick={(v) => apply({ shift: v as ShiftId })} />
      </div>
      <div className="flex items-center gap-1.5 text-sm">
        <InlineInput value={String(section.capacity)} label={`Seats in ${section.short}`} numeric disabled={!canEdit} onCommit={(v) => apply({ capacity: Number(v) })} className="w-14 tabular" />
        <span className="text-xs text-fg-muted">seats</span>
      </div>
      <Link to={`/academics/classes/${cls.id}/sections/${section.id}`} className="min-w-0 rounded-control hover:opacity-80">
        <span className="text-sm tabular text-fg">{format.number(section.students)} students</span>
        <CapacityBar students={section.students} capacity={section.capacity} size="xs" className="mt-1" />
        <span className="text-xs text-fg-muted">
          {format.number(section.boys)} boys · {format.number(section.girls)} girls
        </span>
      </Link>
      <div className="flex items-center justify-end gap-1">
        <Button asChild variant="outline" size="xs">
          <Link to={`/academics/classes/${cls.id}/sections/${section.id}`}>Open</Link>
        </Button>
        {canEdit && (
          <Dropdown
            items={[
              { value: "edit", label: "Edit", icon: Pencil },
              { value: "archive", label: "Archive", icon: Archive, tone: "danger" as const },
            ]}
            onSelect={(v) => (v === "edit" ? onEdit() : onArchive())}
            trigger={<IconButton icon={MoreVertical} label={`Actions for ${section.short}`} size="xs" variant="ghost" />}
          />
        )}
      </div>
    </div>
  );
}

export function SectionsTab({ cls, canEdit, onMoveFirst }: { cls: ClassView; canEdit: boolean; onMoveFirst: (section: SectionView) => void }) {
  const [drawer, setDrawer] = useState<{ section: SectionView | null } | null>(null);
  const [archive, setArchive] = useState<ArchiveTarget | null>(null);
  const reorder = useAcademicsWrite((ids: string[]) => academicsService.reorderSections(cls.id, ids));

  return (
    <Card
      title="Sections"
      subtitle={canEdit ? "Change any field in place; drag to reorder" : undefined}
      actions={
        canEdit ? (
          <Button size="sm" onClick={() => setDrawer({ section: null })}>
            <Plus aria-hidden /> Section
          </Button>
        ) : undefined
      }
    >
      {cls.sections.length ? (
        <SortableList
          items={cls.sections}
          labelOf={(s) => `section ${s.name}`}
          disabled={!canEdit}
          className="divide-y divide-border"
          onReorder={(ids) => void report(reorder.mutateAsync(ids), "Order saved")}
          render={(s) => (
            <SectionRow
              section={s}
              cls={cls}
              canEdit={canEdit}
              onEdit={() => setDrawer({ section: s })}
              onArchive={() => setArchive({ kind: "section", id: s.id, name: `Section ${s.short}`, unblock: s.students ? { label: "Move students first", run: () => (setArchive(null), onMoveFirst(s)) } : undefined })}
            />
          )}
        />
      ) : (
        <EmptyState title="No sections yet" description="Add a section to enrol students." compact />
      )}
      <SectionDrawer open={!!drawer} onClose={() => setDrawer(null)} cls={cls} section={drawer?.section} />
      <ArchiveDialog target={archive} onClose={() => setArchive(null)} />
    </Card>
  );
}

/* ── Teachers ─────────────────────────────────────────────────────────── */

export interface MatrixRow {
  section: SectionView;
  cells: { subjectId: string; teacher: { id: string; name: string; photoUrl: string | null } | null }[];
}

export function TeachersTab({ cls, matrix, subjects, canEdit }: { cls: ClassView; matrix: MatrixRow[]; subjects: Subject[]; canEdit: boolean }) {
  const teachers = useAcademicTeachers();
  const setTeacher = useAcademicsWrite((input: { sectionId: string; teacherId: string | null }) => academicsService.setClassTeacher(input.sectionId, input.teacherId));
  const used = new Set(matrix.flatMap((r) => r.cells.map((c) => c.subjectId)));
  const gaps = cls.dailyOps ? matrix.reduce((n, r) => n + r.cells.filter((c) => !c.teacher).length, 0) : 0;

  const columns: DataTableColumn<MatrixRow>[] = [
    { key: "section", header: "Section", card: "title", render: (r) => <span className="font-medium">{r.section.short}</span> },
    ...subjects
      .filter((s) => used.has(s.id))
      .map((s) => ({
        key: s.id,
        header: s.shortName,
        render: (r: MatrixRow) => {
          const cell = r.cells.find((c) => c.subjectId === s.id);
          if (!cell) return <span className="text-fg-muted">—</span>;
          return cell.teacher ? (
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <PersonAvatar name={cell.teacher.name} src={cell.teacher.photoUrl} size="xs" />
              <span className="text-xs">{cell.teacher.name.replace(/^(Mr|Mrs|Ms)\. /, "")}</span>
            </span>
          ) : (
            <span className="inline-block rounded-control border border-dashed border-warning/60 bg-warning-soft px-2 py-0.5 text-xs text-warning">Missing</span>
          );
        },
      })),
  ];

  return (
    <div className="space-y-4">
      <Card
        title="Subject teachers"
        subtitle={cls.dailyOps ? (gaps ? `${gaps} ${gaps === 1 ? "subject has" : "subjects have"} no teacher` : "Every subject has a teacher") : "This class has no timetable, so subject teachers are optional"}
        actions={
          canEdit && cls.dailyOps ? (
            <Button asChild size="sm" variant="outline">
              <Link to={`/teachers/assignments?class=${cls.id}`}>
                Edit in Teacher Assignments <ExternalLink aria-hidden />
              </Link>
            </Button>
          ) : undefined
        }
      >
        <DataTable columns={columns} rows={matrix} rowKey={(r) => r.section.id} caption={`Subject teachers of ${cls.name}`} minWidth="min-w-[40rem]" empty={{ title: "No sections yet" }} />
      </Card>
      <Card title="Class teachers">
        <ul className="divide-y divide-border">
          {cls.sections.map((s) => (
            <li key={s.id} className="flex items-center gap-3 py-2.5 text-sm">
              <span className="w-12 font-medium text-fg">{s.short}</span>
              <span className="min-w-0 flex-1">
                <TeacherName teacher={s.classTeacher} missing="No class teacher" />
              </span>
              {canEdit && (
                <Dropdown
                  value={s.classTeacher?.id ?? ""}
                  className="max-h-64 overflow-y-auto"
                  items={[{ value: "", label: "Not assigned" }, ...(teachers.data ?? []).map((t) => ({ value: t.id, label: t.name }))]}
                  onSelect={(v) => void report(setTeacher.mutateAsync({ sectionId: s.id, teacherId: v || null }), `Class teacher of ${s.short} saved`)}
                  trigger={
                    <Button variant="outline" size="xs" aria-label={`Change the class teacher of ${s.short}`}>
                      Change
                    </Button>
                  }
                />
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/* ── Overview ─────────────────────────────────────────────────────────── */

export function OverviewTab({ cls }: { cls: ClassView }) {
  const format = useFormat();
  const overview = useClassOverview(cls.id);
  const data = overview.data;
  if (!data) return <Skeleton className="h-80 w-full rounded-card" />;
  const collected = data.fees.billed ? (data.fees.paid / data.fees.billed) * 100 : 0;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Attendance by section" subtitle="This term">
        <ul className="space-y-3">
          {data.attendance.map((a) => (
            <li key={a.sectionId}>
              <Link to={`/attendance/students/${cls.id}/${a.sectionId.slice(cls.id.length + 1)}`} className="flex items-center gap-3 text-sm hover:text-primary">
                <span className="w-12 font-medium">{a.short}</span>
                {a.students ? <ProgressBar value={a.percent} label={`Attendance of ${a.short}`} showValue formatValue={(v) => format.percent(v, 0)} className="flex-1" /> : <span className="text-fg-muted">No students</span>}
              </Link>
            </li>
          ))}
        </ul>
        {!data.attendance.length && <EmptyState title="No sections yet" compact />}
      </Card>

      <Card title="Latest results by subject" subtitle={data.exam?.name ?? "No published results yet"} arrow={data.exam && cls.sections[0] ? { label: "Open results", to: `/exams/results?section=${cls.sections[0].id}` } : undefined}>
        {data.results.length ? (
          <PillBarChart title={`Average marks by subject in ${cls.name}`} data={data.results.map((r) => ({ label: r.subject, value: r.percent }))} max={100} height={180} formatValue={(v) => format.percent(v, 0)} valueLabels />
        ) : (
          <EmptyState title="No results yet" description="They appear after an exam's results are published." compact />
        )}
      </Card>

      <Card title="Syllabus by subject" subtitle="Average of the sections; the line marks today's plan" arrow={{ label: "Open syllabus", to: `/academics/syllabus?class=${cls.id}&tab=progress` }}>
        {data.syllabus.length ? (
          <ul className="space-y-2.5">
            {data.syllabus.map((s) => (
              <li key={s.subjectId}>
                <Link to={`/academics/syllabus?class=${cls.id}&subject=${s.subjectId}&tab=progress`} className="grid grid-cols-[6.5rem_1fr] items-center gap-3 text-sm hover:text-primary">
                  <span className="truncate">{s.subject}</span>
                  <SyllabusProgressBar actual={s.actual} expected={s.expected} state={syllabusState(s.actual, s.expected)} label={s.subject} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No chapters planned" description="Plan them on the Syllabus page." compact />
        )}
      </Card>

      <Card title="Fee collection" subtitle="Billed this year" arrow={{ label: "Open dues", to: "/finance/dues" }}>
        {data.fees.billed ? (
          <div className="flex flex-wrap items-center gap-6">
            <RingChart value={collected} label={`${format.percent(collected, 0)} collected`} showValue size="lg" format={(v) => format.percent(v, 0)} />
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-xs text-fg-muted">Collected</dt>
                <dd className="font-semibold tabular text-fg">{format.money(data.fees.paid)}</dd>
              </div>
              <div>
                <dt className="text-xs text-fg-muted">Billed</dt>
                <dd className="font-semibold tabular text-fg">{format.money(data.fees.billed)}</dd>
              </div>
            </dl>
          </div>
        ) : (
          <EmptyState title="Nothing billed yet" compact />
        )}
      </Card>
    </div>
  );
}
