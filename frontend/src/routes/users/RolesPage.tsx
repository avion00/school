import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Copy, Database, Eye, GitCompareArrows, History, KeySquare, MoreVertical, Pencil, Plus, ShieldCheck, Trash2, Users } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import { PermissionMatrix } from "@/components/access/PermissionMatrix";
import { RoleList } from "@/components/access/RoleList";
import { ROLE_TILE, roleIcon } from "@/components/access/roleStyles";
import { ScopeEditor } from "@/components/access/ScopeEditor";
import { withTwoStep } from "@/components/access/twoStep";
import { useCan, useSession } from "@/components/access/useAccess";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { Dropdown } from "@/components/ui/Dropdown";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/icon-button";
import { IconTile } from "@/components/ui/IconTile";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { Timeline } from "@/components/ui/Timeline";
import { UnsavedChangesBar } from "@/components/ui/UnsavedChangesBar";
import { accessAction, when } from "@/components/users/meta";
import { CompareRolesDrawer, DeleteRoleDialog, NewRoleDialog, RenameRoleDialog } from "@/components/users/roles/RoleDialogs";
import { RoleUsers } from "@/components/users/roles/RoleUsers";
import { useAccessWrite, useRoleHistory, useRoles } from "@/hooks/access/useAccessData";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { useUrlState } from "@/hooks/useUrlState";
import { homeFor } from "@/lib/access/routes";
import { MODULE_LABEL, MODULES } from "@/lib/access/permissions";
import { applyPermissionChange } from "@/lib/access/roles";
import { SCOPE_LABEL } from "@/lib/access/scope";
import { formatCount } from "@/lib/format";
import { panelSwap } from "@/lib/motion";
import { accessService, describeRoleChange } from "@/services/accessService";
import { ACCESS_TODAY, viewAs } from "@/services/accessSession";
import type { FieldRules, Permission, Role } from "@/types/access";
import { useDraftSnapshot } from "@/hooks/useDraftSnapshot";

const TABS = [
  { value: "permissions" as const, label: "Permissions", icon: KeySquare },
  { value: "data" as const, label: "Data Access", icon: Database },
  { value: "users" as const, label: "Users", icon: Users },
];
type Tab = (typeof TABS)[number]["value"];

interface Draft {
  permissions: Permission[];
  scopes: Role["scopes"];
  fields: FieldRules;
}

/** Below 1280px the header buttons shrink to round icon buttons. */
const SQUEEZE = "max-xl:w-11 max-xl:gap-0 max-xl:px-0";

const FIELD_WORDS = { amounts: "see fee amounts", status: "see fee status only", hidden: "not see fees" } as const;

/** The data-access changes in plain words. */
function describeDataChange(role: Role, draft: Draft): string[] {
  const out: string[] = [];
  for (const m of MODULES) {
    const before = role.scopes[m] ?? "all";
    const after = draft.scopes[m] ?? "all";
    if (before !== after) out.push(`${MODULE_LABEL[m]}: ${SCOPE_LABEL[before]} → ${SCOPE_LABEL[after]}`);
  }
  if (role.fields.studentPhones !== draft.fields.studentPhones) out.push(`${role.plural} will ${draft.fields.studentPhones ? "see" : "no longer see"} students' phone numbers`);
  if (role.fields.fees !== draft.fields.fees) out.push(`${role.plural} will ${FIELD_WORDS[draft.fields.fees]}`);
  if (role.fields.marks !== draft.fields.marks) out.push(`${role.plural} will see ${draft.fields.marks === "all" ? "marks for all subjects" : "marks for their own subjects only"}`);
  return out;
}

const draftOf = (r: Role): Draft => ({ permissions: r.permissions, scopes: r.scopes, fields: r.fields });
const keyOf = (d: Draft) => JSON.stringify([[...d.permissions].sort(), MODULES.map((m) => d.scopes[m] ?? "all"), d.fields]);

/** Users & Access › Roles & Permissions (/users/roles/:roleId?tab=permissions|data|users). */
export function RolesPage() {
  const { roleId } = useParams();
  const navigate = useNavigate();
  const [url, setUrl] = useUrlState({ tab: "permissions" });
  const tab = (TABS.some((t) => t.value === url.tab) ? url.tab : "permissions") as Tab;
  const session = useSession();
  const canEdit = useCan("users.edit");
  const canCreate = useCan("users.create");
  const canDelete = useCan("users.delete");
  const query = useRoles();
  const roles = useMemo(() => query.data ?? [], [query.data]);
  const selected = roles.find((r) => r.role.id === (roleId ?? "teacher")) ?? roles.find((r) => r.role.id === "teacher") ?? roles[0];
  const role = selected?.role;
  const history = useRoleHistory(role?.id ?? "");
  const savePermissions = useAccessWrite(({ id, next }: { id: string; next: Draft }) => accessService.updatePermissions(id, next.permissions));
  const saveScope = useAccessWrite(({ id, next }: { id: string; next: Draft }) => accessService.updateScope(id, next.scopes, next.fields));
  const viewer = useAccessWrite(accessService.startViewAs);

  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [creating, setCreating] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<Role | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [opening, setOpening] = useState(false);

  const savedKey = role ? `${role.id}|${keyOf(draftOf(role))}` : "";
  useEffect(() => setDraft(null), [savedKey]);
  const form = role ? draft ?? draftOf(role) : null;
  const dirty = Boolean(role && draft && keyOf(draft) !== keyOf(draftOf(role)));
  useDraftSnapshot("roles", dirty ? draft : null, setDraft, !!role);
  const { blocker, allowNextNavigation } = useUnsavedChangesGuard(dirty);
  const editable = canEdit && role?.id !== "school-admin";

  if (query.isPending) return <PageSkeleton variant="form" />;
  if (query.isError && !query.data) return <Card className="p-card"><ErrorState onRetry={() => void query.refetch()} /></Card>;
  if (!role || !form || !selected) return <Card className="p-card"><EmptyState icon={ShieldCheck} title="No roles yet" /></Card>;

  const changes = [...describeRoleChange(role, applyPermissionChange(role, form.permissions)), ...describeDataChange(role, form)];
  const open = (id: string) => navigate({ pathname: `/users/roles/${id}`, search: tab === "permissions" ? "" : `?tab=${tab}` });

  const save = () =>
    withTwoStep("users.edit", () => {
      void (async () => {
        try {
          await savePermissions.mutateAsync({ id: role.id, next: form });
          await saveScope.mutateAsync({ id: role.id, next: form });
          setConfirm(false);
          toast.success(`${role.name} updated.`, { description: `${formatCount(selected.users)} ${selected.users === 1 ? "person is" : "people are"} affected.` });
          setDraft(null);
        } catch {
          setConfirm(false);
        }
      })();
    });

  /** See the app as someone in this role sees it. */
  const viewRole = async () => {
    setOpening(true);
    try {
      const members = await accessService.getRoleMembers(role.id, "");
      const member = members.find((m) => m.user.status === "active" && m.user.id !== session.user.id);
      if (!member) {
        toast.info(`No other active user has the ${role.name} role to view as.`);
        return;
      }
      withTwoStep("users.edit", () =>
        viewer.mutate(member.user.id, {
          onSuccess: (subject) => {
            allowNextNavigation();
            viewAs(subject);
            navigate(homeFor(subject, { roles: session.roles, now: ACCESS_TODAY }));
          },
        }),
      );
    } finally {
      setOpening(false);
    }
  };

  const menu = [
    ...(!role.builtIn && canEdit ? [{ value: "rename", label: "Rename", icon: Pencil }] : []),
    ...(canCreate ? [{ value: "duplicate", label: "Duplicate", icon: Copy }] : []),
    ...(!role.builtIn && canDelete ? [{ value: "delete", label: "Delete role", icon: Trash2, tone: "danger" as const, separated: true }] : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        descriptionBelow
        breadcrumbs={[{ label: "Users & Access", to: "/users" }, { label: "Roles & Permissions" }]}
        title="Roles & Permissions"
        description="Decide who can see and do what — changes apply to everyone in the role."
        actions={
          <>
            <Button variant="outline" size="lg" shape="pill" className={SQUEEZE} title="Compare Roles" onClick={() => setComparing(true)}>
              <GitCompareArrows aria-hidden /> <span className="max-xl:sr-only">Compare Roles</span>
            </Button>
            {canEdit && (
              <Button variant="outline" size="lg" shape="pill" className={SQUEEZE} title="View as Role" onClick={() => void viewRole()} loading={opening || viewer.isPending}>
                <Eye aria-hidden /> <span className="max-xl:sr-only">View as Role</span>
              </Button>
            )}
            {canCreate && (
              <Button size="lg" shape="pill" className={SQUEEZE} title="New Role" onClick={() => setCreating(role.id)}>
                <Plus aria-hidden /> <span className="max-xl:sr-only">New Role</span>
              </Button>
            )}
          </>
        }
      />

      <div className="grid items-start gap-grid lg:grid-cols-[17rem_minmax(0,1fr)] 2xl:grid-cols-[19rem_minmax(0,1fr)]">
        <RoleList roles={roles} active={role.id} onSelect={open} />

        <div className="min-w-0 space-y-grid">
          <Card>
            <div className="space-y-4 p-card">
              {/* The earlier role stays until the chosen one is ready, then they cross-fade. */}
              <div className="flex flex-wrap items-start gap-3">
                <IconTile icon={roleIcon(role.id)} size="lg" className={ROLE_TILE[role.color]} />
                <div className="min-w-0 flex-1" aria-live="polite">
                  <h2 className="flex flex-wrap items-center gap-2 text-xl font-semibold tracking-tight text-fg">
                    {role.name}
                    <StatusChip tone={role.builtIn ? "neutral" : "brand"}>{role.builtIn ? "Built-in" : "Custom"}</StatusChip>
                  </h2>
                  <p className="text-sm text-fg-muted">
                    {formatCount(selected.users)} {selected.users === 1 ? "user" : "users"}
                    {role.basedOn && ` · Built from ${roles.find((r) => r.role.id === role.basedOn)?.role.name ?? "another role"}`} · {role.description}
                  </p>
                </div>
                {menu.length > 0 && (
                  <Dropdown
                    items={menu}
                    onSelect={(v) => (v === "rename" ? setRenaming(role) : v === "duplicate" ? setCreating(role.id) : setDeleting(true))}
                    trigger={<IconButton icon={MoreVertical} label={`More actions for ${role.name}`} variant="outline" />}
                  />
                )}
              </div>

              <div className="scrollbar-none max-w-full overflow-x-auto">
                <SegmentedControl ariaLabel="Role settings" variant="pills" value={tab} onChange={(v) => setUrl({ tab: v })} options={TABS} />
              </div>

              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div key={`${role.id}-${tab}`} variants={panelSwap} initial="hidden" animate="show" exit="exit">
                  {tab === "permissions" && (
                    <PermissionMatrix
                      value={form.permissions}
                      fixed={role.fixed}
                      subject={role.plural}
                      caption={`Permissions of ${role.name}`}
                      onChange={editable ? (permissions) => setDraft({ ...form, permissions: applyPermissionChange(role, permissions) }) : undefined}
                    />
                  )}
                  {tab === "data" && (
                    <ScopeEditor roleName={role.plural} permissions={form.permissions} scopes={form.scopes} fields={form.fields} disabled={!editable} onChange={(next) => setDraft({ ...form, ...next })} />
                  )}
                  {tab === "users" && <RoleUsers role={role} />}
                </motion.div>
              </AnimatePresence>
              {role.id === "school-admin" && tab !== "users" && <p className="text-xs text-fg-muted">School Admins can always do and see everything; this can't be changed.</p>}
            </div>
          </Card>

          <Card title="Recent Changes" icon={History}>
            {(history.data ?? []).length === 0 ? (
              <EmptyState compact icon={History} title="No changes recorded for this role" />
            ) : (
              <Timeline
                items={(history.data ?? []).map((e) => ({
                  id: e.id,
                  title: e.item,
                  description: `${e.source === "auto" ? "Automatic" : e.actor.name}${e.before && e.after ? ` · ${e.before} → ${e.after}` : ""}`,
                  tone: accessAction(e.action).tone,
                  meta: when(e.at),
                }))}
              />
            )}
          </Card>
        </div>
      </div>

      <UnsavedChangesBar visible={dirty} onDiscard={() => setDraft(null)} onSave={() => setConfirm(true)} saving={savePermissions.isPending || saveScope.isPending} message={`Unsaved changes to ${role.name}`} />

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        icon={ShieldCheck}
        title={`Save changes to ${role.name}?`}
        description={`This changes what ${formatCount(selected.users)} ${selected.users === 1 ? "person" : "people"} can see and do, from their next page.`}
        confirmLabel="Save Changes"
        loading={savePermissions.isPending || saveScope.isPending}
        onConfirm={save}
      >
        <ul className="max-h-56 list-disc space-y-1.5 overflow-y-auto pl-5 text-sm text-fg">
          {changes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </ConfirmDialog>
      <ConfirmDialog
        open={blocker.state === "blocked"}
        onOpenChange={(o) => !o && blocker.reset?.()}
        title="Leave without saving?"
        description={`Your changes to ${role.name} will be lost.`}
        confirmLabel="Leave"
        variant="danger"
        onConfirm={() => blocker.proceed?.()}
      />
      <NewRoleDialog open={!!creating} copyFrom={creating ?? role.id} roles={roles} onOpenChange={(o) => !o && setCreating(null)} onCreated={(r) => open(r.id)} />
      <RenameRoleDialog role={renaming} roles={roles} onClose={() => setRenaming(null)} />
      <DeleteRoleDialog target={deleting ? selected : null} roles={roles} onClose={() => setDeleting(false)} onDeleted={open} />
      <CompareRolesDrawer open={comparing} onOpenChange={setComparing} roles={roles} initial={role.id} />
    </div>
  );
}
