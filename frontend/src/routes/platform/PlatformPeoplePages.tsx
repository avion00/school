/**
 * The Super Admin's directories: students, teachers, parents and login accounts
 * of every school in one table. Viewing and editing open the record inside its
 * school (the school's own screens); quick actions run from here.
 */
import { useMemo, useState } from "react";
import { Ban, Building2, Eye, KeyRound, LockOpen, MoreHorizontal, Pencil, Plus, RotateCcw, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { useEnterSchool } from "@/components/platform/useEnterSchool";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Dropdown, type DropdownItem } from "@/components/ui/Dropdown";
import { FilterBar, SearchField } from "@/components/ui/FilterBar";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { useDirectoryActions, usePlatformDirectory, usePlatformParent } from "@/hooks/usePlatformDirectory";
import { useUrlState } from "@/hooks/useUrlState";
import { formatNumber } from "@/lib/format";
import { ACTIONS, type ParentEdit, type PeopleKind, type PersonAction, type PersonRow } from "@/services/platform/directoryService";
import { platformState } from "@/services/platform/platformStore";

interface KindCopy {
  title: string;
  one: string;
  many: string;
  description: string;
  reference: string;
  detail: string;
  /** Where "Add" lands inside the chosen school. */
  addRoute: string;
  addLabel: string;
}

const COPY: Record<PeopleKind, KindCopy> = {
  students: { title: "Students", one: "student", many: "students", description: "Every student in every school.", reference: "Admission no.", detail: "Class", addRoute: "/students/new", addLabel: "Add student" },
  teachers: { title: "Teachers", one: "teacher", many: "teachers", description: "Every teacher in every school.", reference: "Employee ID", detail: "Department", addRoute: "/teachers/new", addLabel: "Add teacher" },
  parents: { title: "Parents", one: "parent", many: "parents", description: "Every parent and guardian in every school.", reference: "Relation", detail: "Children", addRoute: "/parents/list", addLabel: "Add parent" },
  users: { title: "Users & logins", one: "account", many: "accounts", description: "Every sign-in account in every school: admins, staff, teachers, students and parents.", reference: "Username", detail: "Account", addRoute: "/users/new", addLabel: "Add account" },
};

const ACTION_COPY: Record<PersonAction, { label: string; icon: typeof Ban; danger?: boolean; confirm: (r: PersonRow, one: string) => { title: string; description: string; label: string } }> = {
  deactivate: {
    label: "Deactivate",
    icon: Ban,
    confirm: (r, one) => ({ title: `Deactivate ${r.name}?`, description: `The ${one} stays on record in ${r.schoolName} but can't sign in or be used until reactivated.`, label: "Deactivate" }),
  },
  reactivate: {
    label: "Reactivate",
    icon: RotateCcw,
    confirm: (r) => ({ title: `Reactivate ${r.name}?`, description: `They can sign in to ${r.schoolName} again.`, label: "Reactivate" }),
  },
  "reset-password": {
    label: "Reset password",
    icon: KeyRound,
    confirm: (r) => ({ title: `Reset ${r.name}'s password?`, description: "A new temporary password is made and sent to them. They must change it at the next sign-in.", label: "Reset password" }),
  },
  unlock: {
    label: "Unlock",
    icon: LockOpen,
    confirm: (r) => ({ title: `Unlock ${r.name}?`, description: "Clears failed sign-in attempts so they can sign in again.", label: "Unlock" }),
  },
  delete: {
    label: "Delete",
    icon: Trash2,
    danger: true,
    confirm: (r, one) => ({
      title: `Delete ${r.name}?`,
      description: one === "parent" ? `The parent is removed from ${r.schoolName}. Their history stays readable in the school's records.` : `The ${one} is deleted from ${r.schoolName}. This can't be undone.`,
      label: "Delete",
    }),
  },
};

/** Which of a kind's actions make sense for this row's status. */
function actionsFor(row: PersonRow): PersonAction[] {
  return ACTIONS[row.kind].filter((a) => {
    if (a === "deactivate") return row.status !== "inactive" && row.status !== "deactivated" && row.status !== "archived";
    if (a === "reactivate") return row.status === "deactivated" || row.status === "inactive";
    if (a === "unlock") return row.status === "locked";
    return true;
  });
}

function RowMenu({ row, onAction, onEdit }: { row: PersonRow; onAction: (a: PersonAction | "view") => void; onEdit: () => void }) {
  const items: DropdownItem[] = [
    ...(row.route ? [{ value: "view", label: "Open in school", icon: Eye }] : []),
    { value: "edit", label: "Edit", icon: Pencil },
    ...actionsFor(row).map((a, i) => ({ value: a, label: ACTION_COPY[a].label, icon: ACTION_COPY[a].icon, tone: ACTION_COPY[a].danger ? ("danger" as const) : ("default" as const), separated: i === 0 })),
  ];
  return (
    <Dropdown
      label={row.name}
      items={items}
      onSelect={(v) => (v === "edit" ? onEdit() : onAction(v as PersonAction | "view"))}
      trigger={<IconButton icon={MoreHorizontal} label={`Actions for ${row.name}`} variant="ghost" size="sm" />}
    />
  );
}

/** Parents have no edit page inside the school, so they are edited here. */
function ParentEditDialog({ row, onClose }: { row: PersonRow; onClose: () => void }) {
  const query = usePlatformParent(row);
  const { saveParent } = useDirectoryActions();
  const [draft, setDraft] = useState<ParentEdit | null>(null);
  const values = draft ?? query.data ?? null;
  const set = (key: keyof ParentEdit, value: string) => values && setDraft({ ...values, [key]: value });
  const save = () =>
    values &&
    saveParent.mutate(
      { row, edit: values },
      {
        onSuccess: () => {
          toast.success(`${values.firstName} ${values.lastName} updated.`);
          onClose();
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't save."),
      },
    );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogTitle>Edit {row.name}</DialogTitle>
        <DialogDescription>Parent in {row.schoolName}.</DialogDescription>
        {!values ? (
          <p className="py-6 text-center text-sm text-fg-muted">{query.isError ? "Couldn't load this parent." : "Loading…"}</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="First name" required>
              <Input value={values.firstName} onChange={(e) => set("firstName", e.target.value)} />
            </FormField>
            <FormField label="Last name">
              <Input value={values.lastName} onChange={(e) => set("lastName", e.target.value)} />
            </FormField>
            <FormField label="Mobile">
              <Input value={values.phone} onChange={(e) => set("phone", e.target.value)} inputMode="tel" placeholder="98XXXXXXXX" />
            </FormField>
            <FormField label="Email">
              <Input type="email" value={values.email} onChange={(e) => set("email", e.target.value)} />
            </FormField>
            <FormField label="Occupation" className="sm:col-span-2">
              <Input value={values.occupation} onChange={(e) => set("occupation", e.target.value)} />
            </FormField>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" shape="pill" onClick={onClose}>
            Cancel
          </Button>
          <Button shape="pill" disabled={!values} loading={saveParent.isPending} onClick={save}>
            Save changes
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** "Add …": choose the school, then the school's own form opens. */
function AddDialog({ copy, defaultSchool, onClose }: { copy: KindCopy; defaultSchool: string; onClose: () => void }) {
  const options = platformState().schools.map((s) => ({ value: s.id, label: `${s.name} · ${s.code}` }));
  const [schoolId, setSchoolId] = useState(defaultSchool || options[0]?.value || "");
  const { enter, entering } = useEnterSchool();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle>{copy.addLabel}</DialogTitle>
        <DialogDescription>Choose the school. Its own form opens, and you can come back here from the banner at the top.</DialogDescription>
        <FormField label="School" required>
          <PremiumSelect value={schoolId} onChange={setSchoolId} options={options} />
        </FormField>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" shape="pill" onClick={onClose}>
            Cancel
          </Button>
          <Button shape="pill" disabled={!schoolId} loading={!!entering} onClick={() => void enter(schoolId, copy.addRoute)}>
            Continue
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const DEFAULTS = { q: "", school: "", status: "" };

export function PlatformPeoplePage({ kind }: { kind: PeopleKind }) {
  const copy = COPY[kind];
  const [state, update, reset] = useUrlState(DEFAULTS);
  const query = usePlatformDirectory(kind);
  const { act } = useDirectoryActions();
  const { enter } = useEnterSchool();
  const [pending, setPending] = useState<{ row: PersonRow; action: PersonAction } | null>(null);
  const [reason, setReason] = useState("");
  const [editingParent, setEditingParent] = useState<PersonRow | null>(null);
  const [adding, setAdding] = useState(false);

  const all = useMemo(() => query.data?.rows ?? [], [query.data]);
  const schoolOptions = platformState().schools.map((s) => ({ value: s.id, label: s.name }));
  const statusOptions = [...new Map(all.map((r) => [r.status, { value: r.status, label: r.statusLabel }])).values()];
  const term = state.q.trim().toLowerCase();
  const rows = useMemo(
    () =>
      all.filter(
        (r) =>
          (!state.school || r.schoolId === state.school) &&
          (!state.status || r.status === state.status) &&
          (!term || `${r.name} ${r.reference} ${r.phone} ${r.email} ${r.detail} ${r.schoolName} ${r.schoolCode}`.toLowerCase().includes(term)),
      ),
    [all, state.school, state.status, term],
  );
  const schoolsShown = new Set(rows.map((r) => r.schoolId)).size;

  const open = (row: PersonRow, to: string | null) => void enter(row.schoolId, to ?? "/");
  const edit = (row: PersonRow) => (row.kind === "parents" ? setEditingParent(row) : open(row, row.editRoute));
  const onAction = (row: PersonRow, action: PersonAction | "view") => {
    if (action === "view") return open(row, row.route);
    setReason("");
    setPending({ row, action });
  };
  const confirm = () => {
    if (!pending) return;
    const { row, action } = pending;
    act.mutate(
      { row, action, reason },
      {
        onSuccess: () => {
          setPending(null);
          toast.success(`${ACTION_COPY[action].label}: ${row.name}.`);
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : "That didn't work."),
      },
    );
  };

  const columns: DataTableColumn<PersonRow>[] = [
    {
      key: "name",
      header: "Name",
      sortValue: (r) => r.name,
      card: "title",
      render: (r) => (
        <span className="flex min-w-0 items-center gap-3">
          <PersonAvatar name={r.name} src={r.photo} size="sm" />
          <span className="min-w-0">
            <span className="block truncate font-medium text-fg">{r.name}</span>
            <span className="block truncate text-xs text-fg-muted">{r.reference}</span>
          </span>
        </span>
      ),
    },
    {
      key: "school",
      header: "School",
      sortValue: (r) => r.schoolName,
      render: (r) => (
        <span className="flex items-center gap-1.5 text-sm text-fg">
          <Building2 aria-hidden className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
          <span className="truncate">{r.schoolName}</span>
        </span>
      ),
    },
    { key: "detail", header: copy.detail, sortValue: (r) => r.detail, render: (r) => <span className="line-clamp-1 text-sm text-fg-muted">{r.detail || "—"}</span>, showFrom: 900 },
    { key: "contact", header: "Contact", render: (r) => <span className="text-sm text-fg-muted">{r.phone || r.email || "—"}</span>, hideOnMobile: true, showFrom: 1100 },
    { key: "status", header: "Status", sortValue: (r) => r.statusLabel, render: (r) => <StatusChip tone={r.tone}>{r.statusLabel}</StatusChip> },
  ];

  const failed = query.data?.failed ?? [];
  const pendingCopy = pending ? ACTION_COPY[pending.action].confirm(pending.row, copy.one) : null;

  return (
    <div className="space-y-grid">
      <PageHeader
        title={copy.title}
        description={query.data ? `${formatNumber(rows.length)} ${rows.length === 1 ? copy.one : copy.many} in ${formatNumber(schoolsShown)} ${schoolsShown === 1 ? "school" : "schools"}.` : copy.description}
        actions={
          <Button shape="pill" size="lg" onClick={() => setAdding(true)}>
            <Plus aria-hidden />
            {copy.addLabel}
          </Button>
        }
      />
      {failed.length > 0 && (
        <div role="status" className="flex items-start gap-3 rounded-tile border border-warning/40 bg-warning-soft px-4 py-2.5 text-sm text-fg">
          <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <p>
            Not shown: {failed.map((f) => `${f.name} (${f.reason})`).join(", ")}
          </p>
        </div>
      )}
      <Card>
        <div className="p-card pb-0">
          <FilterBar
            leading={<SearchField value={state.q} onChange={(q) => update({ q })} placeholder={`Search ${copy.many}, schools, phone…`} className="w-full sm:w-80" />}
            filters={[
              { key: "school", label: "School", value: state.school, options: schoolOptions, onChange: (school) => update({ school }), allLabel: "All schools" },
              { key: "status", label: "Status", value: state.status, options: statusOptions, onChange: (status) => update({ status }), allLabel: "Any status" },
            ]}
            onClearAll={() => reset(["q", "school", "status"])}
          />
        </div>
        <DataTable
          caption={copy.title}
          columns={columns}
          rows={rows}
          rowKey={(r) => r.key}
          pageSize={25}
          loading={query.isPending}
          error={query.isError ? { message: query.error.message, onRetry: () => void query.refetch() } : undefined}
          rowLabel={(r) => r.name}
          rowActions={(r) => (
            <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
              <Button size="xs" variant="ghost" shape="pill" onClick={() => edit(r)}>
                Edit
              </Button>
              <RowMenu row={r} onEdit={() => edit(r)} onAction={(a) => onAction(r, a)} />
            </div>
          )}
        />
      </Card>

      <ConfirmDialog
        open={!!pending}
        onOpenChange={(o) => !o && setPending(null)}
        variant={pending && ACTION_COPY[pending.action].danger ? "danger" : "default"}
        title={pendingCopy?.title ?? ""}
        description={pendingCopy?.description}
        confirmLabel={pendingCopy?.label}
        loading={act.isPending}
        onConfirm={confirm}
      >
        {pending?.action === "deactivate" && pending.row.kind === "students" && (
          <FormField label="Reason">
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} placeholder="Why the student is being deactivated" />
          </FormField>
        )}
      </ConfirmDialog>
      {editingParent && <ParentEditDialog row={editingParent} onClose={() => setEditingParent(null)} />}
      {adding && <AddDialog copy={copy} defaultSchool={state.school} onClose={() => setAdding(false)} />}
    </div>
  );
}

export const PlatformStudentsPage = () => <PlatformPeoplePage key="students" kind="students" />;
export const PlatformTeachersPage = () => <PlatformPeoplePage key="teachers" kind="teachers" />;
export const PlatformParentsPage = () => <PlatformPeoplePage key="parents" kind="parents" />;
export const PlatformUsersPage = () => <PlatformPeoplePage key="users" kind="users" />;
