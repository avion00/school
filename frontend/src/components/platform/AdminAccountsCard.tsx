/**
 * Platform › School › Admin accounts: the school's School Admins and Principals,
 * and what platform staff can do about their sign-in. Nothing else of the
 * school's is reachable from here.
 */
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MoreHorizontal, UserCog, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { CredentialDialog } from "@/components/auth/CredentialDialog";
import { UsernameDialog } from "@/components/auth/UsernameDialog";
import { useCodeGate } from "@/components/platform/useCodeGate";
import { USER_STATUS } from "@/components/users/meta";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { Dropdown } from "@/components/ui/Dropdown";
import { ErrorState } from "@/components/ui/EmptyState";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { ListSkeleton } from "@/components/ui/ListItem";
import { StatusChip } from "@/components/ui/StatusChip";
import { useFormat } from "@/hooks/useFormat";
import { platformCan } from "@/lib/access/platform";
import type { IssuedCredential } from "@/lib/auth/slips";
import { withTenant } from "@/lib/tenancy/context";
import { authService, type AdminAccount, type NewAdmin } from "@/services/authService";
import { getMockSession, platformUserOf } from "@/services/platform/authSession";
import { platformVersion, subscribePlatform } from "@/services/platform/platformStore";
import { schoolProfileNow } from "@/services/schoolProfileService";
import type { AccountStatus } from "@/types/access";
import type { SchoolDocumentProfile } from "@/types/reports";
import type { School } from "@/types/tenancy";

const STATUS: Record<AdminAccount["status"], AccountStatus> = { active: "active", invited: "invited", locked: "locked", disabled: "deactivated" };

type Open = { kind: "username" | "contact" | "disable"; account: AdminAccount } | { kind: "add" } | null;

const EMPTY: NewAdmin = { name: "", phone: "", email: "" };

export function AdminAccountsCard({ school }: { school: School }) {
  useSyncExternalStore(subscribePlatform, platformVersion);
  const format = useFormat();
  const client = useQueryClient();
  const gate = useCodeGate();
  const key = ["platform", "admins", school.id];
  const query = useQuery({ queryKey: key, queryFn: () => authService.getSchoolAdmins(school.id) });
  const roles = platformUserOf(getMockSession()?.identityId)?.platformRoles ?? [];
  const editable = platformCan(roles, "platform.schools.edit") && school.status !== "archived";
  const target = { schoolId: school.id };
  const [open, setOpen] = useState<Open>(null);
  const [form, setForm] = useState<NewAdmin>(EMPTY);
  const [issued, setIssued] = useState<{ credentials: IssuedCredential[]; profile: SchoolDocumentProfile } | null>(null);
  // The school's letterhead is read here, in a handler: reading it during a render would switch schools mid-draw.
  const showOnce = (credentials: IssuedCredential[]) => setIssued({ credentials, profile: withTenant(school.id, () => schoolProfileNow()) });

  const change = useMutation({
    mutationFn: (run: () => Promise<unknown>) => run(),
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => void client.invalidateQueries({ queryKey: key }),
  });
  /** Behind the 2-step dialog; the admin is told by the service. */
  const sensitive = (title: string, run: () => Promise<unknown>, done: (result: unknown) => void) =>
    gate.ask(title, () => change.mutate(run, { onSuccess: done }));
  const finish = (message: string) => {
    setOpen(null);
    toast.success(message);
  };

  const pick = (account: AdminAccount, action: string) => {
    const name = account.name;
    if (action === "reset") sensitive(`Reset ${name}'s password`, () => authService.resetCredentials([account.id], target), (r) => showOnce(r as IssuedCredential[]));
    else if (action === "resend")
      sensitive(`Send ${name} their sign-in details`, () => authService.resendCredentials([account.id], target), (r) =>
        (r as { sent: number }).sent ? toast.success("Username and sign-in address sent by SMS.") : toast.warning("Nothing sent: no phone number."),
      );
    else if (action === "unlock") sensitive(`Unlock ${name}'s account`, () => authService.unlock(account.id, target), () => finish(`${name} unlocked.`));
    else if (action === "enable") sensitive(`Enable ${name}'s account`, () => authService.setDisabled(account.id, false, target), () => finish(`${name}'s account enabled.`));
    else {
      if (action === "contact") setForm({ name, phone: account.phone ?? "", email: account.email ?? "" });
      setOpen({ kind: action as "username" | "contact" | "disable", account });
    }
  };

  const actionsFor = (a: AdminAccount) =>
    a.status === "disabled"
      ? [{ value: "enable", label: "Enable" }]
      : [
          { value: "reset", label: "Reset password" },
          { value: "username", label: "Change username" },
          { value: "contact", label: "Change email or phone" },
          { value: "resend", label: "Resend credentials" },
          ...(a.status === "locked" ? [{ value: "unlock", label: "Unlock" }] : []),
          { value: "disable", label: "Disable" },
        ];

  const saveContact = (event: FormEvent) => {
    event.preventDefault();
    if (open?.kind !== "contact") return;
    const { account } = open;
    sensitive(`Change ${account.name}'s email or phone`, () => authService.changeContact(account.id, { email: form.email, phone: form.phone }, target), () => finish("Sign-in contact updated."));
  };

  const add = (event: FormEvent) => {
    event.preventDefault();
    sensitive(`Add a School Admin to ${school.name}`, () => authService.addSchoolAdmin(school.id, form), (r) => {
      setOpen(null);
      showOnce([r as IssuedCredential]);
    });
  };

  const fields = (withName: boolean) => (
    <div className="space-y-3">
      {withName && (
        <FormField label="Full name" required>
          <Input autoComplete="off" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </FormField>
      )}
      <FormField label="Mobile" required={withName}>
        <Input inputMode="tel" autoComplete="off" placeholder="98XXXXXXXX" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
      </FormField>
      <FormField label="Email">
        <Input type="email" autoComplete="off" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      </FormField>
    </div>
  );

  return (
    <Card
      title="Admin accounts"
      icon={UserCog}
      subtitle="School Admin and Principal sign-ins"
      actions={
        editable && (
          <Button
            variant="outline-primary"
            size="sm"
            shape="pill"
            onClick={() => {
              setForm(EMPTY);
              setOpen({ kind: "add" });
            }}
          >
            <UserPlus aria-hidden /> Add School Admin
          </Button>
        )
      }
    >
      <div className="mb-card-body">
        {query.isError ? (
          <ErrorState onRetry={() => void query.refetch()} />
        ) : !query.data ? (
          <ListSkeleton rows={2} />
        ) : (
          <ul className="divide-y divide-border">
            {query.data.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 py-3">
                <PersonAvatar name={a.name} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-fg">
                    {a.name} <span className="font-normal text-fg-muted">· {a.roleName}</span>
                  </p>
                  <p className="break-all text-xs text-fg-muted">
                    <span className="select-all font-mono text-fg">{a.username}</span> · {[a.phone, a.email].filter(Boolean).join(" · ") || "No phone or email"}
                  </p>
                  <p className="text-xs text-fg-muted">{a.lastLoginAt ? `Last login ${format.dateTime(a.lastLoginAt)}` : "Never signed in"}</p>
                </div>
                <StatusChip tone={USER_STATUS[STATUS[a.status]].tone} dot>
                  {USER_STATUS[STATUS[a.status]].label}
                </StatusChip>
                {editable && <Dropdown label={`Manage ${a.name}`} onSelect={(v) => pick(a, v)} items={actionsFor(a)} trigger={<IconButton icon={MoreHorizontal} label={`Manage ${a.name}`} variant="outline" size="sm" />} />}
              </li>
            ))}
          </ul>
        )}
      </div>

      <UsernameDialog
        account={open?.kind === "username" ? open.account : null}
        loading={change.isPending}
        onClose={() => setOpen(null)}
        onSave={(username) => {
          if (open?.kind !== "username") return;
          const { account } = open;
          sensitive(`Change ${account.name}'s username`, () => authService.changeUsername(account.id, username, target), () => finish("Username changed."));
        }}
      />
      <ConfirmDialog
        open={open?.kind === "contact"}
        onOpenChange={(o) => !o && setOpen(null)}
        title={open?.kind === "contact" ? `${open.account.name}'s email and phone` : ""}
        description="Used to sign in and to receive codes. An email can belong to one account only."
        confirmLabel="Save"
        loading={change.isPending}
        onConfirm={() => saveContact({ preventDefault: () => {} } as FormEvent)}
      >
        <form onSubmit={saveContact}>{fields(false)}</form>
      </ConfirmDialog>
      <ConfirmDialog
        open={open?.kind === "add"}
        onOpenChange={(o) => !o && setOpen(null)}
        icon={UserPlus}
        title="Add a School Admin"
        description="A username and temporary password are made automatically and shown once."
        confirmLabel="Create account"
        confirmDisabled={form.name.trim().length < 3 || !form.phone.trim()}
        loading={change.isPending}
        onConfirm={() => add({ preventDefault: () => {} } as FormEvent)}
      >
        <form onSubmit={add}>{fields(true)}</form>
      </ConfirmDialog>
      <ConfirmDialog
        open={open?.kind === "disable"}
        onOpenChange={(o) => !o && setOpen(null)}
        variant="danger"
        title={open?.kind === "disable" ? `Disable ${open.account.name}'s account?` : ""}
        description="They are signed out at once and can't sign in until it is enabled again."
        confirmLabel="Disable"
        loading={change.isPending}
        onConfirm={() => {
          if (open?.kind !== "disable") return;
          const { account } = open;
          sensitive(`Disable ${account.name}'s account`, () => authService.setDisabled(account.id, true, target), () => finish("Account disabled."));
        }}
      />
      {gate.dialog}
      {issued && <CredentialDialog credentials={issued.credentials} profile={issued.profile} target={target} onClose={() => setIssued(null)} />}
    </Card>
  );
}
