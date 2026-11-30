/** Users & Access › {name} › Login & credentials: how this person signs in, and what the office can do about it. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { KeyRound, LogOut, Pencil, Send, Unlock, UserCheck, UserX } from "lucide-react";
import { toast } from "sonner";

import { withTwoStep } from "@/components/access/twoStep";
import { UsernameDialog } from "@/components/auth/UsernameDialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/EmptyState";
import { InfoItem } from "@/components/ui/InfoItem";
import { ListSkeleton } from "@/components/ui/ListItem";
import { StatusChip } from "@/components/ui/StatusChip";
import { USER_STATUS } from "@/components/users/meta";
import type { useAccountActions } from "@/components/users/useAccountActions";
import { accessKeys, useAccessWrite } from "@/hooks/access/useAccessData";
import { useFormat } from "@/hooks/useFormat";
import { authService } from "@/services/authService";
import type { UserRow } from "@/types/access";

function Contact({ value, note }: { value: string | null; note: string | null }) {
  return (
    <span className="min-w-0">
      <span className="block break-all">{value ?? "—"}</span>
      {note && <span className="block text-xs font-normal text-warning">{note}</span>}
    </span>
  );
}

export function LoginCredentialsCard({ user, editable, self, actions }: { user: UserRow; editable: boolean; self: boolean; actions: ReturnType<typeof useAccountActions> }) {
  const format = useFormat();
  const query = useQuery({ queryKey: accessKeys.q("login", user.id), queryFn: () => authService.getLogin(user.id), staleTime: 15_000 });
  const rename = useAccessWrite((username: string) => authService.changeUsername(user.id, username));
  const [renaming, setRenaming] = useState(false);
  const login = query.data;
  const off = user.status === "deactivated";
  const password = !login
    ? ""
    : login.passwordTemporary
      ? `Temporary, issued ${login.credentialsIssuedAt ? format.dateTime(login.credentialsIssuedAt) : "earlier"}`
      : login.mustChangePassword
        ? "Must be changed at the next sign-in"
        : login.passwordChangedAt
          ? `Changed ${format.dateTime(login.passwordChangedAt)}`
          : "Set";

  return (
    <Card title="Login & credentials" icon={KeyRound} subtitle="One username across the whole platform" actions={<StatusChip tone={USER_STATUS[user.status].tone} dot>{USER_STATUS[user.status].label}</StatusChip>}>
      {query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : !login ? (
        <ListSkeleton rows={2} />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <InfoItem
              label="Username"
              wrap
              value={
                <span className="flex flex-wrap items-center gap-2">
                  <span className="select-all break-all font-mono">{login.username}</span>
                  {editable && (
                    <Button variant="link" size="xs" className="h-auto px-0" onClick={() => setRenaming(true)}>
                      <Pencil aria-hidden /> Change
                    </Button>
                  )}
                </span>
              }
            />
            <InfoItem label="Login email" wrap value={<Contact value={login.email} note={login.emailNote} />} />
            <InfoItem label="Login phone" wrap value={<Contact value={login.phone} note={login.phoneNote} />} />
            <InfoItem label="Password" wrap value={password} />
            <InfoItem label="Last login" wrap value={user.lastLoginAt ? format.dateTime(user.lastLoginAt) : "Never"} />
          </div>
          {editable && (
            <div className="flex flex-wrap gap-2 border-t border-border pt-4">
              {!off && (
                <>
                  <Button variant="outline-primary" size="sm" shape="pill" onClick={() => actions.askReset([user])}>
                    <KeyRound aria-hidden /> Reset password
                  </Button>
                  <Button variant="outline" size="sm" shape="pill" onClick={() => actions.sendLogins([user])}>
                    <Send aria-hidden /> Resend credentials
                  </Button>
                  {user.status === "locked" && (
                    <Button variant="outline" size="sm" shape="pill" onClick={() => actions.unlock(user)}>
                      <Unlock aria-hidden /> Unlock
                    </Button>
                  )}
                  {!self && (
                    <Button variant="outline" size="sm" shape="pill" onClick={() => actions.askSignOut(user)}>
                      <LogOut aria-hidden /> Force sign-out
                    </Button>
                  )}
                </>
              )}
              {!self &&
                (off ? (
                  <Button variant="outline" size="sm" shape="pill" onClick={() => actions.reactivate(user)} loading={actions.reactivating}>
                    <UserCheck aria-hidden /> Enable
                  </Button>
                ) : (
                  <Button variant="ghost" size="sm" shape="pill" className="text-danger" onClick={() => actions.askDeactivate([user])}>
                    <UserX aria-hidden /> Disable
                  </Button>
                ))}
            </div>
          )}
        </div>
      )}
      <UsernameDialog
        account={renaming && login ? { id: user.id, name: user.name, username: login.username } : null}
        loading={rename.isPending}
        onClose={() => setRenaming(false)}
        onSave={(username) =>
          withTwoStep("users.edit", () =>
            rename.mutate(username, {
              onSuccess: () => {
                setRenaming(false);
                toast.success("Username changed.", { description: `${user.name} now signs in as ${username}.` });
              },
            }),
          )
        }
      />
    </Card>
  );
}
