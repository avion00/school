import { useState } from "react";
import { Archive, BookOpen, MoreVertical, Pencil, UserX } from "lucide-react";
import { Link } from "react-router-dom";

import { ArchiveDialog, type ArchiveTarget } from "@/components/academics/dialogs";
import { useMay } from "@/components/academics/state";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Dropdown } from "@/components/ui/Dropdown";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { FilterBar, SearchField, type ViewMode } from "@/components/ui/FilterBar";
import { IconButton } from "@/components/ui/icon-button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { useSubjects } from "@/hooks/academics";
import { useFormat } from "@/hooks/useFormat";
import { useUrlState } from "@/hooks/useUrlState";
import { DEPARTMENTS } from "@/lib/teachers";
import { subjectSurface } from "@/lib/timetable/subjectColors";
import { cn } from "@/lib/utils";
import type { SubjectView } from "@/services/academicsService";

import { SUBJECT_TYPE, subjectPhoto } from "./subjectMeta";


const KINDS = ["all", "compulsory", "optional", "extra-curricular", "archived"] as const;
type Kind = (typeof KINDS)[number];
const KIND_LABEL: Record<Kind, string> = { all: "All", compulsory: "Compulsory", optional: "Optional", "extra-curricular": "Extra-curricular", archived: "Archived" };

const DEFAULTS = { q: "", kind: "all", dept: "", staffed: "", used: "", view: "list" };

const department = (id: string | null) => DEPARTMENTS.find((d) => d.id === id)?.name ?? null;

/** Rounded tile in the subject's colour with its code: the subject's "avatar". */
export function SubjectTile({ subject, size = "md" }: { subject: Pick<SubjectView, "code" | "colorIndex" | "name">; size?: "md" | "lg" }) {
  return (
    <span aria-hidden className={cn("relative block shrink-0 overflow-hidden rounded-tile ring-1 ring-inset ring-black/5", subjectSurface(subject.colorIndex), size === "lg" ? "h-14 w-14" : "h-10 w-10")}>
      <img src={subjectPhoto(subject)} alt="" loading="lazy" decoding="async" draggable={false} className="h-full w-full object-cover" />
    </span>
  );
}

function Components({ c }: { c: SubjectView["components"] }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {c.theory && <StatusChip tone="neutral" appearance="outline" size="sm">Theory</StatusChip>}
      {c.practical && <StatusChip tone="neutral" appearance="outline" size="sm">Practical</StatusChip>}
      {!c.theory && !c.practical && <span className="text-fg-muted">—</span>}
    </span>
  );
}

function StatusDot({ active }: { active: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 text-body text-fg">
      <span aria-hidden className={cn("h-2 w-2 rounded-pill", active ? "bg-success" : "bg-fg-muted")} />
      {active ? "Active" : "Archived"}
    </span>
  );
}

function Teachers({ s, size = "sm" }: { s: SubjectView; size?: "xs" | "sm" }) {
  if (!s.teachers.length)
    return s.classIds.length ? (
      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-warning">
        <UserX className="h-4 w-4" aria-hidden />
        No teacher
      </span>
    ) : (
      <span className="text-fg-muted">—</span>
    );
  return (
    <Link to="/teachers/assignments" className="inline-flex items-center gap-2 rounded-pill hover:opacity-90" title={s.teachers.map((t) => t.name).join(", ")} onClick={(e) => e.stopPropagation()}>
      <AvatarGroup items={s.teachers.map((t) => ({ id: t.id, name: t.name, imageUrl: t.photoUrl ?? undefined }))} maxVisible={3} size={size} />
      <span className="sr-only">{s.teachers.map((t) => t.name).join(", ")}</span>
    </Link>
  );
}

/** Grid view: one card per subject. */
function SubjectCard({ s, onOpen, actions }: { s: SubjectView; onOpen?: () => void; actions?: React.ReactNode }) {
  const format = useFormat();
  return (
    <article
      className={cn(
        "group relative flex flex-col gap-4 rounded-card border border-border/60 bg-surface p-5 shadow-card transition-[transform,box-shadow] duration-normal ease-out",
        onOpen && "cursor-pointer hover:-translate-y-0.5 hover:shadow-card-hover",
      )}
      onClick={onOpen}
    >
      <div className="flex items-start gap-3">
        <SubjectTile subject={s} size="lg" />
        <div className="min-w-0 flex-1">
          {onOpen ? (
            <button type="button" className="block max-w-full truncate text-left font-semibold text-fg after:absolute after:inset-0 focus-visible:outline-none" onClick={onOpen}>
              {s.name}
            </button>
          ) : (
            <p className="truncate font-semibold text-fg">{s.name}</p>
          )}
          {s.nameNe && <p lang="ne" className="truncate text-sm text-fg-muted">{s.nameNe}</p>}
          <div className="mt-2 flex flex-wrap gap-1.5">
            <StatusChip tone={SUBJECT_TYPE[s.type].tone} size="sm">{SUBJECT_TYPE[s.type].label}</StatusChip>
            {s.status !== "active" && <StatusChip tone="neutral" size="sm">Archived</StatusChip>}
          </div>
        </div>
        {actions && <div className="relative z-10" onClick={(e) => e.stopPropagation()}>{actions}</div>}
      </div>
      <dl className="grid grid-cols-3 gap-2 rounded-tile bg-surface-muted px-3 py-2.5 text-center">
        <div>
          <dt className="text-2xs text-fg-muted">Code</dt>
          <dd className="text-sm font-semibold text-fg">{s.code}</dd>
        </div>
        <div>
          <dt className="text-2xs text-fg-muted">Classes</dt>
          <dd className="text-sm font-semibold tabular-nums text-fg">{format.number(s.classIds.length)}</dd>
        </div>
        <div>
          <dt className="text-2xs text-fg-muted">Teachers</dt>
          <dd className={cn("text-sm font-semibold tabular-nums", !s.teachers.length && s.classIds.length ? "text-warning" : "text-fg")}>{format.number(s.teachers.length)}</dd>
        </div>
      </dl>
      <div className="relative z-10 flex min-h-9 items-center justify-between gap-2">
        <Components c={s.components} />
        <Teachers s={s} size="xs" />
      </div>
    </article>
  );
}

/**
 * All subjects view of Academics › Subjects, laid out like the
 * student list: KPIs, then one card with search + filters, type tabs with
 * counts and the table (or cards).
 */
export function SubjectsList({ yearId, readOnly, onEdit, onAdd }: { yearId?: string; readOnly: boolean; onEdit: (s: SubjectView) => void; onAdd: () => void }) {
  const format = useFormat();
  const may = useMay(readOnly);
  const canEdit = may("academics.subjects.edit");
  const query = useSubjects(yearId);
  const [state, update, reset] = useUrlState(DEFAULTS);
  const [archive, setArchive] = useState<ArchiveTarget | null>(null);

  const all = query.data ?? [];
  const kind = (KINDS.includes(state.kind as Kind) ? state.kind : "all") as Kind;
  const text = state.q.trim().toLowerCase();

  // Everything except the type tab, so the tab counts follow the other filters.
  const filtered = all.filter(
    (s) =>
      (!text || [s.name, s.shortName, s.code, s.nameNe ?? ""].some((t) => t.toLowerCase().includes(text))) &&
      (!state.dept || s.departmentId === state.dept) &&
      (!state.staffed || (state.staffed === "yes" ? s.teachers.length > 0 : s.classIds.length > 0 && s.teachers.length === 0)) &&
      (!state.used || (state.used === "yes" ? s.classIds.length > 0 : s.classIds.length === 0)),
  );
  const inKind = (s: SubjectView, k: Kind) => (k === "archived" ? s.status !== "active" : s.status === "active" && (k === "all" || s.type === k));
  const rows = filtered.filter((s) => inKind(s, kind));
  const counts = Object.fromEntries(KINDS.map((k) => [k, filtered.filter((s) => inKind(s, k)).length])) as Record<Kind, number>;
  const view = (state.view === "grid" ? "grid" : "list") as ViewMode;
  const filtering = Boolean(text || state.dept || state.staffed || state.used);

  const menu = (s: SubjectView) =>
    canEdit && s.status === "active" ? (
      <Dropdown
        items={[
          { value: "edit", label: "Edit", icon: Pencil },
          { value: "archive", label: "Archive", icon: Archive, tone: "danger" },
        ]}
        onSelect={(v) => (v === "edit" ? onEdit(s) : setArchive({ kind: "subject", id: s.id, name: s.name }))}
        trigger={<IconButton icon={MoreVertical} label={`Actions for ${s.name}`} size="sm" variant="ghost" />}
      />
    ) : null;

  const columns: DataTableColumn<SubjectView>[] = [
    {
      key: "name",
      header: "Subject",
      card: "title",
      sortValue: (s) => s.name,
      render: (s) => (
        <span className="flex items-center gap-3">
          <SubjectTile subject={s} />
          <span className="min-w-0">
            <span className="block font-medium text-fg">{s.name}</span>
            <span className="block text-xs text-fg-muted">
              {s.code}
              {s.nameNe && (
                <span lang="ne">
                  {" · "}
                  {s.nameNe}
                </span>
              )}
            </span>
          </span>
        </span>
      ),
    },
    { key: "type", header: "Type", sortValue: (s) => s.type, render: (s) => <StatusChip tone={SUBJECT_TYPE[s.type].tone} size="sm">{SUBJECT_TYPE[s.type].label}</StatusChip> },
    { key: "components", header: "Components", showFrom: 900, render: (s) => <Components c={s.components} /> },
    { key: "department", header: "Department", showFrom: 1180, sortValue: (s) => department(s.departmentId) ?? "", render: (s) => department(s.departmentId) ?? <span className="text-fg-muted">—</span> },
    {
      key: "classes",
      header: "Classes",
      align: "right",
      sortValue: (s) => s.classIds.length,
      render: (s) =>
        s.classIds.length ? (
          <Link to="/academics/subjects" onClick={(e) => e.stopPropagation()} className="font-medium tabular-nums text-fg hover:text-primary" title={s.classNames.join(", ")}>
            {format.number(s.classIds.length)}
            <span className="sr-only"> classes: {s.classNames.join(", ")}</span>
          </Link>
        ) : (
          <span className="text-fg-muted">Not taught</span>
        ),
    },
    { key: "teachers", header: "Teachers", sortValue: (s) => s.teachers.length, render: (s) => <Teachers s={s} /> },
    {
      key: "fee",
      header: "Linked fee",
      showFrom: 1320,
      render: (s) =>
        s.feeName ? (
          <Link to="/finance/structure" onClick={(e) => e.stopPropagation()} className="text-fg hover:text-primary">
            {s.feeName}
          </Link>
        ) : (
          <span className="text-fg-muted">—</span>
        ),
    },
    { key: "status", header: "Status", showFrom: 760, sortValue: (s) => s.status, render: (s) => <StatusDot active={s.status === "active"} /> },
  ];

  return (
    <Stagger className="space-y-grid">
      <StaggerItem>
        <Card>
          <div className="space-y-4 p-card">
            <FilterBar
              leading={<SearchField value={state.q} onChange={(q) => update({ q })} placeholder="Search subjects…" label="Search subjects by name or code" className="w-full sm:w-64" />}
              filters={[
                { key: "dept", label: "Department", value: state.dept, options: DEPARTMENTS.map((d) => ({ value: d.id, label: d.name })), onChange: (v) => update({ dept: v }) },
                { key: "staffed", label: "Teachers", value: state.staffed, options: [{ value: "yes", label: "Has teachers" }, { value: "no", label: "No teacher" }], onChange: (v) => update({ staffed: v }) },
                { key: "used", label: "Classes", value: state.used, options: [{ value: "yes", label: "Taught" }, { value: "no", label: "Not taught" }], onChange: (v) => update({ used: v }) },
              ]}
              onClearAll={() => reset(["dept", "staffed", "used"])}
              view={view}
              onViewChange={(v) => update({ view: v })}
            />

            <div className="flex min-h-11 flex-wrap items-center gap-3">
              <SegmentedControl
                options={KINDS.map((k) => ({ value: k, label: KIND_LABEL[k], count: query.data ? counts[k] : undefined }))}
                value={kind}
                onChange={(k) => update({ kind: k })}
                size="md"
                variant="pills"
                ariaLabel="Subject type"
              />
            </div>

            {query.isError ? (
              <ErrorState compact onRetry={() => void query.refetch()} />
            ) : view === "list" ? (
              <DataTable
                caption="Subjects"
                columns={columns}
                rows={rows}
                loading={query.isPending}
                skeletonRows={8}
                rowKey={(s) => s.id}
                rowLabel={(s) => s.name}
                onRowClick={canEdit ? (s) => s.status === "active" && onEdit(s) : undefined}
                cardsOnPhone
                minWidth="min-w-[40rem]"
                rowActions={canEdit ? menu : undefined}
                empty={{
                  title: filtering || kind !== "all" ? "No subjects match these filters" : "No subjects yet",
                  icon: BookOpen,
                  action: canEdit && !filtering && kind === "all" ? <Button onClick={onAdd}>Add subject</Button> : undefined,
                }}
              />
            ) : query.isPending ? (
              <div className="grid gap-grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-56 rounded-card" />)}</div>
            ) : rows.length === 0 ? (
              <EmptyState compact title="No subjects match these filters" icon={BookOpen} />
            ) : (
              <div className="grid gap-grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {rows.map((s) => (
                  <SubjectCard key={s.id} s={s} onOpen={canEdit && s.status === "active" ? () => onEdit(s) : undefined} actions={menu(s)} />
                ))}
              </div>
            )}
          </div>
        </Card>
      </StaggerItem>
      <ArchiveDialog target={archive} onClose={() => setArchive(null)} />
    </Stagger>
  );
}
