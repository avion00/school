import { useMemo, useState } from "react";
import { Ban, ClipboardList, Download, Plus, Send, Upload, UserX } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { Can } from "@/components/access/Can";
import { SmartFilter } from "@/components/ai/SmartFilter";
import { PageHeader } from "@/components/layout/PageHeader";
import { PresenceStatus } from "@/components/live/Live";
import { TeacherListKpis } from "@/components/teachers/list/TeacherListKpis";
import { TeacherRowActions } from "@/components/teachers/list/TeacherRowActions";
import { useTeacherDangerActions } from "@/components/teachers/list/useTeacherDangerActions";
import { DEPARTMENT_TONE, EMPLOYMENT_LABEL, STATUS_LABEL, TAB_LABEL, TEACHER_TABS } from "@/components/teachers/meta";
import { PersonAvatar } from "@/components/ui/avatar";
import { BulkActionBar } from "@/components/ui/BulkActionBar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ClassBubbleGroup } from "@/components/ui/ClassChip";
import { DataTable, type DataTableColumn, type TableSort } from "@/components/ui/DataTable";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { FilterBar, SearchField, type ViewMode } from "@/components/ui/FilterBar";
import { Pagination } from "@/components/ui/Pagination";
import { PersonCard, PersonCardSkeleton } from "@/components/ui/PersonCard";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { WorkloadBar } from "@/components/ui/WorkloadBar";
import { useSmartFilter } from "@/hooks/teachers/useTeacherAi";
import { useTeachers } from "@/hooks/teachers/useTeachers";
import { useBreakpoint } from "@/hooks/useMediaQuery";
import { useUrlState } from "@/hooks/useUrlState";
import { downloadCsv } from "@/lib/csv";
import { cn } from "@/lib/utils";
import { ALL_SUBJECTS, DEPARTMENTS } from "@/lib/teachers";
import { teacherService } from "@/services/teacherService";
import type { DepartmentId, EmploymentType, TeacherListQuery, TeacherRow, TeacherStatus, TeacherTab } from "@/types/teacher";

const DEFAULTS = {
  q: "",
  department: "",
  subject: "",
  employment: "",
  status: "",
  free: "",
  ai: "",
  tab: "all",
  page: "1",
  size: "10",
  sort: "",
  view: "list",
};
const SORTABLE = ["name", "department", "workload", "attendance", "employeeId", "joined"];
const SMART_EXAMPLE = "free teachers in period 3";

function parseSort(v: string): TableSort {
  const [key, dir] = v.split(":");
  return SORTABLE.includes(key) && (dir === "asc" || dir === "desc") ? { key, dir } : null;
}

const CSV_HEADERS = ["Employee ID", "Name", "Department", "Subjects", "Classes", "Workload", "Limit", "Attendance %", "Today", "Employment", "Status", "Phone", "Email"];
const csvRow = (r: TeacherRow) => [
  r.employeeId, r.name, r.departmentName, r.subjects.join("; "), r.classes.join(" "), r.workload.used, r.workload.limit,
  r.attendancePct, r.presence, EMPLOYMENT_LABEL[r.employmentType], STATUS_LABEL[r.status], r.phone, r.email,
];

/** Teachers › All Teachers (design image 2). */
export function TeacherListPage() {
  const navigate = useNavigate();
  const [state, update, reset] = useUrlState(DEFAULTS);
  const [selected, setSelected] = useState<string[]>([]);
  const smart = useSmartFilter();
  const danger = useTeacherDangerActions({ onDone: () => setSelected([]) });

  const tab = (TEACHER_TABS.includes(state.tab as TeacherTab) ? state.tab : "all") as TeacherTab;
  const page = Math.max(1, Number(state.page) || 1);
  const pageSize = [10, 20, 50].includes(Number(state.size)) ? Number(state.size) : 10;
  const sort = parseSort(state.sort);
  // Phones get the card list instead of the wide table (the toggle applies from sm up).
  const wide = useBreakpoint("sm");
  const view = (state.view === "grid" || !wide ? "grid" : "list") as ViewMode;
  const freePeriod = /^[1-6]$/.test(state.free) ? Number(state.free) : null;

  const query: TeacherListQuery = useMemo(
    () => ({
      q: state.q,
      tab,
      department: (DEPARTMENTS.some((d) => d.id === state.department) ? state.department : "") as DepartmentId | "",
      subject: state.subject,
      employment: (["full-time", "part-time", "contract"].includes(state.employment) ? state.employment : "") as EmploymentType | "",
      status: (["active", "inactive"].includes(state.status) ? state.status : "") as TeacherStatus | "",
      freePeriod,
      sort: sort?.key ?? "",
      dir: sort?.dir ?? "asc",
      page,
      pageSize,
    }),
    [state.q, state.department, state.subject, state.employment, state.status, tab, freePeriod, sort?.key, sort?.dir, page, pageSize],
  );
  const teachers = useTeachers(query);
  const rows = teachers.data?.rows ?? [];
  const counts = teachers.data?.counts;
  const filtered = Boolean(state.q || state.department || state.subject || state.employment || state.status || freePeriod);

  /** Filter changes go back to page 1 and drop the selection. */
  const setFilter = (patch: Partial<typeof DEFAULTS>) => {
    update({ ...patch, page: "1" });
    setSelected([]);
  };

  const applySmartFilter = async (text: string) => {
    try {
      const result = await smart.mutateAsync(text);
      if (!result.summary) return "";
      const q = result.query;
      setFilter({
        tab: q.tab ?? "all",
        department: q.department ?? "",
        subject: q.subject ?? "",
        employment: q.employment ?? "",
        free: q.freePeriod ? String(q.freePeriod) : "",
        ai: result.summary,
      });
      toast.success(`Applied: ${result.summary}`);
      return result.summary;
    } catch {
      toast.error("The smart filter is unavailable right now.");
      return "";
    }
  };

  const columns: DataTableColumn<TeacherRow>[] = [
    {
      key: "name", header: "Teacher", sortable: true,
      render: (r) => (
        <span className="flex items-center gap-3">
          <PersonAvatar name={r.name} src={r.photoUrl} size="md" />
          <span className="min-w-0">
            <span className="block truncate font-medium text-fg">{r.name}</span>
            <span className="block text-xs text-fg-muted">{r.employeeId}</span>
          </span>
        </span>
      ),
    },
    { key: "department", header: "Department", sortable: true, showFrom: 720, render: (r) => <StatusChip tone={DEPARTMENT_TONE[r.department]}>{r.departmentName}</StatusChip> },
    {
      key: "subjects", header: "Subjects", showFrom: 1220,
      render: (r) => (
        <span className="flex flex-nowrap items-center gap-1.5 whitespace-nowrap">
          {r.subjects.slice(0, 2).map((s) => <StatusChip key={s} tone="neutral" appearance="outline">{s}</StatusChip>)}
          {r.subjects.length > 2 && <span className="text-xs text-fg-muted">+{r.subjects.length - 2}</span>}
        </span>
      ),
    },
    { key: "classes", header: "Classes", showFrom: 1060, render: (r) => <ClassBubbleGroup classes={r.classes} /> },
    { key: "workload", header: "Workload", sortable: true, render: (r) => <WorkloadBar used={r.workload.used} limit={r.workload.limit} name={r.name} compact className="w-36" /> },
    {
      key: "attendance", header: "Attendance", sortable: true, align: "right", showFrom: 880,
      render: (r) => <span className={cn("font-medium tabular-nums", r.attendancePct < 85 ? "text-warning" : "text-fg")}>{r.attendancePct}%</span>,
    },
    { key: "today", header: "Today", render: (r) => <PresenceStatus presence={r.presence} /> },
  ];

  const exportCsv = async (ids?: string[]) => {
    const all = await teacherService.getTeachers({ ...query, page: 1, pageSize: 10_000 });
    const list = ids ? all.rows.filter((r) => ids.includes(r.id)) : all.rows;
    downloadCsv(`teachers-${new Date().toISOString().slice(0, 10)}`, CSV_HEADERS, list.map(csvRow));
    toast.success(`${list.length} teachers exported.`);
  };

  const pagination = {
    page,
    pageSize,
    total: teachers.data?.total ?? 0,
    onPageChange: (p: number) => update({ page: String(p) }),
    onPageSizeChange: (n: number) => update({ size: String(n), page: "1" }),
    itemLabel: "teachers",
  };
  const refs = (ids: string[]) => ids.map((id) => ({ id, name: rows.find((r) => r.id === id)?.name ?? "teacher" }));

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Teachers", to: "/teachers" }, { label: "All Teachers" }]}
        title="Teachers"
        description="Manage your teaching staff, their classes and workload."
        actions={
          <>
            <Can permission="teachers.create">
              <Button variant="outline" size="lg" shape="pill" onClick={() => toast.info("Bulk teacher import is coming soon. Add teachers one by one or from a CV for now.")}>
                <Upload aria-hidden />
                Import
              </Button>
            </Can>
            <Can permission="teachers.export">
              <Button variant="outline" size="lg" shape="pill" onClick={() => void exportCsv()}>
                <Download aria-hidden />
                Export
              </Button>
            </Can>
            <Can permission="teachers.create">
              <Button size="lg" shape="pill" onClick={() => navigate("/teachers/new")}>
                <Plus aria-hidden />
                Add Teacher
              </Button>
            </Can>
          </>
        }
      />

      <Stagger className="space-y-grid">
        <TeacherListKpis />

        <StaggerItem>
          <Card>
            <div className="space-y-4 p-card">
              {/* Search, filters and the view toggle: one row that wraps as a whole. */}
              <FilterBar
                leading={<SearchField value={state.q} onChange={(q) => setFilter({ q })} placeholder="Search by name, ID, subject…" label="Search teachers" className="w-full sm:w-72" />}
                filters={[
                  { key: "department", label: "Department", value: query.department, options: DEPARTMENTS.map((d) => ({ value: d.id, label: d.name })), onChange: (v) => setFilter({ department: v, ai: "" }) },
                  { key: "subject", label: "Subject", value: state.subject, options: ALL_SUBJECTS.map((s) => ({ value: s, label: s })), onChange: (v) => setFilter({ subject: v, ai: "" }) },
                  { key: "employment", label: "Employment", value: query.employment, options: Object.entries(EMPLOYMENT_LABEL).map(([value, label]) => ({ value, label })), onChange: (v) => setFilter({ employment: v, ai: "" }) },
                  { key: "status", label: "Status", value: query.status, options: Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label })), onChange: (v) => setFilter({ status: v, ai: "" }) },
                ]}
                onClearAll={() => {
                  reset(["department", "subject", "employment", "status", "free", "ai", "page"]);
                  setSelected([]);
                }}
                view={view}
                onViewChange={(v) => update({ view: v })}
              />

              {/* Tabs and the smart filter; while rows are selected their actions take this row, so the table doesn't move. */}
              <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
                {selected.length > 0 ? (
                  <BulkActionBar
                    count={selected.length}
                    onClear={() => setSelected([])}
                    actions={[
                      { label: "Assign Classes", icon: ClipboardList, permission: "teachers.edit", onClick: () => navigate(`/teachers/assignments?teacher=${selected.join(",")}`) },
                      { label: "Send Message", icon: Send, permission: "communication.create", onClick: () => navigate("/messages/new") },
                      { label: "Export", icon: Download, permission: "teachers.export", onClick: () => void exportCsv(selected) },
                      { label: "Deactivate", icon: Ban, tone: "danger", permission: "teachers.edit", onClick: () => danger.askDeactivate(refs(selected)) },
                    ]}
                  />
                ) : (
                  <>
                    <SegmentedControl
                      options={TEACHER_TABS.map((t) => ({ value: t, label: TAB_LABEL[t], count: counts?.[t], tone: t === "overloaded" ? ("danger" as const) : undefined }))}
                      value={tab}
                      onChange={(t) => setFilter({ tab: t })}
                      size="md"
                      variant="pills"
                      ariaLabel="Teacher status"
                    />
                    <SmartFilter
                      example={SMART_EXAMPLE}
                      applied={state.ai || (freePeriod ? `Free in period ${freePeriod}` : undefined)}
                      onSubmit={applySmartFilter}
                      onClear={() => setFilter({ ai: "", free: "", department: "", subject: "", employment: "", tab: "all" })}
                    />
                  </>
                )}
              </div>

              {view === "list" ? (
                <DataTable
                  caption="Teachers"
                  columns={columns}
                  rows={rows}
                  rowKey={(r) => r.id}
                  loading={teachers.isPending}
                  skeletonRows={8}
                  dimmed={teachers.isPlaceholderData}
                  error={teachers.isError && !teachers.data ? { onRetry: () => void teachers.refetch() } : undefined}
                  selection={{ selected, onChange: setSelected }}
                  sort={sort}
                  onSortChange={(s) => update({ sort: s ? `${s.key}:${s.dir}` : "", page: "1" })}
                  onRowClick={(r) => navigate(`/teachers/${r.id}`)}
                  rowLabel={(r) => r.name}
                  rowActions={(r) => <TeacherRowActions row={r} onDelete={() => danger.askDelete([r])} onDeactivate={() => danger.askDeactivate([r])} />}
                  pagination={pagination}
                  minWidth="min-w-[40rem]"
                  empty={{ title: filtered || tab !== "all" ? "No teachers match these filters" : "No teachers yet", icon: UserX }}
                />
              ) : (
                <div className={teachers.isPlaceholderData ? "opacity-60 transition-opacity duration-normal" : "transition-opacity duration-normal"}>
                  {teachers.isPending ? (
                    <div className="grid gap-grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">{Array.from({ length: 10 }, (_, i) => <PersonCardSkeleton key={i} />)}</div>
                  ) : teachers.isError && !teachers.data ? (
                    <ErrorState compact onRetry={() => void teachers.refetch()} />
                  ) : rows.length === 0 ? (
                    <EmptyState compact title="No teachers match these filters" icon={UserX} />
                  ) : (
                    <div className="grid gap-grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
                      {rows.map((r) => (
                        <PersonCard
                          key={r.id}
                          name={r.name}
                          photoUrl={r.photoUrl}
                          subtitle={`${r.employeeId} · ${r.subjects.slice(0, 2).join(", ")}`}
                          chips={
                            <>
                              <StatusChip tone={DEPARTMENT_TONE[r.department]}>{r.departmentName}</StatusChip>
                              <PresenceStatus presence={r.presence} />
                            </>
                          }
                          stats={[
                            { label: "Workload", value: <span className={r.workload.used > r.workload.limit ? "text-danger" : undefined}>{r.workload.used}/{r.workload.limit}</span> },
                            { label: "Attendance", value: `${r.attendancePct}%` },
                          ]}
                          selected={selected.includes(r.id)}
                          onSelectedChange={(v) => setSelected((cur) => (v ? [...cur, r.id] : cur.filter((x) => x !== r.id)))}
                          onOpen={() => navigate(`/teachers/${r.id}`)}
                        />
                      ))}
                    </div>
                  )}
                  {(teachers.data?.total ?? 0) > 0 && <Pagination className="mt-4 border-t border-border pt-4" {...pagination} />}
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
