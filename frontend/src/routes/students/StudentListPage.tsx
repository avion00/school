import { useMemo, useState } from "react";
import { CreditCard, Download, GraduationCap, Plus, Send, Trash2, Upload, UserX } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { Can } from "@/components/access/Can";
import { usePermissions } from "@/components/access/useAccess";
import { PageHeader } from "@/components/layout/PageHeader";
import { StudentListKpis } from "@/components/students/list/StudentListKpis";
import { StudentRowActions } from "@/components/students/list/StudentRowActions";
import { useStudentDangerActions } from "@/components/students/list/useStudentDangerActions";
import { FEE_STATE, rollCode, STUDENT_STATUS } from "@/components/students/meta";
import { PersonAvatar } from "@/components/ui/avatar";
import { BulkActionBar } from "@/components/ui/BulkActionBar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn, type TableSort } from "@/components/ui/DataTable";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { FilterBar, SearchField, type ViewMode } from "@/components/ui/FilterBar";
import { Pagination } from "@/components/ui/Pagination";
import { PersonCard, PersonCardSkeleton } from "@/components/ui/PersonCard";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { useBranding } from "@/hooks/useBranding";
import { useStudentAcademics, useStudents } from "@/hooks/students/useStudents";
import { useAudienceGroups } from "@/hooks/academics";
import { useUrlState } from "@/hooks/useUrlState";
import { cn } from "@/lib/utils";
import { studentService } from "@/services/student";
import type { StudentListQuery, StudentRow, StudentSortKey, StudentStatus, StudentTab } from "@/types/student";
import { useSensitiveView } from "@/hooks/audit/useSensitiveView";

const DEFAULTS = { stream: "", house: "", subject: "", q: "", class: "", section: "", gender: "", status: "", tab: "all", page: "1", size: "10", sort: "", view: "list" };
const TABS: StudentTab[] = ["all", "active", "inactive", "new"];
const TAB_LABEL: Record<StudentTab, string> = { all: "All", active: "Active", inactive: "Inactive", new: "New Admissions" };
const SORTABLE: StudentSortKey[] = ["name", "className", "roll", "attendancePct", "admissionDate"];

function parseSort(v: string): TableSort {
  const [key, dir] = v.split(":");
  return SORTABLE.includes(key as StudentSortKey) && (dir === "asc" || dir === "desc") ? { key, dir } : null;
}

function StatusDot({ status }: { status: StudentStatus }) {
  const s = STUDENT_STATUS[status];
  return (
    <span className="inline-flex items-center gap-2 text-body text-fg">
      <span aria-hidden className={s.tone === "success" ? "h-2 w-2 rounded-pill bg-success" : s.tone === "danger" ? "h-2 w-2 rounded-pill bg-danger" : "h-2 w-2 rounded-pill bg-fg-muted"} />
      {s.label}
    </span>
  );
}

/** Students › All Students (design image 2). */
export function StudentListPage() {
  const school = useBranding();
  const navigate = useNavigate();
  const [state, update, reset] = useUrlState(DEFAULTS);
  const [selected, setSelected] = useState<string[]>([]);
  const academics = useStudentAcademics();
  const groups = useAudienceGroups().data;
  const optional = [...new Map((groups?.optional ?? []).map((o) => [o.subjectId, { value: o.subjectId, label: o.name.replace(/ students$/, "") }])).values()];
  const danger = useStudentDangerActions({ onDeleted: () => setSelected([]) });
  const { check, access } = usePermissions();
  useSensitiveView(access.fields.studentPhones ? { key: "students:list-phones", module: "students", what: "Viewed the student list with guardian phone numbers" } : null);
  const canBulk = check("students.edit") || check("students.export") || check("students.delete") || check("communication.create");

  const tab = (TABS.includes(state.tab as StudentTab) ? state.tab : "all") as StudentTab;
  const page = Math.max(1, Number(state.page) || 1);
  const pageSize = [10, 20, 50].includes(Number(state.size)) ? Number(state.size) : 10;
  const sort = parseSort(state.sort);
  const view = (state.view === "grid" ? "grid" : "list") as ViewMode;

  const query: StudentListQuery = useMemo(
    () => ({
      search: state.q || undefined,
      classId: state.class || undefined,
      sectionId: state.section || undefined,
      streamId: state.stream || undefined,
      houseId: state.house || undefined,
      subjectId: state.subject || undefined,
      gender: (state.gender || undefined) as StudentListQuery["gender"],
      status: (state.status || undefined) as StudentStatus | undefined,
      tab,
      page,
      pageSize,
      sort: (() => {
        const parsed = parseSort(state.sort);
        return parsed ? { key: parsed.key as StudentSortKey, dir: parsed.dir } : null;
      })(),
    }),
    [state.q, state.class, state.section, state.stream, state.house, state.subject, state.gender, state.status, state.sort, tab, page, pageSize],
  );
  const students = useStudents(query);
  const rows = students.data?.rows ?? [];
  const counts = students.data?.counts;

  /** Filter changes go back to page 1 and drop the selection. */
  const setFilter = (patch: Partial<typeof DEFAULTS>) => {
    update({ ...patch, page: "1" });
    setSelected([]);
  };

  const classes = academics.data?.classes ?? [];
  const sections = (academics.data?.sections ?? []).filter((s) => !state.class || s.classId === state.class);
  const selectedRows = (ids: string[]) => ids.map((id) => rows.find((r) => r.id === id) ?? { id, name: "student" });

  const columns: DataTableColumn<StudentRow>[] = [
    {
      key: "name", header: "Student", sortable: true,
      render: (r) => (
        <span className="flex items-center gap-3">
          <PersonAvatar name={r.name} src={r.photoUrl} size="md" />
          <span className="min-w-0">
            <span className="block font-medium text-fg">{r.name}</span>
            <span className="block text-xs text-fg-muted">{r.admissionNo}</span>
          </span>
        </span>
      ),
    },
    {
      key: "className", header: "Class", sortable: true,
      render: (r) => <span className="text-fg">{r.className}{r.section ? <span className="text-fg-muted"> · {r.section}</span> : null}</span>,
    },
    { key: "roll", header: "Roll No.", sortable: true, showFrom: 760, render: (r) => <span className="tabular">{rollCode(r.className, r.section, r.roll)}</span> },
    {
      key: "guardian", header: "Guardian", showFrom: 1180,
      render: (r) => (
        <span className="block">
          <span className="block text-fg">{r.guardianName || "—"}</span>
          {r.guardianPhone && <span className="block text-xs text-fg-muted">{r.guardianPhone}</span>}
        </span>
      ),
    },
    {
      key: "attendancePct", header: "Attendance", sortable: true, align: "right", showFrom: 980,
      render: (r) => (r.attendancePct === null ? "—" : <span className={cn("font-medium tabular-nums", r.attendancePct < 75 ? "text-warning" : "text-fg")}>{Math.round(r.attendancePct)}%</span>),
    },
    {
      key: "fee", header: "Fees", showFrom: 880,
      render: (r) => (r.feeStatus ? <StatusChip tone={FEE_STATE[r.feeStatus].tone} appearance={FEE_STATE[r.feeStatus].appearance}>{FEE_STATE[r.feeStatus].label}</StatusChip> : "—"),
    },
    { key: "status", header: "Status", render: (r) => <StatusDot status={r.status} /> },
  ];

  const exportCsv = async () => {
    await studentService.exportStudents(query);
    toast.success("Student list exported.");
  };

  const pagination = {
    page,
    pageSize,
    total: students.data?.total ?? 0,
    onPageChange: (p: number) => update({ page: String(p) }),
    onPageSizeChange: (n: number) => update({ size: String(n), page: "1" }),
    itemLabel: "students",
  };

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Students", to: "/students" }, { label: "All Students" }]}
        title="Students"
        description={`Manage all enrolled students of ${school.name}`}
        actions={
          <>
            <Can permission="students.create">
              <Button variant="outline" size="lg" shape="pill" onClick={() => navigate("/students/import")}>
                <Upload aria-hidden />
                Import
              </Button>
            </Can>
            <Can permission="students.export">
              <Button variant="outline" size="lg" shape="pill" onClick={() => void exportCsv()}>
                <Download aria-hidden />
                Export
              </Button>
            </Can>
            <Can permission="students.create">
              <Button size="lg" shape="pill" onClick={() => navigate("/students/new")}>
                <Plus aria-hidden />
                Add Student
              </Button>
            </Can>
          </>
        }
      />

      <Stagger className="space-y-grid">
        <StudentListKpis />

        <StaggerItem>
          <Card>
            <div className="space-y-4 p-card">
              {/* Search, filters and the view toggle: one row that wraps as a whole. */}
              <FilterBar
                leading={<SearchField value={state.q} onChange={(q) => setFilter({ q })} placeholder="Search students…" label="Search students by name, admission number or phone" className="w-full sm:w-64" />}
                filters={[
                  { key: "class", label: "Class", value: state.class, options: classes.map((c) => ({ value: c.id, label: c.name })), onChange: (v) => setFilter({ class: v, section: "" }) },
                  { key: "section", label: "Section", value: state.section, options: sections.map((s) => ({ value: s.id, label: state.class ? `Section ${s.name}` : `${s.className} · ${s.name}` })), onChange: (v) => setFilter({ section: v }) },
                  ...(groups?.streams.length ? [{ key: "stream", label: "Stream", value: state.stream, options: groups.streams.map((s) => ({ value: s.id, label: s.name })), onChange: (v: string) => setFilter({ stream: v }) }] : []),
                  ...(groups?.houses.length ? [{ key: "house", label: "House", value: state.house, options: groups.houses.map((h) => ({ value: h.id, label: h.name })), onChange: (v: string) => setFilter({ house: v }) }] : []),
                  ...(optional.length ? [{ key: "subject", label: "Subject", allLabel: "All optional subjects", value: state.subject, options: optional, onChange: (v: string) => setFilter({ subject: v }) }] : []),
                  { key: "gender", label: "Gender", value: state.gender, options: [{ value: "Male", label: "Male" }, { value: "Female", label: "Female" }, { value: "Other", label: "Other" }], onChange: (v) => setFilter({ gender: v }) },
                  { key: "status", label: "Status", value: state.status, options: Object.entries(STUDENT_STATUS).map(([value, s]) => ({ value, label: s.label })), onChange: (v) => setFilter({ status: v }) },
                ]}
                onClearAll={() => {
                  reset(["class", "section", "stream", "house", "subject", "gender", "status", "page"]);
                  setSelected([]);
                }}
                view={view}
                onViewChange={(v) => update({ view: v })}
              />

              {/* Tabs; while rows are selected their actions take this row, so the table doesn't move. */}
              <div className="flex min-h-11 flex-wrap items-center gap-3">
                {selected.length > 0 ? (
                  <BulkActionBar
                    count={selected.length}
                    onClear={() => setSelected([])}
                    actions={[
                      { label: "Promote", icon: GraduationCap, permission: "students.edit", onClick: () => navigate(`/students/promotion?ids=${selected.join(",")}`) },
                      { label: "Generate ID Card", icon: CreditCard, permission: "students.export", onClick: () => navigate(`/students/id-cards?ids=${selected.join(",")}`) },
                      { label: "Send Message", icon: Send, permission: "communication.create", onClick: () => navigate("/messages/new") },
                      { label: "Delete", icon: Trash2, tone: "danger", permission: "students.delete", onClick: () => danger.askDelete(selectedRows(selected)) },
                    ]}
                  />
                ) : (
                  <SegmentedControl
                    options={TABS.map((t) => ({ value: t, label: TAB_LABEL[t], count: counts?.[t] }))}
                    value={tab}
                    onChange={(t) => setFilter({ tab: t })}
                    size="md"
                    variant="pills"
                    ariaLabel="Student status"
                  />
                )}
              </div>

              {view === "list" ? (
                <DataTable
                  caption="Students"
                  columns={columns}
                  hiddenColumns={access.fields.fees === "hidden" ? ["fee"] : []}
                  rows={rows}
                  rowKey={(r) => r.id}
                  loading={students.isPending}
                  skeletonRows={8}
                  dimmed={students.isPlaceholderData}
                  error={students.isError && !students.data ? { onRetry: () => void students.refetch() } : undefined}
                  selection={canBulk ? { selected, onChange: setSelected } : undefined}
                  sort={sort}
                  onSortChange={(s) => update({ sort: s ? `${s.key}:${s.dir}` : "", page: "1" })}
                  onRowClick={(r) => navigate(`/students/${r.id}`)}
                  rowLabel={(r) => r.name}
                  rowActions={(r) => <StudentRowActions row={r} onDelete={() => danger.askDelete([r])} onDeactivate={() => danger.askDeactivate(r)} />}
                  pagination={pagination}
                  minWidth="min-w-[40rem]"
                  empty={{ title: state.q || state.class || state.section || state.stream || state.house || state.subject || state.gender || state.status ? "No students match these filters" : "No students yet", icon: UserX }}
                />
              ) : (
                <div className={students.isPlaceholderData ? "opacity-60 transition-opacity duration-normal" : "transition-opacity duration-normal"}>
                  {students.isPending ? (
                    <div className="grid gap-grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">{Array.from({ length: 10 }, (_, i) => <PersonCardSkeleton key={i} />)}</div>
                  ) : students.isError && !students.data ? (
                    <ErrorState compact onRetry={() => void students.refetch()} />
                  ) : rows.length === 0 ? (
                    <EmptyState compact title="No students match these filters" icon={UserX} />
                  ) : (
                    <div className="grid gap-grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
                      {rows.map((r) => (
                        <PersonCard
                          key={r.id}
                          name={r.name}
                          photoUrl={r.photoUrl}
                          subtitle={`${r.className} · ${r.section ?? "—"} · ${rollCode(r.className, r.section, r.roll)}`}
                          chips={
                            <>
                              <StatusChip tone={STUDENT_STATUS[r.status].tone}>{STUDENT_STATUS[r.status].label}</StatusChip>
                              {r.feeStatus && <StatusChip tone={FEE_STATE[r.feeStatus].tone} appearance={FEE_STATE[r.feeStatus].appearance}>{FEE_STATE[r.feeStatus].label}</StatusChip>}
                            </>
                          }
                          stats={[
                            { label: "Attendance", value: r.attendancePct === null ? "—" : `${Math.round(r.attendancePct)}%` },
                            { label: "Guardian", value: r.guardianName.split(" ")[0] || "—" },
                          ]}
                          selected={selected.includes(r.id)}
                          onSelectedChange={(v) => setSelected((cur) => (v ? [...cur, r.id] : cur.filter((x) => x !== r.id)))}
                          onOpen={() => navigate(`/students/${r.id}`)}
                        />
                      ))}
                    </div>
                  )}
                  {(students.data?.total ?? 0) > 0 && <Pagination className="mt-4 border-t border-border pt-4" {...pagination} />}
                </div>
              )}
            </div>
          </Card>
        </StaggerItem>
      </Stagger>
      {danger.dialogs}
    </div>
  );
}
