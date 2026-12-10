import { useMemo, useState } from "react";
import { Archive, BadgeCheck, ChevronDown, Download, MessageSquare, NotebookPen, PhoneOff, Plus, Smartphone, Tag, Upload, UserX } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { Can } from "@/components/access/Can";
import { usePermissions } from "@/components/access/useAccess";
import { Sparkline } from "@/components/charts/Sparkline";
import { commPaths } from "@/components/communication/meta";
import { PageHeader } from "@/components/layout/PageHeader";
import { ParentListKpis } from "@/components/parents/list/ParentListKpis";
import { ParentQuickView } from "@/components/parents/list/ParentQuickView";
import { ParentRowActions, type ParentRowHandlers } from "@/components/parents/list/ParentRowActions";
import { APP_STATUS, BAND, LANGUAGE_LABEL, lastActive, PARENT_TAB_EMPTY, PARENT_TAB_LABEL, PARENT_TABS, RELATION_LABEL } from "@/components/parents/meta";
import { useAccountActions } from "@/components/users/useAccountActions";
import { PersonAvatar } from "@/components/ui/avatar";
import { BulkActionBar } from "@/components/ui/BulkActionBar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn, type TableSort } from "@/components/ui/DataTable";
import { Dropdown } from "@/components/ui/Dropdown";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { FilterBar, SearchField, type ViewMode } from "@/components/ui/FilterBar";
import { FormField } from "@/components/ui/form-field";
import { Pagination } from "@/components/ui/Pagination";
import { PersonCard, PersonCardSkeleton } from "@/components/ui/PersonCard";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { useSensitiveView } from "@/hooks/audit/useSensitiveView";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import {
  useAddParentNote,
  useArchiveParents,
  useExportParents,
  useInviteParents,
  useParents,
  useTagParents,
} from "@/hooks/parents/useParents";
import { useStudentAcademics } from "@/hooks/students/useStudents";
import { useFormat } from "@/hooks/useFormat";
import { useUrlState } from "@/hooks/useUrlState";
import { cn } from "@/lib/utils";
import { PARENT_TAGS } from "@/services/parentsService";
import type { AppStatus, EngagementBand, GuardianRow, NoteVisibility, ParentLanguage, ParentsListQuery, ParentTab, Relation } from "@/types/parents";

const DEFAULTS = { q: "", class: "", section: "", relation: "", app: "", language: "", tag: "", band: "", tab: "all", page: "1", size: "20", sort: "", view: "list" };
const SORTABLE = ["name", "children", "engagement", "dues"];

function parseSort(v: string): TableSort {
  const [key, dir] = v.split(":");
  return SORTABLE.includes(key) && (dir === "asc" || dir === "desc") ? { key, dir } : null;
}


function Children({ row }: { row: GuardianRow }) {
  const shown = row.children.slice(0, 2);
  const more = row.children.length - shown.length;
  return (
    <span className="flex flex-wrap items-center gap-1">
      {shown.map((c) => (
        <Link
          key={c.id}
          to={`/students/${c.id}`}
          onClick={(e) => e.stopPropagation()}
          className="rounded-pill bg-surface-muted px-2 py-0.5 text-xs font-medium text-fg hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        >
          {c.firstName} · {c.label}
        </Link>
      ))}
      {more > 0 && <span className="rounded-pill px-1.5 text-xs font-medium text-fg-muted">+{more}</span>}
    </span>
  );
}

/** Relation tabs stay in view; the working lists sit in "More lists". */
const MAIN_TABS: ParentTab[] = ["all", "fathers", "mothers", "others"];
const MORE_TABS: ParentTab[] = PARENT_TABS.filter((t) => !MAIN_TABS.includes(t));

/** Parents › All Parents. */
export function ParentListPage() {
  const navigate = useNavigate();
  const format = useFormat();
  const [state, update, reset] = useUrlState(DEFAULTS);
  const [selected, setSelected] = useState<string[]>([]);
  const [quick, setQuick] = useState<string | null>(null);
  const [archiving, setArchiving] = useState<GuardianRow[] | null>(null);
  const [tagging, setTagging] = useState<string | null>(null);
  const [noting, setNoting] = useState<GuardianRow | null>(null);
  const [note, setNote] = useState({ text: "", visibility: "class-teachers" as NoteVisibility });
  const narrow = !useMediaQuery("(min-width: 768px)");
  const academics = useStudentAcademics();
  const { check } = usePermissions();
  const accounts = useAccountActions();
  const archive = useArchiveParents();
  const invite = useInviteParents();
  const tagger = useTagParents();
  const exporter = useExportParents();
  const addNote = useAddParentNote();
  const phones = check("parents.contacts.view");
  useSensitiveView(phones ? { key: "parents:list-phones", module: "parents", what: "Viewed the parent list with phone numbers" } : null);
  const canBulk = check("parents.edit") || check("parents.export") || check("communication.create");

  const tab = (PARENT_TABS.includes(state.tab as ParentTab) ? state.tab : "all") as ParentTab;
  const page = Math.max(1, Number(state.page) || 1);
  const pageSize = [20, 50, 100].includes(Number(state.size)) ? Number(state.size) : 20;
  const sort = parseSort(state.sort);
  const view = (narrow || state.view === "grid" ? "grid" : "list") as ViewMode;

  const query: ParentsListQuery = useMemo(
    () => ({
      tab,
      q: state.q,
      classId: state.class,
      sectionId: state.section,
      relation: state.relation as Relation | "",
      app: state.app as AppStatus | "",
      language: state.language as ParentLanguage | "",
      tag: state.tag,
      band: state.band as EngagementBand | "",
      sort: sort?.key ?? "children",
      dir: sort?.dir ?? "asc",
      page,
      pageSize,
    }),
    [tab, state.q, state.class, state.section, state.relation, state.app, state.language, state.tag, state.band, sort?.key, sort?.dir, page, pageSize],
  );
  const parents = useParents(query);
  const rows = parents.data?.rows ?? [];
  const counts = parents.data?.counts;
  const filtered = Boolean(state.q || state.class || state.section || state.relation || state.app || state.language || state.tag || state.band);

  const setFilter = (patch: Partial<typeof DEFAULTS>) => {
    update({ ...patch, page: "1" });
    setSelected([]);
  };

  const classes = academics.data?.classes ?? [];
  const sections = (academics.data?.sections ?? []).filter((s) => !state.class || s.classId === state.class);
  const rowsOf = (ids: string[]) => rows.filter((r) => ids.includes(r.id));

  /* ── Actions ── */
  const inviteRows = (list: GuardianRow[]) =>
    invite.mutate(list.map((r) => r.id), {
      onSuccess: (r) => {
        setSelected([]);
        if (r.invited) toast.success(`${r.invited} ${r.invited === 1 ? "parent" : "parents"} invited to the parent app.`, { description: r.skipped ? `${r.skipped} skipped: already on the app or no phone number.` : "Print the login slips from the panel that opened." });
        else toast.info("Nobody new to invite.", { description: "They are already on the app or have no phone number." });
      },
      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't send the invites."),
    });
  const exportRows = (ids?: string[]) =>
    exporter.mutate({ q: query, ids }, { onSuccess: (r) => toast.success(`Parent list exported (${format.number(r.length)} ${r.length === 1 ? "parent" : "parents"}).`) });
  const tagRows = (label: string) =>
    tagger.mutate({ ids: selected, label }, {
      onSuccess: (n) => {
        toast.success(`"${label}" added to ${n} ${n === 1 ? "parent" : "parents"}.`);
        setTagging(null);
        setSelected([]);
      },
    });

  const handlers: ParentRowHandlers = {
    onView: (r) => setQuick(r.id),
    onInvite: inviteRows,
    onReset: (r) => accounts.askReset([{ id: r.accountId!, name: r.name }]),
    onNote: (r) => {
      setNote({ text: "", visibility: "class-teachers" });
      setNoting(r);
    },
    onArchive: setArchiving,
  };

  const columns: DataTableColumn<GuardianRow>[] = [
    {
      key: "name", header: "Parent", sortable: true, width: "w-[16rem]",
      render: (r) => (
        <span className="flex items-center gap-3">
          <PersonAvatar name={r.name} src={r.photo ?? undefined} size="md" />
          <span className="min-w-0">
            <span className="block truncate font-medium text-fg">{r.name}</span>
            <span className="block text-xs text-fg-muted">{RELATION_LABEL[r.relation]}</span>
          </span>
        </span>
      ),
    },
    { key: "children", header: "Children", sortable: true, width: "min-w-[12rem]", render: (r) => <Children row={r} /> },
    {
      key: "phone", header: "Phone", width: "w-[10.5rem]", showFrom: 820,
      render: (r) =>
        r.phone ? (
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="tabular text-fg">{r.phone}</span>
            {r.phoneVerified ? <BadgeCheck className="h-4 w-4 text-success" aria-label="Verified" /> : <PhoneOff className="h-4 w-4 text-danger" aria-label="Not verified" />}
            {r.smsOptOut && <span className="text-2xs text-fg-muted">No SMS</span>}
          </span>
        ) : (
          <span className="text-danger">No phone</span>
        ),
    },
    {
      key: "app", header: "Parent App", width: "w-[9.5rem]", showFrom: tab === "not-on-app" ? undefined : 960,
      render: (r) => (
        <span className="block">
          <StatusChip tone={APP_STATUS[r.app].tone}>{APP_STATUS[r.app].label}</StatusChip>
          {r.app === "active" && <span className="mt-0.5 block text-xs text-fg-muted">{lastActive(r.appLastActiveDays)}</span>}
        </span>
      ),
    },
    { key: "language", header: "Language", width: "w-[7rem]", showFrom: 1360, render: (r) => <span className="text-fg">{LANGUAGE_LABEL[r.language]}</span> },
    {
      key: "engagement", header: "Engagement", sortable: true, width: "w-[9.5rem]", showFrom: tab === "with-dues" ? 1300 : 1100,
      render: (r) => (
        <span className="flex items-center gap-2">
          <StatusChip tone={BAND[r.engagementBand].tone} className="tabular">{r.engagement}</StatusChip>
          <Sparkline data={r.engagementHistory} label={`Engagement over 6 months, now ${r.engagement}`} tone={r.engagementBand === "low" ? "absent" : "brand"} className="h-6 w-16" />
        </span>
      ),
    },
    {
      key: "dues", header: "Family Dues", sortable: true, align: "right", width: "w-[8.5rem]", showFrom: tab === "with-dues" ? undefined : 1200,
      render: (r) =>
        r.familyDues > 0 ? (
          <Link
            to={`/finance/dues?q=${encodeURIComponent(r.children[0]?.name ?? "")}`}
            onClick={(e) => e.stopPropagation()}
            className={cn("tabular font-medium hover:underline", r.duesOverdue ? "text-danger" : "text-fg")}
          >
            {format.money(r.familyDues * 100)}
          </Link>
        ) : (
          <span className="text-fg-muted">—</span>
        ),
    },
    {
      key: "tags", header: "Tags", width: "w-[10rem]", showFrom: tab === "pta" ? undefined : 1480,
      render: (r) => (r.tags.length ? <span className="flex flex-wrap gap-1">{r.tags.map((t) => <StatusChip key={t} tone="brand">{t}</StatusChip>)}</span> : <span className="text-fg-muted">—</span>),
    },
  ];

  const pagination = {
    page,
    pageSize,
    pageSizes: [20, 50, 100],
    total: parents.data?.total ?? 0,
    onPageChange: (p: number) => update({ page: String(p) }),
    onPageSizeChange: (n: number) => update({ size: String(n), page: "1" }),
    itemLabel: "parents",
  };

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Parents", to: "/parents" }, { label: "All Parents" }]}
        title="Parents"
        description={parents.data ? `Parents and guardians of ${format.number(parents.data.students)} students.` : "Parents and guardians of your students."}
        actions={
          <>
            <Can permission="parents.create">
              <Button variant="outline" size="lg" shape="pill" onClick={() => toast.info("Parent import comes with the next update.", { description: "Until then, parents are added with their children in Students › Bulk Import." })}>
                <Upload aria-hidden />
                Import
              </Button>
            </Can>
            <Can permission="parents.export">
              <Button variant="outline" size="lg" shape="pill" onClick={() => exportRows()} disabled={exporter.isPending}>
                <Download aria-hidden />
                Export
              </Button>
            </Can>
            <Can permission="parents.create">
              <Button size="lg" shape="pill" onClick={() => navigate("/parents/new")}>
                <Plus aria-hidden />
                Add Parent
              </Button>
            </Can>
          </>
        }
      />

      <Stagger className="space-y-grid">
        <ParentListKpis onTab={(t) => setFilter({ tab: t })} />
        <StaggerItem>
          <Card>
            <div className="space-y-4 p-card">
              <FilterBar
                leading={<SearchField value={state.q} onChange={(q) => setFilter({ q })} placeholder="Search parents…" label="Search parents by name, phone, email, child or admission number" className="w-full sm:w-60" />}
                filters={[
                  { key: "class", label: "Class", value: state.class, options: classes.map((c) => ({ value: c.id, label: c.name })), onChange: (v) => setFilter({ class: v, section: "" }) },
                  { key: "section", label: "Section", value: state.section, options: sections.map((s) => ({ value: s.id, label: state.class ? `Section ${s.name}` : `${s.className} · ${s.name}` })), onChange: (v) => setFilter({ section: v }) },
                  { key: "tag", label: "Tag", value: state.tag, options: PARENT_TAGS.map((t) => ({ value: t, label: t })), onChange: (v) => setFilter({ tag: v }) },
                ]}
                onClearAll={() => {
                  reset(["class", "section", "relation", "app", "language", "tag", "band", "page"]);
                  setSelected([]);
                }}
                view={narrow ? undefined : view}
                onViewChange={narrow ? undefined : (v) => update({ view: v })}
              />

              <div className="flex min-h-11 flex-wrap items-center gap-3">
                {selected.length > 0 ? (
                  <BulkActionBar
                    count={selected.length}
                    onClear={() => setSelected([])}
                    actions={[
                      { label: "Send Message", icon: MessageSquare, permission: "communication.create", onClick: () => navigate(commPaths.compose({ type: "message", to: `people:${selected.join(",")}` })) },
                      { label: "Invite to App", icon: Smartphone, permission: "users.create", onClick: () => inviteRows(rowsOf(selected)) },
                      { label: "Add Tag", icon: Tag, permission: "parents.edit", onClick: () => setTagging(PARENT_TAGS[0]) },
                      { label: "Export", icon: Download, permission: "parents.export", onClick: () => exportRows(selected) },
                      { label: "Archive", icon: Archive, tone: "danger", permission: "parents.delete", onClick: () => setArchiving(rowsOf(selected)) },
                    ]}
                  />
                ) : (
                  <>
                    <SegmentedControl
                      options={MAIN_TABS.map((t) => ({ value: t, label: PARENT_TAB_LABEL[t], count: counts?.[t] }))}
                      value={tab}
                      onChange={(t) => setFilter({ tab: t })}
                      size="md"
                      variant="pills"
                      ariaLabel="Parents to show"
                    />
                    <Dropdown
                      label="More lists"
                      align="start"
                      value={MORE_TABS.includes(tab) ? tab : undefined}
                      onSelect={(t) => setFilter({ tab: t })}
                      items={MORE_TABS.map((t) => ({ value: t, label: `${PARENT_TAB_LABEL[t]}${counts ? ` (${format.number(counts[t] ?? 0)})` : ""}` }))}
                      trigger={
                        <Button variant={MORE_TABS.includes(tab) ? "primary" : "outline"} shape="pill" size="md" aria-label={MORE_TABS.includes(tab) ? `List: ${PARENT_TAB_LABEL[tab]}` : "More lists"}>
                          {MORE_TABS.includes(tab) ? `${PARENT_TAB_LABEL[tab]}${counts ? ` (${format.number(counts[tab] ?? 0)})` : ""}` : "More lists"}
                          <ChevronDown aria-hidden />
                        </Button>
                      }
                    />
                  </>
                )}
              </div>

              {view === "list" ? (
                <DataTable
                  caption="Parents"
                  columns={columns}
                  rows={rows}
                  rowKey={(r) => r.id}
                  loading={parents.isPending}
                  skeletonRows={10}
                  dimmed={parents.isPlaceholderData}
                  error={parents.isError && !parents.data ? { onRetry: () => void parents.refetch() } : undefined}
                  selection={canBulk ? { selected, onChange: setSelected } : undefined}
                  sort={sort}
                  onSortChange={(s) => update({ sort: s ? `${s.key}:${s.dir}` : "", page: "1" })}
                  onRowClick={(r) => setQuick(r.id)}
                  rowLabel={(r) => `Quick view of ${r.name}`}
                  rowActions={(r) => <ParentRowActions row={r} handlers={handlers} />}
                  pagination={pagination}
                  minWidth="min-w-[36rem]"
                  empty={{ title: filtered ? "No parents match these filters" : PARENT_TAB_EMPTY[tab], icon: UserX }}
                />
              ) : (
                <div className={parents.isPlaceholderData ? "opacity-60 transition-opacity duration-normal" : "transition-opacity duration-normal"}>
                  {parents.isPending ? (
                    <div className="grid gap-grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">{Array.from({ length: 10 }, (_, i) => <PersonCardSkeleton key={i} />)}</div>
                  ) : parents.isError && !parents.data ? (
                    <ErrorState compact onRetry={() => void parents.refetch()} />
                  ) : rows.length === 0 ? (
                    <EmptyState compact title={filtered ? "No parents match these filters" : PARENT_TAB_EMPTY[tab]} icon={UserX} />
                  ) : (
                    <div className="grid gap-grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
                      {rows.map((r) => (
                        <PersonCard
                          key={r.id}
                          name={r.name}
                          photoUrl={r.photo}
                          subtitle={`${RELATION_LABEL[r.relation]} · ${r.children.map((c) => `${c.firstName} ${c.label}`).join(", ")}`}
                          chips={
                            <>
                              <StatusChip tone={APP_STATUS[r.app].tone}>{APP_STATUS[r.app].label}</StatusChip>
                              {!r.phoneVerified && <StatusChip tone="danger">No verified phone</StatusChip>}
                            </>
                          }
                          stats={[
                            { label: "Engagement", value: r.engagement },
                            { label: "Family dues", value: r.familyDues ? format.money(r.familyDues * 100, { compact: true }) : "—" },
                          ]}
                          actions={<ParentRowActions row={r} handlers={handlers} />}
                          selected={canBulk ? selected.includes(r.id) : undefined}
                          onSelectedChange={canBulk ? (v) => setSelected((cur) => (v ? [...cur, r.id] : cur.filter((x) => x !== r.id))) : undefined}
                          onOpen={() => setQuick(r.id)}
                        />
                      ))}
                    </div>
                  )}
                  {(parents.data?.total ?? 0) > 0 && <Pagination className="mt-4 border-t border-border pt-4" {...pagination} />}
                </div>
              )}
            </div>
          </Card>
        </StaggerItem>
      </Stagger>

      <ParentQuickView id={quick} onClose={() => setQuick(null)} />

      <ConfirmDialog
        open={Boolean(archiving)}
        onOpenChange={(o) => !o && setArchiving(null)}
        variant="danger"
        icon={Archive}
        title={archiving?.length === 1 ? `Archive ${archiving[0].name}?` : `Archive ${archiving?.length ?? 0} parents?`}
        description="They leave the parent list and stop getting school messages. Their history stays, and an admin can bring them back."
        confirmLabel="Archive"
        loading={archive.isPending}
        onConfirm={() =>
          archive.mutate(archiving!.map((r) => r.id), {
            onSuccess: (n) => {
              toast.success(`${n === 1 ? archiving![0].name : `${n} parents`} archived.`);
              setArchiving(null);
              setSelected([]);
            },
            onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't archive."),
          })
        }
      />

      <ConfirmDialog
        open={Boolean(noting)}
        onOpenChange={(o) => !o && setNoting(null)}
        icon={NotebookPen}
        title={`Note about ${noting?.name ?? "parent"}`}
        description="Staff notes are never shown to the parent."
        confirmLabel="Save note"
        loading={addNote.isPending}
        confirmDisabled={!note.text.trim()}
        onConfirm={() =>
          addNote.mutate(
            { guardianId: noting!.id, text: note.text, visibility: note.visibility },
            {
              onSuccess: () => {
                toast.success("Note saved.");
                setNoting(null);
              },
              onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't save the note."),
            },
          )
        }
      >
        <div className="space-y-3">
          <FormField label="Note">
            <Textarea rows={4} value={note.text} onChange={(e) => setNote((n) => ({ ...n, text: e.target.value }))} placeholder="Prefers calls after 5 PM…" />
          </FormField>
          {check("parents.edit") && (
            <FormField label="Who can see it">
              <PremiumSelect
                aria-label="Who can see the note"
                value={note.visibility}
                onChange={(v) => setNote((n) => ({ ...n, visibility: v as NoteVisibility }))}
                options={[
                  { value: "class-teachers", label: "Admins and class teachers" },
                  { value: "admins", label: "Admins only" },
                  { value: "all-staff", label: "All staff" },
                ]}
              />
            </FormField>
          )}
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={tagging !== null}
        onOpenChange={(o) => !o && setTagging(null)}
        icon={Tag}
        title={`Add a tag to ${selected.length} ${selected.length === 1 ? "parent" : "parents"}`}
        confirmLabel="Add tag"
        loading={tagger.isPending}
        onConfirm={() => tagging && tagRows(tagging)}
      >
        <FormField label="Tag">
          <PremiumSelect aria-label="Tag" value={tagging ?? ""} onChange={setTagging} options={PARENT_TAGS.map((t) => ({ value: t, label: t }))} />
        </FormField>
      </ConfirmDialog>

      {accounts.dialogs}
    </div>
  );
}
