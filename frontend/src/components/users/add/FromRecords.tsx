import { useMemo, useState, type FormEvent } from "react";
import { Briefcase, ClipboardList, GraduationCap, IdCard, KeyRound, Link2, MessageSquare, UserRound, Users, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { withTwoStep } from "@/components/access/twoStep";
import { useSession } from "@/components/access/useAccess";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { CountUp } from "@/components/ui/CountUp";
import { DataTable, TableSkeleton, type DataTableColumn } from "@/components/ui/DataTable";
import { IconTile } from "@/components/ui/IconTile";
import { InfoItem } from "@/components/ui/InfoItem";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { roleTone } from "@/components/users/meta";
import { useAccessWrite, useProvisionOverview } from "@/hooks/access/useAccessData";
import { passwordRuleText } from "@/lib/access/security";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";
import { accessService } from "@/services/accessService";
import type { ProvisioningBatch, ProvisionRow, ProvisionType } from "@/types/access";

const TILES: { type: ProvisionType; label: string; one: string; many: string; icon: LucideIcon }[] = [
  { type: "student", label: "Students without an account", one: "student", many: "students", icon: GraduationCap },
  { type: "parent", label: "Parents without an account", one: "parent", many: "parents", icon: Users },
  { type: "teacher", label: "Teachers without an account", one: "teacher", many: "teachers", icon: ClipboardList },
  { type: "staff", label: "Staff without an account", one: "staff member", many: "staff", icon: Briefcase },
];

const PAGE = 10;

/** Add Users › From School Records: accounts for people the school already knows. */
export function FromRecords({ formId, onCreated, onState }: { formId: string; onCreated: (batch: ProvisioningBatch) => void; onState: (busy: boolean) => void }) {
  const roles = useSession().roles;
  const rules = useSession().rules;
  const [selected, setSelected] = useState<ProvisionType[]>(["student", "parent"]);
  const [options, setOptions] = useState({ sendSms: rules.sendLoginBySms, requirePasswordChange: true, linkSiblings: true });
  const [page, setPage] = useState(1);
  const query = useProvisionOverview(options.linkSiblings);
  const create = useAccessWrite(accessService.createBatch);

  const rows = useMemo(() => (query.data?.rows ?? []).filter((r) => selected.includes(r.type)), [query.data, selected]);
  const total = rows.length;
  const noPhone = rows.filter((r) => r.status === "missing-phone").length;
  const pageRows = rows.slice((page - 1) * PAGE, page * PAGE);

  const toggle = (type: ProvisionType, on: boolean) => {
    setSelected((s) => (on ? [...s, type] : s.filter((t) => t !== type)));
    setPage(1);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (create.isPending) return;
    if (!total) {
      toast.error("Choose at least one group with people in it.");
      return;
    }
    withTwoStep("users.create", () => {
      onState(true);
      create.mutate({ types: selected, ...options }, { onSuccess: onCreated, onSettled: () => onState(false) });
    });
  };

  const columns: DataTableColumn<ProvisionRow>[] = [
    { key: "name", header: "Name", card: "title", render: (r) => <span className="font-medium text-fg">{r.name}</span> },
    {
      key: "role",
      header: "Role",
      render: (r) => {
        const role = roles.find((x) => x.id === r.roleId);
        return <StatusChip tone={roleTone(role)}>{role?.name ?? r.roleId}</StatusChip>;
      },
    },
    { key: "username", header: "Username", render: (r) => <span className="tabular">{r.username}</span> },
    { key: "linked", header: "Linked To", card: "full", render: (r) => r.linkedLabel },
    { key: "phone", header: "Phone", render: (r) => r.phone ?? <span className="text-fg-muted">—</span> },
    {
      key: "status",
      header: "Status",
      render: (r) =>
        r.status === "ready" ? (
          <StatusChip tone="success" dot>Ready</StatusChip>
        ) : (
          <span className="flex flex-wrap items-center gap-2">
            <StatusChip tone="warning" dot>Missing phone</StatusChip>
            {r.fixTo ? (
              <Link to={r.fixTo} className="rounded-sm text-body font-medium text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60" aria-label={`Fix the record of ${r.name}`}>
                Fix
              </Link>
            ) : (
              <span className="text-xs text-fg-muted">Add it in their staff file</span>
            )}
          </span>
        ),
    },
  ];

  return (
    <form id={formId} onSubmit={submit} noValidate>
      <Stagger className="space-y-grid">
        <div className="grid gap-grid xl:grid-cols-dash-3-2">
          <StaggerItem>
            <Card title="Who needs an account?" icon={IdCard} iconStyle="tile" subtitle="Found in your school records. Choose the groups to include." className="h-full">
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  {TILES.map((t) => {
                    const count = query.data?.counts[t.type] ?? 0;
                    const on = selected.includes(t.type) && count > 0;
                    return (
                      <label
                        key={t.type}
                        className={cn(
                          "flex cursor-pointer items-start gap-3 rounded-tile border p-4 transition-[border-color,background-color,transform] duration-fast ease-out hover:-translate-y-0.5 active:scale-[0.98]",
                          "focus-within:ring-2 focus-within:ring-primary/60",
                          on ? "border-primary/50 bg-primary-soft" : "border-border bg-surface hover:bg-surface-muted",
                          !query.isPending && count === 0 && "cursor-default opacity-60",
                        )}
                      >
                        <IconTile icon={t.icon} tone={on ? "brand" : "neutral"} size="md" />
                        <span className="min-w-0 flex-1">
                          {query.isPending ? <Skeleton className="h-8 w-14" /> : <span className="block text-3xl font-semibold tracking-tight text-fg"><CountUp value={count} /></span>}
                          <span className="block text-sm text-fg-muted">{t.label}</span>
                        </span>
                        <Checkbox checked={on} disabled={count === 0} onCheckedChange={(v) => toggle(t.type, v === true)} aria-label={`Include ${count} ${t.label.toLowerCase()}`} />
                      </label>
                    );
                  })}
                </div>
                <div>
                  <RuleToggleRow icon={MessageSquare} title="Send login details by SMS" description="Each person with a phone number gets their username and a link to set a password." checked={options.sendSms} onCheckedChange={(sendSms) => setOptions((o) => ({ ...o, sendSms }))} />
                  <RuleToggleRow icon={KeyRound} title="Ask to change password on first login" checked={options.requirePasswordChange} onCheckedChange={(requirePasswordChange) => setOptions((o) => ({ ...o, requirePasswordChange }))} />
                  <RuleToggleRow icon={Link2} title="Link siblings to one parent account" description="Children on the same guardian phone share one parent sign-in." checked={options.linkSiblings} onCheckedChange={(linkSiblings) => setOptions((o) => ({ ...o, linkSiblings }))} />
                </div>
              </div>
            </Card>
          </StaggerItem>

          <StaggerItem>
            <Card title="Summary" icon={UserRound} iconStyle="tile" className="h-full">
              <div className="flex h-full flex-col gap-4">
                <div aria-live="polite">
                  <p className="text-kpi font-semibold tracking-tight text-fg">{query.isPending ? "—" : <CountUp value={total} format={formatCount} />}</p>
                  <p className="text-sm text-fg-muted">{total === 1 ? "account will be created" : "accounts will be created"}</p>
                </div>
                <ul className="divide-y divide-border/60 rounded-tile border border-border/60">
                  {TILES.filter((t) => selected.includes(t.type)).map((t) => {
                    const count = query.data?.counts[t.type] ?? 0;
                    return (
                      <li key={t.type} className="flex items-center justify-between px-3 py-2 text-sm">
                        <span className="flex items-center gap-2 text-fg">
                          <t.icon className="h-4 w-4 text-primary" aria-hidden />
                          {count === 1 ? t.one : t.many}
                        </span>
                        <span className="font-semibold tabular text-fg">{count}</span>
                      </li>
                    );
                  })}
                  {!selected.length && <li className="px-3 py-2 text-sm text-fg-muted">No group chosen.</li>}
                </ul>
                <InfoItem wrap label="Username" value="First name . last name (a number is added if taken)" />
                <InfoItem wrap label="Password" value={`A one-time password with ${passwordRuleText(rules.password)}${options.requirePasswordChange ? ", changed at first sign-in" : ""}`} />
                <p className="text-xs text-fg-muted">
                  Roles and class access are set automatically.
                  {noPhone > 0 && ` ${noPhone} ${noPhone === 1 ? "person has" : "people have"} no phone number: print their login sheet.`}
                </p>
                <Button type="submit" size="lg" shape="pill" className="mt-auto w-full" loading={create.isPending} disabled={!total}>
                  Create {formatCount(total)} {total === 1 ? "Account" : "Accounts"}
                </Button>
              </div>
            </Card>
          </StaggerItem>
        </div>

        <StaggerItem>
          <Card title="Preview" icon={Users} iconStyle="tile" subtitle="What will be created. Fix a missing phone in the school record first, or create now and hand out the login sheet.">
            <AsyncContent query={query} skeleton={<TableSkeleton rows={6} />} isEmpty={() => !total} empty={{ title: "Everyone here already has an account", icon: Users }}>
              {() => (
                <DataTable
                  empty={{ title: "No records to add", description: "Everyone chosen already has an account." }} caption="Accounts to create"
                  columns={columns}
                  rows={pageRows}
                  rowKey={(r) => r.id}
                  cardsOnPhone
                  dimmed={query.isPlaceholderData}
                  rowTone={(r) => (r.status === "ready" ? undefined : "warning")}
                  pagination={{ page, pageSize: PAGE, total, onPageChange: setPage, itemLabel: "accounts" }}
                  minWidth="min-w-[52rem]"
                />
              )}
            </AsyncContent>
          </Card>
        </StaggerItem>
      </Stagger>
    </form>
  );
}
