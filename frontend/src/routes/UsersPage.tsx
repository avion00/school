import { useState } from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { isAxiosError } from "axios";
import {
  KeyRound,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  ShieldMinus,
  Users as UsersIcon,
  UserCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { SuccessCheck } from "@/components/motion";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MetricCard } from "@/components/ui/MetricCard";
import { PremiumDataTable, type PremiumDataTableColumn } from "@/components/ui/PremiumDataTable";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { RowActionMenu } from "@/components/ui/RowActionMenu";
import { Separator } from "@/components/ui/separator";
import {
  type AdminUser,
  activateUser,
  assignRole,
  createUser,
  deactivateUser,
  listRoles,
  listUserRoles,
  listUsers,
  resetUserPassword,
  unassignRole,
} from "@/lib/admin";
import { formatDate } from "@/lib/format";

const PAGE_SIZE = 25;

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.length ? (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase() : "U";
}

export function UsersPage() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [creating, setCreating] = useState(false);
  const [managing, setManaging] = useState<AdminUser | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["users", search, page],
    queryFn: () => listUsers({ search: search || undefined, page }),
    placeholderData: keepPreviousData,
  });
  const rolesQuery = useQuery({ queryKey: ["roles"], queryFn: listRoles });

  // Role/status filters apply to the fetched page — the list endpoint only supports
  // server-side search, so these narrow what's currently on screen.
  const visibleUsers = (data?.results ?? []).filter((u) => {
    if (roleFilter !== "all" && !u.roles.includes(roleFilter)) return false;
    if (statusFilter === "active" && !u.is_active) return false;
    if (statusFilter === "inactive" && u.is_active) return false;
    return true;
  });

  const activeOnPage = (data?.results ?? []).filter((u) => u.is_active).length;
  const rolesAssignedOnPage = (data?.results ?? []).filter((u) => u.roles.length > 0).length;

  const columns: PremiumDataTableColumn<AdminUser>[] = [
    {
      key: "user",
      header: "User",
      render: (u) => (
        <div className="flex items-center gap-3">
          <Avatar className="h-8 w-8">
            <AvatarFallback>{initialsOf(u.full_name || u.email)}</AvatarFallback>
          </Avatar>
          <div className="leading-tight">
            <p className="text-sm font-medium">{u.full_name || "—"}</p>
            <p className="text-xs text-muted-foreground">{u.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: "roles",
      header: "Role(s)",
      render: (u) => (
        <div className="flex flex-wrap gap-1">
          {u.roles.length ? (
            u.roles.map((r) => <Badge key={r}>{r}</Badge>)
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
        </div>
      ),
    },
    {
      key: "department",
      header: "Department",
      render: () => <span className="text-muted-foreground">—</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (u) => (
        <Badge variant={u.is_active ? "success" : "secondary"}>
          {u.is_active ? "active" : "inactive"}
        </Badge>
      ),
    },
    {
      key: "last_login",
      header: "Last Login",
      render: () => <span className="text-muted-foreground">—</span>,
    },
    {
      key: "twofa",
      header: "2FA",
      render: () => <span className="text-muted-foreground">Not set up</span>,
    },
    {
      key: "created_at",
      header: "Created At",
      render: (u) => (
        <span className="text-muted-foreground">
          {u.created_at ? formatDate(u.created_at) : "—"}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {data ? `${data.count} user accounts` : "Loading…"}
        </p>
        <Button onClick={() => setCreating(true)} size="sm">
          <Plus className="h-4 w-4" />
          New user
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <MetricCard label="Total users" value={data?.count ?? 0} icon={UsersIcon} />
        <MetricCard label="Active (this page)" value={activeOnPage} icon={UserCheck} />
        <MetricCard label="With roles (this page)" value={rolesAssignedOnPage} icon={ShieldCheck} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9 pr-9"
            placeholder="Search by email or name…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setPage(1);
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <PremiumSelect
          value={roleFilter}
          onChange={setRoleFilter}
          className="w-44"
          options={[
            { value: "all", label: "All roles" },
            ...(rolesQuery.data?.map((r) => ({ value: r.name, label: r.name })) ?? []),
          ]}
        />
        <PremiumSelect
          value={statusFilter}
          onChange={setStatusFilter}
          className="w-40"
          options={[
            { value: "all", label: "All statuses" },
            { value: "active", label: "Active" },
            { value: "inactive", label: "Inactive" },
          ]}
        />
      </div>

      <PremiumDataTable
        columns={columns}
        rows={visibleUsers}
        rowKey={(u) => u.id}
        loading={isLoading}
        emptyTitle="No users found"
        emptyDescription="No users match the current filters."
        rowActions={(u) => (
          <RowActionMenu entityLabel="user" onEdit={() => setManaging(u)} />
        )}
        pagination={{
          page,
          pageSize: PAGE_SIZE,
          total: data?.count ?? 0,
          onPage: setPage,
          itemLabel: "users",
        }}
      />

      <CreateUserDialog open={creating} onOpenChange={setCreating} />
      {managing && <ManageUserDialog user={managing} onClose={() => setManaging(null)} />}
    </div>
  );
}

function CreateUserDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ email: "", full_name: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const mutation = useMutation({
    mutationFn: () => createUser(form),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      setDone(true);
      window.setTimeout(() => {
        toast.success("User created");
        onOpenChange(false);
        setDone(false);
        setForm({ email: "", full_name: "", password: "" });
      }, 1100);
    },
    onError: (err) =>
      setError(isAxiosError(err) && err.response ? JSON.stringify(err.response.data) : "Failed to create user."),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {done ? (
          <div className="grid place-items-center py-10">
            <SuccessCheck label="User created" />
          </div>
        ) : (
        <>
        <DialogHeader>
          <DialogTitle>New user</DialogTitle>
          <DialogDescription>Creates a login in your organization. Assign a role after creating.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            mutation.mutate();
          }}
        >
          <div className="space-y-2">
            <Label>Email</Label>
            <Input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
          </div>
          <div className="space-y-2">
            <Label>Full name</Label>
            <Input value={form.full_name} onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))} />
          </div>
          <div className="space-y-2">
            <Label>Temporary password</Label>
            <Input type="text" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} />
          </div>
          {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={!form.email || !form.password || mutation.isPending}>
              {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Create
            </Button>
          </DialogFooter>
        </form>
        </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ManageUserDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const queryClient = useQueryClient();
  const roles = useQuery({ queryKey: ["roles"], queryFn: listRoles });
  const userRoles = useQuery({ queryKey: ["user-roles", user.id], queryFn: () => listUserRoles({ user: user.id }) });
  const [roleId, setRoleId] = useState("");
  const [tempPw, setTempPw] = useState<string | null>(null);
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["users"] });
    queryClient.invalidateQueries({ queryKey: ["user-roles", user.id] });
  };

  const assign = useMutation({
    mutationFn: () => assignRole(user.id, roleId),
    onSuccess: () => { invalidate(); toast.success("Role assigned"); setRoleId(""); },
    onError: () => toast.error("Could not assign role"),
  });
  const unassign = useMutation({
    mutationFn: (userRoleId: string) => unassignRole(userRoleId),
    onSuccess: () => { invalidate(); toast.success("Role removed"); },
    onError: () => toast.error("Could not remove role"),
  });
  const reset = useMutation({
    mutationFn: () => resetUserPassword(user.id),
    onSuccess: (d) => { setTempPw(d.temporary_password); toast.success("Password reset"); },
  });
  const toggle = useMutation({
    mutationFn: () => (user.is_active ? deactivateUser(user.id) : activateUser(user.id)),
    onSuccess: () => { invalidate(); toast.success(user.is_active ? "User deactivated" : "User activated"); onClose(); },
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{user.email}</DialogTitle>
          <DialogDescription>Roles: {user.roles.join(", ") || "none"}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {!!userRoles.data?.length && (
            <div className="space-y-2">
              <Label>Current roles</Label>
              <div className="flex flex-wrap gap-1.5">
                {userRoles.data.map((ur) => (
                  <span key={ur.id} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-2.5 py-1 text-xs">
                    {ur.role_name}
                    <button
                      type="button"
                      onClick={() => unassign.mutate(ur.id)}
                      disabled={unassign.isPending}
                      className="text-muted-foreground hover:text-destructive"
                      aria-label={`Remove ${ur.role_name}`}
                    >
                      <ShieldMinus className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label>Assign a role</Label>
            <div className="flex gap-2">
              <PremiumSelect
                value={roleId}
                onChange={setRoleId}
                className="flex-1"
                placeholder="Select role…"
                options={roles.data?.map((r) => ({ value: r.id, label: r.name })) ?? []}
              />
              <Button disabled={!roleId || assign.isPending} onClick={() => assign.mutate()}>Assign</Button>
            </div>
          </div>

          <Separator />

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => reset.mutate()} disabled={reset.isPending}>
              <KeyRound className="h-4 w-4" />
              Reset password
            </Button>
            <Button
              variant={user.is_active ? "destructive" : "default"}
              onClick={() => toggle.mutate()}
              disabled={toggle.isPending}
            >
              {user.is_active ? "Deactivate" : "Activate"}
            </Button>
          </div>

          {tempPw && (
            <p className="rounded-md bg-muted px-3 py-2 text-sm">
              Temporary password: <span className="font-mono font-semibold">{tempPw}</span>
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
