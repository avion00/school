/** The cards of the user details page. */
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Activity, History, KeyRound, Laptop, Link2, LogOut, Plus, ShieldCheck, Smartphone, UsersRound, X } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { withTwoStep } from "@/components/access/twoStep";
import { useSession } from "@/components/access/useAccess";
import { MODULE_ICON } from "@/components/access/moduleIcons";
import { BarChart } from "@/components/charts/BarChart";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DateInput } from "@/components/ui/DateInput";
import { EmptyState } from "@/components/ui/EmptyState";
import { SearchField } from "@/components/ui/FilterBar";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { IconTile } from "@/components/ui/IconTile";
import { ListItem } from "@/components/ui/ListItem";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { StatusChip } from "@/components/ui/StatusChip";
import { Timeline } from "@/components/ui/Timeline";
import { accessAction, lastSeen, roleTone, when } from "@/components/users/meta";
import { useAccessWrite, useStudentLookup } from "@/hooks/access/useAccessData";
import { ACTION_LABEL, ACTIONS, MODULE_LABEL, MODULES } from "@/lib/access/permissions";
import { daysBetween, formatDate } from "@/lib/finance/calendar";
import { collapseOut } from "@/lib/motion";
import { accessService } from "@/services/accessService";
import { ACCESS_TODAY } from "@/services/accessSession";
import type { AccountType, Permission, RoleAssignment, UserDetail } from "@/types/access";

const DEFAULT_ROLE: Partial<Record<AccountType, string>> = { teacher: "teacher", staff: "staff", student: "student", parent: "parent" };

function sourceChip(assignment: RoleAssignment, type: AccountType) {
  if (assignment.validUntil) {
    const left = daysBetween(ACCESS_TODAY, assignment.validUntil);
    return (
      <StatusChip tone={left < 0 ? "danger" : "warning"} title={`Until ${formatDate(assignment.validUntil)}`}>
        Temporary · {left < 0 ? "ended" : left === 0 ? "ends today" : `${left} ${left === 1 ? "day" : "days"} left`}
      </StatusChip>
    );
  }
  if (DEFAULT_ROLE[type] === assignment.roleId) return <StatusChip tone="neutral">Default</StatusChip>;
  return assignment.source === "auto" ? <StatusChip tone="success">⚙ Automatic</StatusChip> : <StatusChip tone="info">Added by hand</StatusChip>;
}

/** "Students: view, edit" for each module the roles add up to. */
function permissionSummary(permissions: Permission[]) {
  return MODULES.flatMap((m) => {
    const actions = ACTIONS.filter((a) => permissions.includes(`${m}.${a}` as Permission));
    return actions.length ? [{ module: m, text: actions.length > 3 ? `${actions.length} actions` : actions.map((a) => ACTION_LABEL[a].toLowerCase()).join(", ") }] : [];
  });
}

export function RolesAccessCard({
  detail,
  roles,
  permissions,
  editable,
  onChange,
  onShowAll,
}: {
  detail: UserDetail;
  /** The roles as edited (may differ from the saved ones). */
  roles: RoleAssignment[];
  permissions: Permission[];
  editable: boolean;
  onChange: (roles: RoleAssignment[]) => void;
  onShowAll: () => void;
}) {
  const book = useSession().roles;
  const [adding, setAdding] = useState(false);
  const [roleId, setRoleId] = useState("");
  const [until, setUntil] = useState("");
  const available = book.filter((r) => !roles.some((a) => a.roleId === r.id));
  const summary = permissionSummary(permissions);
  const past = !!until && until < ACCESS_TODAY;

  return (
    <Card
      title="Roles & Access"
      icon={ShieldCheck}
      className="h-full"
      wrapHeader
      actions={
        editable && (
          <Button
            variant="outline-primary"
            size="xs"
            shape="pill"
            disabled={!available.length}
            onClick={() => {
              setRoleId("");
              setUntil("");
              setAdding(true);
            }}
          >
            <Plus aria-hidden /> Add role
          </Button>
        )
      }
    >
      <div className="space-y-4">
        <ul className="space-y-2">
          <AnimatePresence initial={false}>
            {roles.map((assignment) => {
              const role = book.find((r) => r.id === assignment.roleId);
              const view = detail.roles.find((v) => v.assignment.roleId === assignment.roleId);
              if (!role) return null;
              return (
                <motion.li key={assignment.roleId} variants={collapseOut} initial={false} exit="exit" layout className="flex flex-wrap items-start gap-3 rounded-tile border border-border/60 p-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <StatusChip tone={roleTone(role)} size="md">{role.name}</StatusChip>
                      {sourceChip(assignment, detail.user.type)}
                      {!view && <StatusChip tone="warning">Not saved yet</StatusChip>}
                    </p>
                    <p className="text-xs text-fg-muted">{view?.summary ?? `${role.description} Save to see exactly what they can see.`}</p>
                  </div>
                  {editable && (
                    <IconButton icon={X} size="xs" label={`Remove the ${role.name} role`} disabled={roles.length === 1} title={roles.length === 1 ? "An account needs at least one role" : undefined} onClick={() => onChange(roles.filter((r) => r.roleId !== assignment.roleId))} />
                  )}
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
        <div className="space-y-2 border-t border-border/60 pt-3">
          <p className="text-xs font-medium text-fg-muted">What this adds up to</p>
          {summary.length ? (
            <ul className="flex flex-wrap gap-1.5" aria-label="Permissions in short">
              {summary.map((s) => {
                const Icon = MODULE_ICON[s.module];
                return (
                  <li key={s.module}>
                    <StatusChip tone="neutral">
                      <Icon className="h-3.5 w-3.5" aria-hidden /> {MODULE_LABEL[s.module]}: {s.text}
                    </StatusChip>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-fg-muted">No access.</p>
          )}
          <Button variant="link" size="xs" className="h-auto px-0" onClick={onShowAll}>
            See full permissions
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={adding}
        onOpenChange={setAdding}
        icon={KeyRound}
        title={`Give ${detail.user.name} another role`}
        description="Roles add up: they keep what they can already do."
        confirmLabel="Add role"
        confirmDisabled={!roleId || past}
        onConfirm={() => {
          onChange([...roles, { roleId, source: "manual", validUntil: until || null }]);
          setAdding(false);
        }}
      >
        <div className="space-y-3">
          <FormField label="Role">
            <PremiumSelect aria-label="Role" value={roleId} onChange={setRoleId} placeholder="Choose a role" options={available.map((r) => ({ value: r.id, label: r.name }))} />
          </FormField>
          <FormField label="Valid until (optional)" hint="Leave empty to keep the role until someone removes it." error={past ? "Choose today or later." : undefined}>
            <DateInput value={until} min={ACCESS_TODAY} onChange={(e) => setUntil(e.target.value)} />
          </FormField>
        </div>
      </ConfirmDialog>
    </Card>
  );
}

export function SessionsCard({ detail, editable, onSignOutAll }: { detail: UserDetail; editable: boolean; onSignOutAll: () => void }) {
  const signOut = useAccessWrite(accessService.signOutSession);
  return (
    <Card title="Devices & Sessions" icon={Smartphone} className="h-full" wrapHeader>
      {detail.sessions.length === 0 ? (
        <EmptyState compact icon={Smartphone} title="Not signed in anywhere" />
      ) : (
        <div className="space-y-3">
          <ul>
            {detail.sessions.map((s) => (
              <li key={s.id}>
                <ListItem
                  divided
                  leading={<IconTile icon={s.device.includes("PC") || s.device.includes("Mac") ? Laptop : Smartphone} tone="brand" size="sm" />}
                  title={`${s.device} · ${s.browser}`}
                  subtitle={`${s.location} · ${lastSeen(s.lastActive)}`}
                  trailing={
                    editable && (
                      <IconButton
                        icon={LogOut}
                        size="xs"
                        label={`Sign out ${s.device} in ${s.location}`}
                        disabled={signOut.isPending}
                        onClick={() => withTwoStep("users.edit", () => signOut.mutate(s.id, { onSuccess: () => toast.success("Signed out on that device.") }))}
                      />
                    )
                  }
                />
              </li>
            ))}
          </ul>
          {editable && (
            <Button variant="outline-primary" size="xs" shape="pill" onClick={onSignOutAll}>
              <LogOut aria-hidden /> Sign out all devices
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

export function LoginActivityCard({ detail }: { detail: UserDetail }) {
  const success = detail.logins.reduce((n, d) => n + d.success, 0);
  const failed = detail.logins.reduce((n, d) => n + d.failed, 0);
  return (
    <Card title="Login Activity" icon={Activity} subtitle="Last 14 days" className="h-full">
      <div className="space-y-2">
        <BarChart
          data={detail.logins.map((d) => ({ day: d.label, success: d.success, failed: d.failed }))}
          xKey="day"
          series={[{ key: "success", label: "Successful" }, { key: "failed", label: "Failed", color: "hsl(var(--color-danger))" }]}
          title={`Sign-ins by day for ${detail.user.name}`}
          stacked
          barSize={14}
          height={190}
        />
        <p className="text-xs text-fg-muted">
          {success} successful and {failed} failed {failed === 1 ? "sign-in" : "sign-ins"}. Last signed in: {lastSeen(detail.user.lastLoginAt).toLowerCase()}.
        </p>
      </div>
    </Card>
  );
}

export function RecentActionsCard({ detail }: { detail: UserDetail }) {
  return (
    <Card title="Recent Actions" icon={History} className="h-full">
      {detail.activity.length === 0 ? (
        <EmptyState compact icon={History} title="Nothing recorded yet" />
      ) : (
        <Timeline
          items={detail.activity.map((e) => ({
            id: e.id,
            title: e.item,
            description: `${e.source === "auto" ? "Automatic" : e.actor.name}${e.rule ? ` · ${e.rule}` : ""}`,
            tone: e.module === "fees" ? "brand" : accessAction(e.action).tone,
            meta: when(e.at),
          }))}
        />
      )}
    </Card>
  );
}

export function FamilyCard({ detail, editable }: { detail: UserDetail; editable: boolean }) {
  const parent = detail.user.type === "parent";
  const [linking, setLinking] = useState(false);
  const [term, setTerm] = useState("");
  const results = useStudentLookup(term);
  const link = useAccessWrite(({ studentId }: { studentId: string }) => accessService.linkChild(detail.user.id, studentId));
  const linked = new Set(detail.family.map((f) => f.id));

  return (
    <Card
      title={parent ? "Linked Children" : "Linked Parents"}
      icon={UsersRound}
      subtitle={parent ? "One parent sign-in covers every child on this phone number." : "Parent accounts that can see this student."}
      wrapHeader
      actions={
        parent &&
        editable && (
          <Button variant="outline-primary" size="xs" shape="pill" onClick={() => { setTerm(""); setLinking(true); }}>
            <Link2 aria-hidden /> Link another child
          </Button>
        )
      }
    >
      {detail.user.readOnlyUntil && <p className="mb-3 text-sm text-warning">No child is enrolled now: read-only access to past results until {formatDate(detail.user.readOnlyUntil)}.</p>}
      {detail.family.length === 0 ? (
        <EmptyState compact icon={UsersRound} title={parent ? "No child is linked" : "No parent account yet"} />
      ) : (
        <ul className="grid gap-x-6 md:grid-cols-2">
          {detail.family.map((p) => (
            <li key={p.id}>
              <ListItem
                leading={<PersonAvatar name={p.name} size="sm" />}
                title={p.name}
                subtitle={p.detail}
                trailing={
                  p.to && (
                    <Button asChild variant="soft" size="xs" shape="pill">
                      <Link to={p.to}>Open</Link>
                    </Button>
                  )
                }
              />
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog open={linking} onOpenChange={setLinking} icon={Link2} title="Link another child" description={`${detail.user.name} will see this child's attendance, results and fees.`} confirmLabel="Done" onConfirm={() => setLinking(false)}>
        <div className="space-y-3">
          <SearchField value={term} onChange={setTerm} label="Search students by name or phone" placeholder="Student name or guardian phone…" />
          <div className="max-h-60 overflow-y-auto" aria-live="polite">
            {term.trim().length < 2 ? (
              <p className="py-4 text-center text-xs text-fg-muted">Type at least two letters or four digits.</p>
            ) : (results.data ?? []).length === 0 ? (
              <p className="py-4 text-center text-xs text-fg-muted">{results.isFetching ? "Searching…" : "No student matches."}</p>
            ) : (
              <ul>
                {(results.data ?? []).map((s) => (
                  <li key={s.id}>
                    <ListItem
                      leading={<PersonAvatar name={s.name} size="sm" />}
                      title={s.name}
                      subtitle={s.detail}
                      trailing={
                        linked.has(s.id) ? (
                          <StatusChip tone="success">Linked</StatusChip>
                        ) : (
                          <Button size="xs" shape="pill" disabled={link.isPending} onClick={() => withTwoStep("users.edit", () => link.mutate({ studentId: s.id }, { onSuccess: () => toast.success(`${s.name} linked.`) }))}>
                            Link
                          </Button>
                        )
                      }
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </ConfirmDialog>
    </Card>
  );
}
