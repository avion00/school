import { useMemo, useState } from "react";
import { AlertTriangle, Copy, Layers, Plus, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";

import { ClassCard, type ClassActions } from "@/components/academics/ClassCard";
import { ArchiveDialog, BalanceDialog, ClassDrawer, RenumberDialog, SectionDrawer, ValidationDrawer, type ArchiveTarget } from "@/components/academics/dialogs";
import { CapacityBar, CellPick, ReadOnlyNotice, TeacherName, YearSelect } from "@/components/academics/shared";
import { report, sectionInput, useAcademicYear, useMay } from "@/components/academics/state";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { FilterBar, SearchField } from "@/components/ui/FilterBar";
import { KpiCard } from "@/components/ui/KpiCard";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { useAcademicIssues, useAcademicsWrite, useAcademicTeachers, useClasses, useRooms } from "@/hooks/academics";
import { useFormat } from "@/hooks/useFormat";
import { useBreakpoint } from "@/hooks/useMediaQuery";
import { useUrlState } from "@/hooks/useUrlState";
import { LEVEL_GROUPS } from "@/lib/academics/levels";
import { academicsService, type ClassView, type SectionInput } from "@/services/academicsService";
import type { SectionView } from "@/services/academicsFacts";
import type { ShiftId } from "@/types/academics";

const SHIFT_LABEL: Record<ShiftId, string> = { morning: "Morning", day: "Day" };


function SectionsTable({ rows, canEdit, issues }: { rows: SectionView[]; canEdit: boolean; issues: Map<string, string[]> }) {
  const format = useFormat();
  const rooms = useRooms();
  const teachers = useAcademicTeachers();
  const save = useAcademicsWrite(academicsService.saveSection);
  const apply = (s: SectionView, patch: Partial<SectionInput>) => void report(save.mutateAsync({ ...sectionInput(s), ...patch }), `Section ${s.short} saved`);

  const columns: DataTableColumn<SectionView>[] = [
    {
      key: "section",
      header: "Section",
      card: "title",
      sortValue: (s) => s.level * 100 + s.order,
      render: (s) => (
        <Link to={`/academics/classes/${s.classId}/sections/${s.id}`} className="font-medium text-fg hover:text-primary">
          {s.title}
        </Link>
      ),
    },
    ...(rows.some((s) => s.streamName) ? [{ key: "stream", header: "Stream", render: (s: SectionView) => s.streamName ?? "—", hideOnMobile: true }] : []),
    {
      key: "shift",
      header: "Shift",
      render: (s) => <CellPick label={`Shift of ${s.short}`} value={s.shift} text={SHIFT_LABEL[s.shift]} disabled={!canEdit} options={Object.entries(SHIFT_LABEL).map(([value, label]) => ({ value, label }))} onPick={(v) => apply(s, { shift: v as ShiftId })} />,
    },
    {
      key: "room",
      header: "Room",
      render: (s) => <CellPick label={`Room of ${s.short}`} value={s.roomId ?? ""} text={s.roomName ?? <span className="text-fg-muted">No room</span>} disabled={!canEdit} options={[{ value: "", label: "No room" }, ...(rooms.data ?? []).map((r) => ({ value: r.id, label: r.name }))]} onPick={(v) => apply(s, { roomId: v || null })} />,
    },
    {
      key: "teacher",
      header: "Class teacher",
      card: "full",
      render: (s) => (
        <CellPick
          label={`Class teacher of ${s.short}`}
          value={s.classTeacher?.id ?? ""}
          text={<TeacherName teacher={s.classTeacher} />}
          disabled={!canEdit}
          options={[{ value: "", label: "Not assigned" }, ...(teachers.data ?? []).map((t) => ({ value: t.id, label: t.name }))]}
          onPick={(v) => apply(s, { classTeacherId: v || null })}
        />
      ),
    },
    {
      key: "seats",
      header: "Seats",
      align: "right",
      render: (s) => format.number(s.capacity),
      sortValue: (s) => s.capacity,
      edit: canEdit ? { value: (s) => String(s.capacity), onCommit: (s, v) => apply(s, { capacity: Number(v) }), label: "Seats" } : undefined,
    },
    {
      key: "students",
      header: "Students",
      sortValue: (s) => s.students,
      render: (s) => (
        <span className="block w-32">
          <span className="flex items-baseline justify-between gap-2 text-sm tabular text-fg">
            {format.number(s.students)} / {format.number(s.capacity)}
            <span className="text-2xs text-fg-muted" title={`${s.boys} boys, ${s.girls} girls`}>
              {format.number(s.boys)}B · {format.number(s.girls)}G
            </span>
          </span>
          <CapacityBar students={s.students} capacity={s.capacity} size="xs" className="mt-1" />
        </span>
      ),
    },
    {
      key: "issues",
      header: "Issues",
      render: (s) => {
        const list = issues.get(s.id) ?? [];
        return list.length ? (
          <span className="inline-flex items-center gap-1 text-warning" title={list.join("\n")}>
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
            {format.number(list.length)}
            <span className="sr-only">: {list.join(". ")}</span>
          </span>
        ) : (
          <span className="text-fg-muted">None</span>
        );
      },
    },
  ];

  return <DataTable columns={columns} rows={rows} rowKey={(s) => s.id} caption="Sections" cardsOnPhone editingRow={() => canEdit} editAppearance="ghost" empty={{ title: "No sections match" }} />;
}

/** Academics › All Classes. */
export function AllClassesPage() {
  const format = useFormat();
  const year = useAcademicYear();
  const may = useMay(year.readOnly);
  const canEdit = may("academics.classes.edit");
  const [state, update] = useUrlState({ level: "all", q: "", view: "cards" });
  const wide = useBreakpoint("sm");
  const view = state.view === "table" && wide ? "table" : "cards";
  const classes = useClasses(year.yearId);
  const issues = useAcademicIssues(!year.readOnly);

  const [classDrawer, setClassDrawer] = useState<{ cls: ClassView | null } | null>(null);
  const [sectionFor, setSectionFor] = useState<ClassView | null>(null);
  const [balance, setBalance] = useState<ClassView | null>(null);
  const [renumber, setRenumber] = useState<SectionView[] | null>(null);
  const [archive, setArchive] = useState<ArchiveTarget | null>(null);
  const [checking, setChecking] = useState(false);
  const copy = useAcademicsWrite(() => academicsService.copyStructureFromLastYear());

  const all = useMemo(() => classes.data ?? [], [classes.data]);
  const sections = useMemo(() => all.flatMap((c) => c.sections), [all]);
  const students = sections.reduce((n, s) => n + s.students, 0);
  const capacity = sections.reduce((n, s) => n + s.capacity, 0);
  const list = useMemo(() => (year.readOnly ? [] : (issues.data ?? [])), [year.readOnly, issues.data]);

  const bySection = useMemo(() => {
    const out = new Map<string, string[]>();
    for (const i of list) if (i.sectionId) out.set(i.sectionId, [...(out.get(i.sectionId) ?? []), i.text]);
    return out;
  }, [list]);

  const q = state.q.trim().toLowerCase();
  const matches = (c: ClassView, s?: SectionView) =>
    !q || [c.name, ...(s ? [s.short, s.title, s.classTeacher?.name ?? "", s.roomName ?? ""] : c.sections.flatMap((x) => [x.short, x.classTeacher?.name ?? "", x.roomName ?? ""]))].some((t) => t.toLowerCase().includes(q));
  const inLevel = all.filter((c) => state.level === "all" || c.levelGroup === state.level);
  const shown = inLevel.filter((c) => matches(c));
  const rows = inLevel.flatMap((c) => c.sections.filter((s) => matches(c, s)));
  const groups = LEVEL_GROUPS.filter((g) => all.some((c) => c.levelGroup === g.id));
  /** "1–5", "Nursery–UKG": the first and last class of a level group. */
  const rangeOf = (id: string) => {
    const list = all.filter((c) => c.levelGroup === id).sort((a, b) => a.level - b.level);
    const name = (c: ClassView) => c.name.replace(/^Class\s+/, "");
    return list.length > 1 ? `${name(list[0])}–${name(list[list.length - 1])}` : list[0] ? name(list[0]) : id;
  };

  const actions: ClassActions = {
    onAddSection: setSectionFor,
    onEdit: (cls) => setClassDrawer({ cls }),
    onBalance: setBalance,
    onRenumber: (cls) => setRenumber(cls.sections),
    onArchive: (cls) => setArchive({ kind: "class", id: cls.id, name: cls.name }),
  };

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Academics" }, { label: "Classes" }]}
        title="Classes"
        description={year.name ? `Classes, sections and class teachers for ${year.name}.` : "Classes, sections and class teachers."}
        actions={
          <>
            <YearSelect year={year} />
            {!year.readOnly && (
              <Button variant="outline" size="lg" shape="pill" onClick={() => setChecking(true)}>
                <ShieldCheck aria-hidden /> Check Setup
              </Button>
            )}
            {canEdit && (
              <>
                <Button variant="outline" size="lg" shape="pill" disabled={copy.isPending} onClick={() => void report(copy.mutateAsync(undefined), (r) => (r.added ? `${r.added} sections copied from ${r.year}` : `Nothing to copy: every section of ${r.year} is already here`))}>
                  <Copy aria-hidden /> Copy from Last Year
                </Button>
                <Button size="lg" shape="pill" onClick={() => setClassDrawer({ cls: null })}>
                  <Plus aria-hidden /> Add Class
                </Button>
              </>
            )}
          </>
        }
      />
      <ReadOnlyNotice year={year} />

      {classes.isError ? (
        <ErrorState onRetry={() => void classes.refetch()} />
      ) : !classes.data ? (
        <div className="space-y-6" aria-busy="true">
          <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-32 rounded-card" />
            ))}
          </div>
          <div className="grid gap-grid md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-56 rounded-card" />
            ))}
          </div>
        </div>
      ) : (
        <Stagger className="space-y-grid">
          <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
            <StaggerItem>
              <KpiCard
                highlighted
                label="Classes"
                value={all.length}
                format={format.number}
                footer={<span className="inline-flex rounded-pill bg-primary-foreground/15 px-3 py-1 text-xs font-medium text-primary-foreground">{groups.length} {groups.length === 1 ? "level" : "levels"}</span>}
                arrow={{ label: "Show classes", onClick: () => update({ view: "cards" }) }}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="Sections"
                value={sections.length}
                format={format.number}
                footer={<p className="text-body text-fg-muted">{format.number(sections.filter((x) => x.classTeacher).length)} with a class teacher</p>}
                arrow={{ label: "Show sections", onClick: () => update({ view: "table" }) }}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="Students"
                value={year.readOnly ? "—" : students}
                format={format.number}
                arrow={year.readOnly ? undefined : { label: "Open the student list", to: "/students/list" }}
                footer={year.readOnly ? <p className="text-body text-fg-muted">Kept for the current year only</p> : <CapacityBar students={students} capacity={capacity} showText className="w-full" />}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="Setup Issues"
                tone={list.length ? "warning" : "default"}
                value={year.readOnly ? "—" : list.length}
                format={format.number}
                arrow={year.readOnly ? undefined : { label: "Open the setup check", onClick: () => setChecking(true) }}
                footer={<p className="text-body text-fg-muted">{list.length ? "Teachers, rooms and curriculum" : "Nothing needs attention"}</p>}
              />
            </StaggerItem>
          </div>

          <StaggerItem>
            <Card className="space-y-4 p-card">
              <FilterBar
                leading={
                  <>
                    <SearchField value={state.q} onChange={(value) => update({ q: value })} placeholder="Class, section, teacher or room" label="Search classes" className="w-full sm:w-72" />
                    {groups.length > 1 && (
                      <SegmentedControl
                        options={[{ value: "all", label: "All", count: all.length }, ...groups.map((g) => ({ value: g.id as string, label: rangeOf(g.id), srLabel: g.label, count: all.filter((c) => c.levelGroup === g.id).length }))]}
                        value={state.level}
                        onChange={(level) => update({ level })}
                        ariaLabel="Level"
                        variant="pills"
                        size="lg"
                        countStyle="badge"
                      />
                    )}
                  </>
                }
                filters={[]}
                onClearAll={() => update({ q: "" })}
                view={wide ? (view === "table" ? "list" : "grid") : undefined}
                onViewChange={wide ? (v) => update({ view: v === "list" ? "table" : "cards" }) : undefined}
              />
              {view === "table" && <SectionsTable rows={rows} canEdit={canEdit} issues={bySection} />}
            </Card>
          </StaggerItem>

          {view === "table" ? null : shown.length ? (
            <Stagger className="grid gap-grid md:grid-cols-2 xl:grid-cols-3">
              {shown.map((cls) => (
                <StaggerItem key={cls.id} className="h-full">
                  <ClassCard cls={cls} canEdit={canEdit} issues={list.filter((i) => i.classId === cls.id).map((i) => i.text)} actions={actions} />
                </StaggerItem>
              ))}
            </Stagger>
          ) : (
            <Card className="p-card">
              <EmptyState
                icon={Layers}
                title={all.length ? "No classes match" : "No classes yet"}
                description={all.length ? "Try another level or search." : "Add your first class to start enrolling students."}
                action={
                  all.length ? (
                    <Button variant="outline" onClick={() => update({ q: "", level: "all" })}>
                      Clear filters
                    </Button>
                  ) : canEdit ? (
                    <Button onClick={() => setClassDrawer({ cls: null })}>
                      <Plus aria-hidden /> Add Class
                    </Button>
                  ) : undefined
                }
              />
            </Card>
          )}
        </Stagger>
      )}

      <ClassDrawer open={!!classDrawer} onClose={() => setClassDrawer(null)} cls={classDrawer?.cls} taken={all.map((c) => c.level)} />
      <SectionDrawer open={!!sectionFor} onClose={() => setSectionFor(null)} cls={sectionFor} />
      <BalanceDialog cls={balance} onClose={() => setBalance(null)} />
      <RenumberDialog sections={renumber} onClose={() => setRenumber(null)} />
      <ArchiveDialog target={archive} onClose={() => setArchive(null)} />
      <ValidationDrawer open={checking} onClose={() => setChecking(false)} />
    </div>
  );
}
