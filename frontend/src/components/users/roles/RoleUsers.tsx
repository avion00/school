import { useState } from "react";
import { Plus, UserMinus, Users } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { withTwoStep } from "@/components/access/twoStep";
import { useCan } from "@/components/access/useAccess";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, TableSkeleton, type DataTableColumn } from "@/components/ui/DataTable";
import { SearchField } from "@/components/ui/FilterBar";
import { IconButton } from "@/components/ui/icon-button";
import { ListItem } from "@/components/ui/ListItem";
import { StatusChip } from "@/components/ui/StatusChip";
import { PersonAvatar } from "@/components/ui/avatar";
import { UserCell, UserStatusChip } from "@/components/users/UserBits";
import { useAccessWrite, useRoleCandidates, useRoleMembers } from "@/hooks/access/useAccessData";
import { formatDate } from "@/lib/finance/calendar";
import { accessService } from "@/services/accessService";
import type { Role, RoleMember } from "@/types/access";

const PAGE = 10;

/** The Users tab of a role: who has it, and how they got it. */
export function RoleUsers({ role }: { role: Role }) {
  const navigate = useNavigate();
  const canEdit = useCan("users.edit");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [term, setTerm] = useState("");
  const [removing, setRemoving] = useState<RoleMember | null>(null);
  const query = useRoleMembers(role.id, search);
  const candidates = useRoleCandidates(role.id, term);
  const add = useAccessWrite((userId: string) => accessService.addRole(userId, role.id));
  const remove = useAccessWrite((userId: string) => accessService.removeRole(userId, role.id));

  const members = query.data ?? [];
  const current = Math.min(page, Math.max(1, Math.ceil(members.length / PAGE)));

  const columns: DataTableColumn<RoleMember>[] = [
    { key: "user", header: "User", card: "title", render: (m) => <UserCell user={m.user} /> },
    { key: "linked", header: "Linked To", card: "full", render: (m) => <span className="block max-w-[16rem] truncate">{m.user.linkedLabel}</span> },
    {
      key: "source",
      header: "Source",
      render: (m) => (
        <span className="flex flex-wrap gap-1">
          {m.assignment.source === "auto" ? <StatusChip tone="success">⚙ Automatic</StatusChip> : <StatusChip tone="info">Added by hand</StatusChip>}
          {m.assignment.validUntil && <StatusChip tone="warning">Until {formatDate(m.assignment.validUntil)}</StatusChip>}
        </span>
      ),
    },
    { key: "status", header: "Status", render: (m) => <UserStatusChip status={m.user.status} /> },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchField value={search} onChange={(v) => { setSearch(v); setPage(1); }} label={`Search ${role.name} users`} placeholder="Search by name or phone…" className="w-full max-w-xs" />
        {canEdit && (
          <Button variant="outline-primary" shape="pill" onClick={() => { setTerm(""); setAdding(true); }}>
            <Plus aria-hidden /> Add users
          </Button>
        )}
      </div>
      <AsyncContent query={query} skeleton={<TableSkeleton rows={6} />} empty={{ title: search ? "Nobody matches" : "Nobody has this role yet", icon: Users }}>
        {(list) => (
          <DataTable
            empty={{ title: "Nobody has this role", description: "Give the role to someone from Users." }} caption={`Users with the ${role.name} role`}
            columns={columns}
            rows={list.slice((current - 1) * PAGE, current * PAGE)}
            rowKey={(m) => m.user.id}
            rowLabel={(m) => m.user.name}
            onRowClick={(m) => navigate(`/users/${m.user.id}`)}
            dimmed={query.isPlaceholderData}
            cardsOnPhone
            minWidth="min-w-[44rem]"
            pagination={{ page: current, pageSize: PAGE, total: list.length, onPageChange: setPage, itemLabel: "users" }}
            rowActions={
              canEdit
                ? (m) => (
                    <IconButton
                      icon={UserMinus}
                      size="xs"
                      label={`Remove ${m.user.name} from ${role.name}`}
                      title={m.user.roles.length === 1 ? "This is their only role" : undefined}
                      disabled={m.user.roles.length === 1}
                      onClick={() => setRemoving(m)}
                    />
                  )
                : undefined
            }
          />
        )}
      </AsyncContent>

      <ConfirmDialog open={adding} onOpenChange={setAdding} icon={Plus} title={`Add users to ${role.name}`} description="They keep their other roles." confirmLabel="Done" onConfirm={() => setAdding(false)}>
        <div className="space-y-3">
          <SearchField value={term} onChange={setTerm} label="Search accounts" placeholder="Name, username or phone…" />
          <div className="max-h-60 overflow-y-auto" aria-live="polite">
            {term.trim().length < 2 ? (
              <p className="py-4 text-center text-xs text-fg-muted">Type at least two letters.</p>
            ) : (candidates.data ?? []).length === 0 ? (
              <p className="py-4 text-center text-xs text-fg-muted">{candidates.isFetching ? "Searching…" : "No account without this role matches."}</p>
            ) : (
              <ul>
                {(candidates.data ?? []).map((u) => (
                  <li key={u.id}>
                    <ListItem
                      leading={<PersonAvatar name={u.name} size="sm" />}
                      title={u.name}
                      subtitle={u.linkedLabel}
                      trailing={
                        <Button size="xs" shape="pill" disabled={add.isPending} onClick={() => withTwoStep("users.edit", () => add.mutate(u.id, { onSuccess: () => toast.success(`${u.name} added.`) }))}>
                          Add
                        </Button>
                      }
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        variant="danger"
        icon={UserMinus}
        title={`Remove ${removing?.user.name} from ${role.name}?`}
        description={removing?.assignment.source === "auto" ? "This role was given automatically and may come back when the school records are checked again." : "They lose what only this role allowed."}
        confirmLabel="Remove"
        loading={remove.isPending}
        onConfirm={() => removing && withTwoStep("users.edit", () => remove.mutate(removing.user.id, { onSuccess: () => { toast.success(`${removing.user.name} removed.`); setRemoving(null); } }))}
      />
    </div>
  );
}
