/**
 * Account actions shared by the list and the details page: each confirms what
 * will happen, asks for the 2-step code when needed, and reports the result.
 */
import { useState } from "react";
import { KeyRound, LogOut, UserCog, UserX } from "lucide-react";
import { toast } from "sonner";

import { withTwoStep } from "@/components/access/twoStep";
import { useSession } from "@/components/access/useAccess";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { FormField } from "@/components/ui/form-field";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { useAccessWrite } from "@/hooks/access/useAccessData";
import { accessService } from "@/services/accessService";
import type { UserRow } from "@/types/access";

type Target = Pick<UserRow, "id" | "name">;
type Pending = { kind: "deactivate" | "reset" | "role" | "sign-out"; users: Target[] } | null;

const who = (users: Target[]) => (users.length === 1 ? users[0].name : `${users.length} accounts`);

export function useAccountActions({ onDone }: { onDone?: () => void } = {}) {
  const [pending, setPending] = useState<Pending>(null);
  const [roleId, setRoleId] = useState("");
  const roles = useSession().roles;

  const deactivate = useAccessWrite(accessService.deactivate);
  const reactivate = useAccessWrite(accessService.reactivate);
  const reset = useAccessWrite(accessService.resetPassword);
  const logins = useAccessWrite(accessService.sendLoginDetails);
  const changeRole = useAccessWrite(({ ids, role }: { ids: string[]; role: string }) => accessService.changeRole(ids, role));
  const signOut = useAccessWrite(accessService.signOutAll);
  const unlock = useAccessWrite(accessService.unlock);

  const done = (message: string, description?: string) => {
    setPending(null);
    toast.success(message, { description });
    onDone?.();
  };
  const ids = (users: Target[]) => users.map((u) => u.id);
  const skipped = (n: number) => (n ? `${n} skipped: no phone number or deactivated.` : undefined);

  const confirm = () => {
    if (!pending) return;
    const { kind, users } = pending;
    withTwoStep("users.edit", () => {
      if (kind === "deactivate") deactivate.mutate(ids(users), { onSuccess: (n) => done(`${n === 1 ? who(users) : `${n} accounts`} deactivated.`) });
      else if (kind === "reset")
        reset.mutate(ids(users), {
          onSuccess: (r) =>
            done(
              `New password for ${r.reset === 1 ? who(users) : `${r.reset} accounts`}.`,
              [r.sent ? `Usernames sent by SMS to ${r.sent}.` : "Nothing was sent by SMS.", r.skipped ? `${r.skipped} skipped: deactivated.` : ""].join(" ").trim(),
            ),
        });
      else if (kind === "role") changeRole.mutate({ ids: ids(users), role: roleId }, { onSuccess: (n) => done(`Role changed for ${n === 1 ? who(users) : `${n} accounts`}.`) });
      else signOut.mutate(users[0].id, { onSuccess: (n) => done(`${users[0].name} signed out.`, `${n} ${n === 1 ? "device" : "devices"}`) });
    });
  };

  const busy = deactivate.isPending || reset.isPending || changeRole.isPending || signOut.isPending;
  const count = pending?.users.length ?? 0;
  const close = (open: boolean) => !open && setPending(null);

  const dialogs = (
    <>
      <ConfirmDialog
        open={pending?.kind === "deactivate"}
        onOpenChange={close}
        variant="danger"
        icon={UserX}
        title={`Deactivate ${count === 1 ? pending?.users[0].name : `${count} accounts`}?`}
        description="They are signed out at once and can't sign in again until reactivated. Their records and history stay."
        confirmLabel={count === 1 ? "Deactivate" : `Deactivate ${count}`}
        loading={deactivate.isPending}
        onConfirm={confirm}
      />
      <ConfirmDialog
        open={pending?.kind === "reset"}
        onOpenChange={close}
        icon={KeyRound}
        title={`Reset the password for ${count === 1 ? pending?.users[0].name : `${count} accounts`}?`}
        description="A new temporary password is made and shown to you once, to print or hand over. The old one stops working and they are signed out everywhere."
        confirmLabel="Reset password"
        loading={reset.isPending}
        onConfirm={confirm}
      />
      <ConfirmDialog
        open={pending?.kind === "sign-out"}
        onOpenChange={close}
        icon={LogOut}
        title={`Sign ${pending?.users[0]?.name ?? ""} out everywhere?`}
        description="Every phone and computer signed in to this account is signed out. They can sign in again with their password."
        confirmLabel="Sign out all devices"
        loading={signOut.isPending}
        onConfirm={confirm}
      />
      <ConfirmDialog
        open={pending?.kind === "role"}
        onOpenChange={close}
        icon={UserCog}
        title={`Change the role of ${count === 1 ? pending?.users[0].name : `${count} accounts`}`}
        description="The new role replaces their current roles. Their access changes at once."
        confirmLabel="Change role"
        confirmDisabled={!roleId}
        loading={changeRole.isPending}
        onConfirm={confirm}
      >
        <FormField label="New role">
          <PremiumSelect aria-label="New role" value={roleId} onChange={setRoleId} placeholder="Choose a role" options={roles.map((r) => ({ value: r.id, label: r.name }))} />
        </FormField>
      </ConfirmDialog>
    </>
  );

  return {
    dialogs,
    busy,
    askDeactivate: (users: Target[]) => setPending({ kind: "deactivate", users }),
    askReset: (users: Target[]) => setPending({ kind: "reset", users }),
    askRole: (users: Target[]) => {
      setRoleId("");
      setPending({ kind: "role", users });
    },
    askSignOut: (user: Target) => setPending({ kind: "sign-out", users: [user] }),
    sendLogins: (users: Target[]) =>
      withTwoStep("users.edit", () =>
        logins.mutate(ids(users), { onSuccess: (r) => (r.sent ? done(`Login details sent to ${r.sent}.`, skipped(r.skipped)) : toast.warning("Nothing sent: no phone number.")) }),
      ),
    unlock: (user: Target) => withTwoStep("users.edit", () => unlock.mutate(user.id, { onSuccess: () => done(`${user.name} unlocked.`) })),
    reactivate: (user: Target) => withTwoStep("users.edit", () => reactivate.mutate(user.id, { onSuccess: () => done(`${user.name} reactivated.`) })),
    reactivating: reactivate.isPending,
  };
}
