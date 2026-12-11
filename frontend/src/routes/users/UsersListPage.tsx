import { useEffect, useMemo, useState } from "react";
import { Download, Eye, KeyRound, LogOut, MoreVertical, Plus, Send, ShieldCheck, Unlock, Upload, UserCheck, UserCog, UserX } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { Can } from "@/components/access/Can";
import { withTwoStep } from "@/components/access/twoStep";
import { useCan, useSession } from "@/components/access/useAccess";
import { RingChart } from "@/components/charts/RingChart";
import { PageHeader } from "@/components/layout/PageHeader";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { BulkActionBar } from "@/components/ui/BulkActionBar";
import { Button } from "@/components/ui/button";
import { Card, CardHeading } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Dropdown } from "@/components/ui/Dropdown";
import { FilterBar, SearchField } from "@/components/ui/FilterBar";
import { IconButton } from "@/components/ui/icon-button";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ScrollRow } from "@/components/support/ScrollRow";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { lastSeen, USER_STATUS } from "@/components/users/meta";
import { useAccountActions } from "@/components/users/useAccountActions";
import { RoleChips, UserCell, UserStatusChip } from "@/components/users/UserBits";
import { useAccessWrite, useUsers, useUserStats } from "@/hooks/access/useAccessData";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useUrlState } from "@/hooks/useUrlState";
import { downloadTable } from "@/lib/exportTable";
import { formatCount, formatDateTime } from "@/lib/format";
import { accessService } from "@/services/accessService";
import type { AccountStatus, UserRow, UserTab } from "@/types/access";

const DEFAULTS = { tab: "all", role: "", status: "", class: "", q: "" };
const TABS: { value: UserTab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "students", label: "Students" },
  { value: "parents", label: "Parents" },
  { value: "teachers", label: "Teachers" },
  { value: "staff", label: "Staff & admins" },
];
const GRID = "grid gap-grid sm:grid-cols-2 xl:grid-cols-4";

function UserKpis() {
  const query = useUserStats();
  const navigate = useNavigate();
  const remind = useAccessWrite(accessService.sendActivationReminders);
  const [confirmRemind, setConfirmRemind] = useState(false);
  return (
    <>
      <AsyncContent
        query={query}
        skeleton={<div className={GRID}>{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>}
        frame={(n) => <Card className="p-card">{n}</Card>}
        empty={{ title: "No accounts yet" }}
      >
        {(s) => (
          <div className={GRID}>
            <StaggerItem>
              <KpiCard highlighted label="Total Accounts" value={s.total} format={formatCount} trend={{ value: formatCount(s.newThisMonth), direction: "up", suffix: "this month" }} />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="Active Today" value={s.activeToday} format={formatCount}
                aside={<RingChart value={s.total ? (s.activeToday / s.total) * 100 : 0} label={`${s.activeToday} of ${s.total} accounts signed in today`} size="sm" />}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="Not Activated Yet" value={s.notActivated} format={formatCount} wrapLabel
                footer={
                  <Can permission="users.edit">
                    <Button variant="soft" size="xs" shape="pill" disabled={!s.notActivated} onClick={() => setConfirmRemind(true)}>
                      <Send aria-hidden /> Send reminder
                    </Button>
                  </Can>
                }
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                label="Inactive 90+ Days" tone={s.inactive ? "warning" : "default"} value={s.inactive} format={formatCount} wrapLabel
                footer={
                  <Button variant="soft" size="xs" shape="pill" onClick={() => navigate("/users?status=inactive")}>
                    Review
                  </Button>
                }
              />
            </StaggerItem>
          </div>
        )}
      </AsyncContent>
      <ConfirmDialog
        open={confirmRemind}
        onOpenChange={setConfirmRemind}
        icon={Send}
        title={`Send a reminder to ${query.data?.notActivated ?? 0} accounts?`}
        description="Everyone who hasn't set a password yet gets an SMS with their activation link."
        confirmLabel="Send reminders"
        loading={remind.isPending}
        onConfirm={() =>
          withTwoStep("users.edit", () =>
            remind.mutate(undefined, {
              onSuccess: (sent) => {
                setConfirmRemind(false);
                toast.success(`Reminder sent to ${sent} accounts.`, { description: "Delivery shows in Communication › Campaigns." });
              },
            }),
          )
        }
      />
    </>
  );
}

/** Users & Access › Users. Tab, filters and search live in the URL. */
export function UsersListPage() {
  const navigate = useNavigate();
  const [state, update, reset] = useUrlState(DEFAULTS);
  const [selected, setSelected] = useState<string[]>([]);
  const roles = useSession().roles;
  const canEdit = useCan("users.edit");
  const phone = useMediaQuery("(max-width: 639px)");
  const actions = useAccountActions({ onDone: () => setSelected([]) });

  const tab = (TABS.some((t) => t.value === state.tab) ? state.tab : "all") as UserTab;
  const filters = useMemo(
    () => ({ role: state.role, status: (state.status in USER_STATUS ? state.status : "") as AccountStatus | "", classId: state.class, search: state.q }),
    [state.role, state.status, state.class, state.q],
  );
  const query = useUsers({ tab, ...filters });
  const rows = useMemo(() => query.data?.rows ?? [], [query.data]);
  const counts = query.data?.counts;

  // A selection only ever covers accounts that are on screen.
  useEffect(() => {
    setSelected((current) => {
      const visible = new Set(rows.map((r) => r.id));
      const kept = current.filter((id) => visible.has(id));
      return kept.length === current.length ? current : kept;
    });
  }, [rows]);

  const picked = () => rows.filter((r) => selected.includes(r.id));
  const filtered = Boolean(state.role || state.status || state.class || state.q);

  const columns: DataTableColumn<UserRow>[] = [
    { key: "name", header: "User", card: "title", sortValue: (r) => r.name, render: (r) => <div className="max-w-[15rem] xl:max-w-[18rem]"><UserCell user={r} /></div> },
    { key: "role", header: "Role", width: "w-52", render: (r) => <RoleChips roles={r.roles} /> },
    { key: "linked", header: "Linked To", card: "full", showFrom: 1120, render: (r) => <span className="block max-w-[16rem] truncate text-fg-muted" title={r.linkedLabel}>{r.linkedLabel}</span> },
    { key: "last", header: "Last Login", width: "w-32", showFrom: 860, sortValue: (r) => r.lastLoginAt ?? "", render: (r) => <span className="whitespace-nowrap text-fg-muted">{lastSeen(r.lastLoginAt)}</span> },
    {
      key: "status",
      header: "Status",
      width: "w-40",
      render: (r) => (
        <span className="inline-flex items-center gap-2">
          <UserStatusChip status={r.status} />
          {r.twoStepEnabled && (
            <span title="2-step sign-in is on" className="inline-flex text-success">
              <ShieldCheck className="h-4 w-4" aria-hidden />
              <span className="sr-only">2-step on</span>
            </span>
          )}
        </span>
      ),
    },
  ];

  const exportList = () =>
    withTwoStep("users.export", () => {
      void (async () => {
        await downloadTable(
          {
            filename: "user-accounts",
            headers: ["Name", "Username", "Phone", "Email", "Roles", "Linked To", "Status", "2-Step", "Last Login"],
            rows: rows.map((r) => [r.name, r.username, r.phone, r.email, r.roles.map((a) => roles.find((x) => x.id === a.roleId)?.name ?? a.roleId).join(", "), r.linkedLabel, USER_STATUS[r.status].label, r.twoStepEnabled ? "On" : "Off", r.lastLoginAt ? formatDateTime(r.lastLoginAt) : "Never"]),
          },
          "csv",
        );
        await accessService.recordExport(`User list exported (${formatCount(rows.length)} accounts)`);
        toast.success(`${formatCount(rows.length)} accounts exported.`);
      })().catch(() => toast.error("The export didn't work. Try again."));
    });

  const rowActions = (r: UserRow) => (
    <>
      <IconButton icon={Eye} size="xs" label={`View ${r.name}`} onClick={() => navigate(`/users/${r.id}`)} />
      {canEdit && r.status !== "deactivated" && <IconButton icon={KeyRound} size="xs" label={`Reset password for ${r.name}`} onClick={() => actions.askReset([r])} />}
      <Dropdown
        onSelect={(v) => {
          if (v === "login") actions.sendLogins([r]);
          else if (v === "role") actions.askRole([r]);
          else if (v === "sign-out") actions.askSignOut(r);
          else if (v === "unlock") actions.unlock(r);
          else if (v === "deactivate") actions.askDeactivate([r]);
          else actions.reactivate(r);
        }}
        items={
          r.status === "deactivated"
            ? [{ value: "reactivate", label: "Reactivate", icon: UserCheck, permission: "users.edit" }]
            : [
                { value: "login", label: "Send login details", icon: Send, permission: "users.edit" },
                { value: "role", label: "Change role", icon: UserCog, permission: "users.edit" },
                { value: "sign-out", label: "Sign out all devices", icon: LogOut, permission: "users.edit" },
                ...(r.status === "locked" ? [{ value: "unlock", label: "Unlock", icon: Unlock, permission: "users.edit" as const }] : []),
                { value: "deactivate", label: "Deactivate", icon: UserX, tone: "danger" as const, separated: true, permission: "users.edit" },
              ]
        }
        trigger={<IconButton icon={MoreVertical} size="xs" label={`More actions for ${r.name}`} />}
      />
    </>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Users & Access", to: "/users" }, { label: "Users" }]}
        title="Users"
        description="Every login account in your school — teachers, staff, students and parents."
        actions={
          <>
            <Can permission="users.create">
              <Button variant="outline" size="lg" shape="pill" onClick={() => navigate("/users/new?tab=import")}>
                <Upload aria-hidden />
                Import
              </Button>
            </Can>
            <Can permission="users.export">
              <Button variant="outline" size="lg" shape="pill" onClick={exportList} disabled={!rows.length}>
                <Download aria-hidden />
                Export
              </Button>
            </Can>
            <Can permission="users.create">
              <Button size="lg" shape="pill" onClick={() => navigate("/users/new?tab=one")}>
                <Plus aria-hidden />
                Add User
              </Button>
            </Can>
          </>
        }
      />

      <Stagger className="space-y-grid">
        <UserKpis />

        <StaggerItem>
          <Card>
            <div className="space-y-4 p-card">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                <CardHeading title="All Accounts" subtitle={counts ? `${formatCount(counts.all)} sign-in accounts` : undefined} />
                <SearchField value={state.q} onChange={(q) => update({ q })} placeholder="Search name, phone, email or username…" label="Search users" className="w-full sm:w-80" />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                {selected.length ? (
                  <BulkActionBar
                    count={selected.length}
                    onClear={() => setSelected([])}
                    actions={[
                      { label: "Reset password", icon: KeyRound, permission: "users.edit", onClick: () => actions.askReset(picked()) },
                      { label: "Send login details", icon: Send, permission: "users.edit", onClick: () => actions.sendLogins(picked()) },
                      { label: "Change role", icon: UserCog, permission: "users.edit", onClick: () => actions.askRole(picked()) },
                      { label: "Deactivate", icon: UserX, tone: "danger", permission: "users.edit", onClick: () => actions.askDeactivate(picked()) },
                    ]}
                  />
                ) : (
                  <ScrollRow className="min-w-0 flex-1">
                    <SegmentedControl
                      options={TABS.map((t) => ({ ...t, count: counts?.[t.value] }))}
                      value={tab === "admins" ? "staff" : tab}
                      onChange={(t) => update({ tab: t })}
                      size="sm"
                      variant="pills"
                      countStyle="badge"
                      ariaLabel="Kind of account"
                      className="w-max flex-nowrap"
                    />
                  </ScrollRow>
                )}
                <FilterBar
                  className="shrink-0"
                  filters={[
                    { key: "role", label: "Role", value: state.role, options: roles.map((r) => ({ value: r.id, label: r.name })), onChange: (role) => update({ role }) },
                    { key: "status", label: "Status", allLabel: "All statuses", value: filters.status, options: Object.entries(USER_STATUS).map(([value, s]) => ({ value, label: s.label })), onChange: (status) => update({ status }) },
                    { key: "class", label: "Class", allLabel: "All classes", value: state.class, options: query.data?.classes ?? [], onChange: (v) => update({ class: v }) },
                  ]}
                  onClearAll={() => reset(["role", "status", "class"])}
                />
              </div>

              <DataTable
                caption="User accounts"
                columns={columns}
                rows={rows}
                rowKey={(r) => r.id}
                loading={query.isPending}
                skeletonRows={8}
                dimmed={query.isPlaceholderData}
                error={query.isError && !query.data ? { onRetry: () => void query.refetch() } : undefined}
                selection={canEdit ? { selected, onChange: setSelected } : undefined}
                onRowClick={(r) => navigate(`/users/${r.id}`)}
                rowLabel={(r) => r.name}
                rowActions={rowActions}
                cardsOnPhone
                pageSize={phone ? 20 : undefined}
                windowed={{ rowHeight: 56, resetKey: JSON.stringify([tab, filters]) }}
                maxHeight="max-h-[40rem]"
                density="compact"
                empty={{ title: filtered ? "No accounts match these filters" : "No accounts yet", icon: UserX }}
              />
              {!query.isPending && rows.length > 0 && (
                <p className="text-xs text-fg-muted" aria-live="polite">
                  {formatCount(rows.length)} {rows.length === 1 ? "account" : "accounts"}
                </p>
              )}
            </div>
          </Card>
        </StaggerItem>
      </Stagger>
      {actions.dialogs}
    </div>
  );
}
