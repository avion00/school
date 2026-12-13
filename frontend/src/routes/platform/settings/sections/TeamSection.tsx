import { useState, useSyncExternalStore } from "react";
import { Check, Copy, Headset, KeyRound, Minus, MoreHorizontal, ShieldCheck, UserPlus, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { useCodeGate } from "@/components/platform/useCodeGate";
import { usePlatformCan } from "@/components/platform/usePlatformCan";
import { PlatformField } from "@/components/platform/settings/PlatformField";
import { PlatformSectionHeading } from "@/components/platform/settings/PlatformSectionHeading";
import { SettingsCard } from "@/components/settings/module/SettingRow";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { IconButton } from "@/components/ui/icon-button";
import { PremiumDropdownMenu } from "@/components/ui/PremiumDropdownMenu";
import { StatusChip } from "@/components/ui/StatusChip";
import { timeAgo } from "@/lib/format";
import { PLATFORM_PERMISSIONS, PLATFORM_ROLES, platformRoleName, type PlatformPermission, type PlatformRoleId } from "@/lib/access/platform";
import { getMockSession } from "@/services/platform/authSession";
import { inviteMember, resetMemberTwoStep, setMemberRoles, setMemberStatus, teamMembers, wouldRemoveLastSuperAdmin, type InviteResult, type TeamMember } from "@/services/platform/platformSettingsService";
import { platformVersion, subscribePlatform } from "@/services/platform/platformStore";

const PERMISSION_LABEL: Record<PlatformPermission, string> = {
  "platform.dashboard.view": "See the dashboard",
  "platform.schools.view": "See schools",
  "platform.schools.create": "Create schools",
  "platform.schools.edit": "Edit schools",
  "platform.schools.suspend": "Suspend schools",
  "platform.schools.delete": "Delete schools",
  "platform.schools.manage": "Run inside any school",
  "platform.plans.manage": "Manage plans",
  "platform.billing.view": "See billing",
  "platform.subscriptions.manage": "Manage subscriptions",
  "platform.invoices.manage": "Manage invoices",
  "platform.payments.manage": "Verify and refund payments",
  "platform.billing.settings": "Billing settings",
  "platform.templates.manage": "Manage templates",
  "platform.support.access": "Open support sessions",
  "platform.support.full": "Ask for full support access",
  "platform.users.manage": "Manage the platform team",
  "platform.settings.view": "See platform settings",
  "platform.settings.edit": "Change platform settings",
  "platform.settings.integrations": "Change integrations and feature flags",
  "platform.audit.view": "See the audit log",
};

const ROLE_TONE: Record<string, "brand" | "info" | "violet" | "orange"> = { "platform-super-admin": "brand", "platform-support": "info", "platform-billing": "violet", "platform-developer": "orange" };

function RolePicker({ value, onChange }: { value: PlatformRoleId[]; onChange: (next: PlatformRoleId[]) => void }) {
  return (
    <div className="space-y-2">
      {PLATFORM_ROLES.map((r) => (
        <label key={r.id} className="flex items-start gap-3 rounded-tile border border-border p-3 hover:bg-surface-muted/60">
          <Checkbox checked={value.includes(r.id)} onCheckedChange={(on) => onChange(on ? [...value, r.id] : value.filter((x) => x !== r.id))} className="mt-0.5" />
          <span>
            <span className="block text-sm font-medium text-fg">{r.name}</span>
            <span className="block text-xs text-fg-muted">{r.description}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

function CredentialCard({ result }: { result: InviteResult }) {
  const [copied, setCopied] = useState(false);
  const text = `Username: ${result.username}\nTemporary password: ${result.password}`;
  return (
    <Card className="space-y-3 border-primary/30 bg-primary-soft/40 p-4">
      <p className="text-sm font-semibold text-fg">{result.name} can sign in now</p>
      <dl className="grid grid-cols-[9rem_minmax(0,1fr)] gap-y-1.5 text-sm">
        <dt className="text-fg-muted">Username</dt>
        <dd className="font-mono">{result.username}</dd>
        <dt className="text-fg-muted">Temporary password</dt>
        <dd className="font-mono">{result.password}</dd>
      </dl>
      <p className="text-xs text-fg-muted">Shown once. They'll choose their own password and set up 2-step at the first sign-in. An invitation was sent to {result.email}.</p>
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          void navigator.clipboard?.writeText(text).catch(() => undefined);
          setCopied(true);
        }}
      >
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        {copied ? "Copied" : "Copy details"}
      </Button>
    </Card>
  );
}

function InviteDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [roles, setRoles] = useState<PlatformRoleId[]>(["platform-support"]);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<InviteResult | null>(null);
  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setName("");
      setEmail("");
      setRoles(["platform-support"]);
      setError(null);
      setResult(null);
    }
  };
  const submit = () => {
    try {
      setResult(inviteMember({ name, email, roles }));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Drawer
      open={open}
      onOpenChange={close}
      title="Invite to the platform team"
      footer={
        <div className="flex justify-end gap-2 border-t border-border p-4">
          {result ? (
            <Button onClick={() => close(false)}>Done</Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => close(false)}>
                Cancel
              </Button>
              <Button onClick={submit}>
                <UserPlus aria-hidden />
                Invite
              </Button>
            </>
          )}
        </div>
      }
    >
      <div className="space-y-4 p-5">
        {result ? (
          <CredentialCard result={result} />
        ) : (
          <>
            <FormField label="Full name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Sita Gurung" autoFocus />
            </FormField>
            <FormField label="Work email" required error={error ?? undefined}>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="sita@schoolos.com.np" />
            </FormField>
            <FormField label="Roles">
              <RolePicker value={roles} onChange={setRoles} />
            </FormField>
          </>
        )}
      </div>
    </Drawer>
  );
}

function RolesDrawer({ member, onClose, gate }: { member: TeamMember | null; onClose: () => void; gate: (title: string, run: () => void) => void }) {
  const [roles, setRoles] = useState<PlatformRoleId[]>([]);
  const [seen, setSeen] = useState<string | null>(null);
  if (member && seen !== member.identityId) {
    setSeen(member.identityId);
    setRoles(member.roles as PlatformRoleId[]);
  }
  const blocked = !!member && wouldRemoveLastSuperAdmin(member.identityId, roles);
  const save = () =>
    member &&
    gate(`Change ${member.name}'s roles`, () => {
      try {
        setMemberRoles(member.identityId, roles);
        toast.success(`${member.name}'s roles were changed.`);
        onClose();
      } catch (e) {
        toast.error((e as Error).message);
      }
    });
  return (
    <Drawer
      open={!!member}
      onOpenChange={(open) => !open && onClose()}
      title={member ? `Roles for ${member.name}` : "Roles"}
      footer={
        <div className="flex justify-end gap-2 border-t border-border p-4">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={blocked || !roles.length} onClick={save}>
            Save roles
          </Button>
        </div>
      }
    >
      <div className="space-y-4 p-5">
        <RolePicker value={roles} onChange={setRoles} />
        {blocked && (
          <Callout tone="warning" icon={ShieldCheck}>
            At least one active Platform Super Admin must remain. Make someone else a Super Admin first.
          </Callout>
        )}
      </div>
    </Drawer>
  );
}

function RolesMatrix() {
  return (
    <Card title="What each role can do" icon={KeyRound} subtitle="Platform roles are fixed in this version; a Super Admin always has everything." className="p-card" wrapHeader>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] text-sm">
          <caption className="sr-only">Platform permissions by role</caption>
          <thead>
            <tr className="border-b border-border text-left text-xs text-fg-muted">
              <th scope="col" className="py-2 pr-3 font-medium">Permission</th>
              {PLATFORM_ROLES.map((r) => (
                <th key={r.id} scope="col" className="px-2 py-2 text-center font-medium">
                  {r.name.replace("Platform ", "")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {PLATFORM_PERMISSIONS.map((p) => (
              <tr key={p}>
                <th scope="row" className="py-2 pr-3 text-left font-normal text-fg">
                  {PERMISSION_LABEL[p]}
                </th>
                {PLATFORM_ROLES.map((r) => {
                  const on = r.permissions.includes(p);
                  return (
                    <td key={r.id} className="px-2 py-2 text-center">
                      {on ? <Check aria-label="Yes" className="mx-auto h-4 w-4 text-success" /> : <Minus aria-label="No" className="mx-auto h-4 w-4 text-fg-muted/50" />}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export function TeamSection() {
  useSyncExternalStore(subscribePlatform, platformVersion, platformVersion);
  const canManage = usePlatformCan("platform.users.manage");
  const members = teamMembers();
  const me = getMockSession()?.identityId;
  const gate = useCodeGate();
  const [inviting, setInviting] = useState(false);
  const [editing, setEditing] = useState<TeamMember | null>(null);

  const act = (title: string, run: () => void, success: string) =>
    gate.ask(title, () => {
      try {
        run();
        toast.success(success);
      } catch (e) {
        toast.error((e as Error).message);
      }
    });

  const columns: DataTableColumn<TeamMember>[] = [
    {
      key: "name",
      header: "Name",
      card: "title",
      sortValue: (m) => m.name,
      render: (m) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-fg">
            {m.name}
            {m.identityId === me && <span className="ml-1.5 text-xs font-normal text-fg-muted">(you)</span>}
          </p>
          <p className="truncate text-xs text-fg-muted">{m.email}</p>
        </div>
      ),
    },
    { key: "roles", header: "Roles", render: (m) => <div className="flex flex-wrap gap-1">{m.roles.map((r) => <StatusChip key={r} tone={ROLE_TONE[r] ?? "neutral"}>{platformRoleName(r).replace("Platform ", "")}</StatusChip>)}</div> },
    { key: "2step", header: "2-step", render: (m) => (m.twoStep ? <StatusChip tone="success">On</StatusChip> : <StatusChip tone="warning">Not set up</StatusChip>), showFrom: 640 },
    { key: "last", header: "Last sign-in", render: (m) => <span className="text-xs text-fg-muted">{m.lastSignIn ? timeAgo(m.lastSignIn) : "Never"}</span>, showFrom: 760 },
    { key: "status", header: "Status", render: (m) => <StatusChip tone={m.status === "active" ? "success" : "neutral"} dot>{m.status === "active" ? "Active" : "Deactivated"}</StatusChip>, sortValue: (m) => m.status },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      render: (m) =>
        canManage ? (
          <PremiumDropdownMenu
            trigger={<IconButton icon={MoreHorizontal} label={`Actions for ${m.name}`} size="sm" variant="ghost" />}
            items={[
              { label: "Edit roles", onClick: () => setEditing(m) },
              { label: "Reset 2-step", onClick: () => act(`Reset 2-step for ${m.name}`, () => resetMemberTwoStep(m.identityId), `${m.name} will set up 2-step again at the next sign-in.`) },
              "separator",
              m.status === "active"
                ? {
                    label: m.identityId === me ? "Deactivate (not yourself)" : wouldRemoveLastSuperAdmin(m.identityId, null) ? "Deactivate (last Super Admin)" : "Deactivate",
                    danger: true,
                    disabled: m.identityId === me || wouldRemoveLastSuperAdmin(m.identityId, null),
                    onClick: () => act(`Deactivate ${m.name}`, () => setMemberStatus(m.identityId, "deactivated"), `${m.name} can no longer sign in.`),
                  }
                : { label: "Reactivate", onClick: () => act(`Reactivate ${m.name}`, () => setMemberStatus(m.identityId, "active"), `${m.name} can sign in again.`) },
            ]}
          />
        ) : null,
    },
  ];

  return (
    <>
      <PlatformSectionHeading
        section="team"
        actions={
          canManage && (
            <Button shape="pill" size="sm" onClick={() => setInviting(true)}>
              <UserPlus aria-hidden />
              Invite
            </Button>
          )
        }
      />
      <Card title="Platform team" icon={UsersRound} subtitle={`${members.filter((m) => m.status === "active").length} active`} className="p-card" wrapHeader>
        <DataTable caption="Platform team" columns={columns} rows={members} rowKey={(m) => m.identityId} cardsOnPhone />
        <p className="mt-3 text-xs text-fg-muted">At least one active Platform Super Admin must always remain. Every change here is written to the platform audit log.</p>
      </Card>
      <RolesMatrix />
      <SettingsCard
        title="Support access"
        icon={Headset}
        subtitle="How the team reaches inside a school."
        actions={
          <Button asChild variant="ghost" size="sm" shape="pill">
            <Link to="/platform/support">Support sessions</Link>
          </Button>
        }
      >
        <PlatformField field="team.supportMode" />
        <PlatformField field="team.supportMaxHours" />
        <PlatformField field="team.supportReason" />
        <PlatformField field="team.supportApproval" />
      </SettingsCard>
      <InviteDrawer open={inviting} onOpenChange={setInviting} />
      <RolesDrawer member={editing} onClose={() => setEditing(null)} gate={gate.ask} />
      {gate.dialog}
    </>
  );
}
