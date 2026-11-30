import { useEffect, useMemo, useState } from "react";
import { Eye, KeyRound, Link2, Mail, Phone, Save, ShieldCheck, Trash2, UserCheck, UserRound, UserX, AtSign } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Can } from "@/components/access/Can";
import { PermissionMatrix } from "@/components/access/PermissionMatrix";
import { withTwoStep } from "@/components/access/twoStep";
import { useCan, useSession } from "@/components/access/useAccess";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PersonHeroCard } from "@/components/ui/PersonHeroCard";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { UnsavedChangesBar } from "@/components/ui/UnsavedChangesBar";
import { FamilyCard, LoginActivityCard, RecentActionsCard, RolesAccessCard, SessionsCard } from "@/components/users/DetailCards";
import { LoginCredentialsCard } from "@/components/users/LoginCredentialsCard";
import { USER_STATUS } from "@/components/users/meta";
import { useAccountActions } from "@/components/users/useAccountActions";
import { RoleChips } from "@/components/users/UserBits";
import { refreshAccess, useAccessWrite, useUser } from "@/hooks/access/useAccessData";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { effectiveAccess } from "@/lib/access/evaluate";
import { homeFor } from "@/lib/access/routes";
import { NO_LINKS } from "@/lib/access/scope";
import { accessService } from "@/services/accessService";
import { ACCESS_TODAY, viewAs } from "@/services/accessSession";
import type { RoleAssignment, UserDetail } from "@/types/access";
import { RecordHistory } from "@/components/audit/RecordHistory";
import { AccessRequestsCard } from "@/components/access/AccessRequestsCard";
import { useDraftSnapshot } from "@/hooks/useDraftSnapshot";

interface Draft {
  phone: string;
  email: string;
  twoStep: boolean;
  roles: RoleAssignment[];
}

const draftOf = (d: UserDetail): Draft => ({ phone: d.user.phone ?? "", email: d.user.email ?? "", twoStep: d.user.twoStepEnabled, roles: d.user.roles });
const rolesKey = (roles: RoleAssignment[]) => roles.map((r) => `${r.roleId}:${r.validUntil ?? ""}`).sort().join("|");

/** Users & Access › {name}. Role and contact changes are staged until saved. */
export function UserDetailsPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const query = useUser(id);
  const queryClient = useQueryClient();
  const detail = query.data;
  const session = useSession();
  const canEdit = useCan("users.edit");
  const actions = useAccountActions();
  const startView = useAccessWrite(accessService.startViewAs);
  const remove = useAccessWrite(accessService.deleteUser);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [matrixOpen, setMatrixOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Start from the saved account, and again whenever it changes underneath.
  const saved = useMemo(() => (detail ? draftOf(detail) : null), [detail]);
  const savedKey = saved ? JSON.stringify([id, saved.phone, saved.email, saved.twoStep, rolesKey(saved.roles)]) : "";
  useEffect(() => setDraft(null), [savedKey]);
  const form = draft ?? saved;
  const dirty = Boolean(
    form && saved && (form.phone !== saved.phone || form.email !== saved.email || form.twoStep !== saved.twoStep || rolesKey(form.roles) !== rolesKey(saved.roles)),
  );
  useDraftSnapshot(`user:${id}`, dirty ? draft : null, setDraft, !!saved);
  const { blocker, allowNextNavigation } = useUnsavedChangesGuard(dirty);
  const change = (patch: Partial<Draft>) => setDraft((d) => ({ ...(d ?? saved!), ...patch }));

  // What the draft roles add up to (shown before saving).
  const permissions = useMemo(() => {
    if (!detail || !form) return [];
    const access = effectiveAccess({ id, name: detail.user.name, status: "active", roles: form.roles, twoStepEnabled: form.twoStep, links: NO_LINKS }, { roles: session.roles, now: ACCESS_TODAY });
    return [...access.permissions];
  }, [detail, form, session.roles, id]);

  if (query.isPending) return <PageSkeleton variant="detail" />;
  if (query.isError && !detail) return <Card className="p-card"><ErrorState onRetry={() => void query.refetch()} /></Card>;
  if (!detail || !form || !saved) {
    return (
      <Card className="p-card">
        <EmptyState icon={UserX} title="Account not found" description="It may have been deleted." action={<Button shape="pill" onClick={() => navigate("/users")}>Back to users</Button>} />
      </Card>
    );
  }

  const user = detail.user;
  const off = user.status === "deactivated";
  const self = session.user.id === user.id;

  const save = () =>
    withTwoStep("users.edit", () => {
      void (async () => {
        setSaving(true);
        try {
          // New roles first, so an account never ends up without one.
          for (const r of form.roles) {
            const old = saved.roles.find((x) => x.roleId === r.roleId);
            if (!old) await accessService.addRole(id, r.roleId, r.validUntil);
          }
          for (const r of saved.roles) if (!form.roles.some((x) => x.roleId === r.roleId)) await accessService.removeRole(id, r.roleId);
          const patch = {
            ...(form.phone !== saved.phone && { phone: form.phone || null }),
            ...(form.email !== saved.email && { email: form.email || null }),
            ...(form.twoStep !== saved.twoStep && { twoStepEnabled: form.twoStep }),
          };
          if (Object.keys(patch).length) await accessService.updateUser(id, patch);
          toast.success("Changes saved.", { description: "They apply the next time this person opens a page." });
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Couldn't save the changes.");
        } finally {
          refreshAccess(queryClient);
          await query.refetch();
          setDraft(null);
          setSaving(false);
        }
      })();
    });

  const previewAs = () =>
    withTwoStep("users.edit", () =>
      startView.mutate(user.id, {
        onSuccess: (subject) => {
          allowNextNavigation();
          viewAs(subject);
          navigate(homeFor(subject, { roles: session.roles, now: ACCESS_TODAY }));
        },
      }),
    );

  const headerActions = (
    <div className="flex flex-wrap gap-2">
      {canEdit && !off && (
        <Button variant="outline-primary" shape="pill" onClick={() => actions.askReset([user])}>
          <KeyRound aria-hidden /> Reset Password
        </Button>
      )}
      {canEdit && !self && !off && user.status !== "locked" && (
        <Button variant="outline-primary" shape="pill" onClick={previewAs} loading={startView.isPending}>
          <Eye aria-hidden /> View as this user
        </Button>
      )}
      {canEdit &&
        !self &&
        (off ? (
          <Button variant="outline-primary" shape="pill" onClick={() => actions.reactivate(user)} loading={actions.reactivating}>
            <UserCheck aria-hidden /> Reactivate
          </Button>
        ) : (
          <Button variant="danger" shape="pill" onClick={() => actions.askDeactivate([user])}>
            <UserX aria-hidden /> Deactivate
          </Button>
        ))}
      {detail.canDelete && !self && (
        <Can permission="users.delete">
          <Button variant="ghost" shape="pill" onClick={() => setConfirmDelete(true)}>
            <Trash2 aria-hidden /> Delete unused account
          </Button>
        </Can>
      )}
      {dirty && (
        <Button shape="pill" onClick={save} loading={saving}>
          <Save aria-hidden /> Save Changes
        </Button>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader breadcrumbs={[{ label: "Users & Access", to: "/users" }, { label: user.name }]} title={user.name} description={detail.subtitle} actions={headerActions} />

      <Stagger className="space-y-grid">
        <div className="grid gap-grid xl:grid-cols-3">
          <StaggerItem>
            <PersonHeroCard
              layout="stacked"
              name={user.name}
              photoUrl={user.avatar}
              ring={USER_STATUS[user.status].tone}
              chips={
                <>
                  <RoleChips roles={user.roles} max={2} />
                  <StatusChip tone={USER_STATUS[user.status].tone} dot>{USER_STATUS[user.status].label}</StatusChip>
                  <StatusChip tone={user.twoStepEnabled ? "success" : "neutral"}>
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> 2-Step {user.twoStepEnabled ? "on" : "off"}
                  </StatusChip>
                </>
              }
              facts={[
                { icon: AtSign, label: "Username", value: user.username },
                // Editors see these as fields below.
                ...(canEdit && !off
                  ? []
                  : [
                      { icon: Phone, label: "Phone", value: user.phone ?? "—" },
                      { icon: Mail, label: "Email", value: user.email ?? "—" },
                    ]),
              ]}
              footer={
                <>
                  <p className="text-xs text-fg-muted">{detail.createdLine}</p>
                  {detail.record &&
                    (detail.record.to ? (
                      <Button asChild variant="link" size="xs" className="h-auto px-0">
                        <Link to={detail.record.to}>
                          <Link2 aria-hidden /> {detail.record.label}
                        </Link>
                      </Button>
                    ) : (
                      <p className="flex items-center gap-2 text-xs text-fg"><UserRound className="h-4 w-4 text-primary" aria-hidden /> {detail.record.label}</p>
                    ))}
                  {canEdit && !off && (
                    <div className="space-y-3 border-t border-border/60 pt-3">
                      <FormField label="Phone" edited={form.phone !== saved.phone}>
                        <Input inputMode="tel" value={form.phone} onChange={(e) => change({ phone: e.target.value })} placeholder="98XXXXXXXX" />
                      </FormField>
                      <FormField label="Email" edited={form.email !== saved.email}>
                        <Input type="email" value={form.email} onChange={(e) => change({ email: e.target.value })} placeholder="name@school.edu.np" />
                      </FormField>
                      <label className="flex items-center justify-between gap-3 text-sm text-fg">
                        Require 2-step sign-in
                        <Switch checked={form.twoStep} onCheckedChange={(twoStep) => change({ twoStep })} />
                      </label>
                    </div>
                  )}
                </>
              }
            />
          </StaggerItem>
          <StaggerItem className="xl:col-span-2">
            <RolesAccessCard
              detail={detail}
              roles={form.roles}
              permissions={permissions}
              editable={canEdit && !off}
              onChange={(roles) => change({ roles })}
              onShowAll={() => setMatrixOpen(true)}
            />
          </StaggerItem>
        </div>

        <StaggerItem>
          <LoginCredentialsCard user={user} editable={canEdit} self={self} actions={actions} />
        </StaggerItem>

        {(user.type === "parent" || user.type === "student") && (
          <StaggerItem>
            <FamilyCard detail={detail} editable={canEdit} />
          </StaggerItem>
        )}

        <div className="grid gap-grid lg:grid-cols-3">
          <StaggerItem>
            <SessionsCard detail={detail} editable={canEdit} onSignOutAll={() => actions.askSignOut(user)} />
          </StaggerItem>
          <StaggerItem>
            <LoginActivityCard detail={detail} />
          </StaggerItem>
          <StaggerItem>
            <RecentActionsCard detail={detail} />
          </StaggerItem>
        </div>
      </Stagger>

      <div className="grid items-start gap-grid lg:grid-cols-2">
        <AccessRequestsCard userId={user.id} />
        <RecordHistory module="users" ids={[user.id]} />
      </div>

      <UnsavedChangesBar visible={dirty} onDiscard={() => setDraft(null)} onSave={save} saving={saving} />

      <Drawer open={matrixOpen} onOpenChange={setMatrixOpen} title={`What ${user.name} can do`} description="All their roles added together. Change roles to change this." widthClassName="max-w-3xl">
        <div className="p-5">
          <PermissionMatrix value={permissions} subject={user.name} caption={`Permissions of ${user.name}`} compact />
        </div>
      </Drawer>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        variant="danger"
        icon={Trash2}
        title={`Delete ${user.name}'s account?`}
        description="It has never been used, so it can be removed completely. The school record it belongs to stays."
        confirmLabel="Delete account"
        loading={remove.isPending}
        onConfirm={() =>
          withTwoStep("users.delete", () =>
            remove.mutate(user.id, {
              onSuccess: () => {
                toast.success("Account deleted.");
                allowNextNavigation();
                navigate("/users");
              },
            }),
          )
        }
      />
      <ConfirmDialog
        open={blocker.state === "blocked"}
        onOpenChange={(o) => !o && blocker.reset?.()}
        title="Leave without saving?"
        description="Your changes to this account will be lost."
        confirmLabel="Leave"
        variant="danger"
        onConfirm={() => blocker.proceed?.()}
      />
      {actions.dialogs}
    </div>
  );
}
