import { useCallback, useEffect, useRef, useState } from "react";
import { AlertOctagon, BarChart3, Download, History, Lock, LogIn, Settings2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { Can } from "@/components/access/Can";
import { withTwoStep } from "@/components/access/twoStep";
import { useSession } from "@/components/access/useAccess";
import { AuditLogTable } from "@/components/audit/AuditLogTable";
import { BarChart } from "@/components/charts/BarChart";
import { RingChart } from "@/components/charts/RingChart";
import { PageHeader } from "@/components/layout/PageHeader";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TableSkeleton } from "@/components/ui/DataTable";
import { SearchField } from "@/components/ui/FilterBar";
import { InfoPopover } from "@/components/ui/InfoPopover";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ChartSkeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { accessAction, ACCESS_ACTION } from "@/components/users/meta";
import { SecurityRulesCard, type RulesSectionId } from "@/components/users/security/SecurityRulesCard";
import { AlertsCard, SessionsDrawer } from "@/components/users/security/SecurityWidgets";
import { useSecurityActivity, useSecurityOverview } from "@/hooks/access/useAccessData";
import { useUrlState } from "@/hooks/useUrlState";
import { downloadTable } from "@/lib/exportTable";
import { formatCount, formatDateTime } from "@/lib/format";
import { accessService } from "@/services/accessService";
import type { AccessAction, ActivityQuery, AuditModule } from "@/types/access";

const GRID = "grid grid-cols-2 gap-grid xl:grid-cols-4";
const WIDE = "grid grid-cols-1 gap-grid xl:grid-cols-dash-3-2";
const SECTIONS: RulesSectionId[] = ["sign-in", "passwords", "sessions", "accounts"];
const MODULES: { value: AuditModule | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "users", label: "Accounts" },
  { value: "roles", label: "Roles" },
  { value: "security", label: "Security" },
];
const PAGE = 8;

function Kpis({ days, onSessions }: { days: number; onSessions: () => void }) {
  const query = useSecurityOverview(days);
  const navigate = useNavigate();
  return (
    <AsyncContent query={query} skeleton={<div className={GRID}>{[0, 1, 2, 3].map((i) => <KpiCardSkeleton key={i} />)}</div>} frame={(n) => <Card className="p-card">{n}</Card>}>
      {(o) => (
        <div className={GRID}>
          <StaggerItem>
            <KpiCard
              highlighted
              label="Security Score"
              value={o.score}
              unit="/ 100"
              valueSize="lg"
              info={
                <InfoPopover label="Security Score" inverse>
                  <span className="block">Starts at 100; points come off for gaps.</span>
                  {o.parts.map((p) => (
                    <span key={p.id} className="mt-2 block">
                      <strong>
                        {p.label}: −{p.lost}
                      </strong>
                      <span className="block">{p.detail}</span>
                    </span>
                  ))}
                </InfoPopover>
              }
              aside={<RingChart value={o.score} label={`Security score ${o.score} of 100`} size="sm" tone="inverse" />}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Logins Today" icon={LogIn} value={o.loginsToday} format={formatCount}
              footer={
                <Button variant="soft" size="xs" shape="pill" onClick={onSessions}>
                  Active sessions
                </Button>
              }
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Failed Attempts" icon={AlertOctagon} value={o.failedToday} format={formatCount}
              footer={<StatusChip tone={o.failedToday ? "warning" : "success"}>{o.failedAccounts} {o.failedAccounts === 1 ? "account" : "accounts"}</StatusChip>}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Locked Accounts" icon={Lock} value={o.locked} format={formatCount}
              footer={
                <Button variant="soft" size="xs" shape="pill" disabled={!o.locked} onClick={() => navigate("/users?status=locked")}>
                  Review
                </Button>
              }
            />
          </StaggerItem>
        </div>
      )}
    </AsyncContent>
  );
}

function SignIns({ days }: { days: number }) {
  const query = useSecurityOverview(days);
  return (
    <Card title={days === 7 ? "Sign-ins This Week" : "Sign-ins, Last 14 Days"} icon={BarChart3} subtitle="Successful and failed, by day" className="h-full">
      <AsyncContent query={query} skeleton={<ChartSkeleton height="h-64" />}>
        {(o) => (
          <BarChart
            data={o.days.map((d) => ({ day: days === 7 ? d.label : String(Number(d.date.slice(8))), success: d.success, failed: d.failed }))}
            xKey="day"
            series={[{ key: "success", label: "Successful" }, { key: "failed", label: "Failed", color: "hsl(var(--color-danger))" }]}
            title="Sign-ins by day, successful and failed"
            valueLabels={days === 7}
            formatValue={formatCount}
            barSize={days === 7 ? 28 : 14}
            height={260}
          />
        )}
      </AsyncContent>
    </Card>
  );
}

function ActivityLog({ filters, set }: { filters: ActivityQuery; set: (patch: Partial<ActivityQuery>) => void }) {
  const query = useSecurityActivity(filters);
  const roles = useSession().roles;
  const roleLabel = useCallback((id: string) => roles.find((r) => r.id === id)?.name ?? id, [roles]);
  return (
    <Card
      title="Activity Log"
      icon={History}
      subtitle="Every change to accounts, roles and security."
      className="h-full"
      wrapHeader
      actions={
        <StatusChip tone="success" size="md" title="Entries can only be added, never changed or removed">
          <Lock className="h-3.5 w-3.5" aria-hidden /> Append-only
        </StatusChip>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl variant="pills" size="xs" ariaLabel="Kind of change" value={filters.module} onChange={(module) => set({ module })} options={MODULES} />
          <PremiumSelect size="pill" className="w-44" aria-label="Action" value={filters.action || "all"} onChange={(v) => set({ action: v === "all" ? "" : (v as AccessAction) })} options={[{ value: "all", label: "All actions" }, ...Object.entries(ACCESS_ACTION).map(([value, a]) => ({ value, label: a.label }))]} />
          <SearchField value={filters.search} onChange={(search) => set({ search })} label="Search the activity log" placeholder="Search person or detail…" className="min-w-[12rem] flex-1" />
        </div>
        <AsyncContent query={query} skeleton={<TableSkeleton rows={6} />} isEmpty={(d) => d.total === 0} empty={{ title: "No entries match", icon: History }}>
          {(d) => (
            <AuditLogTable
              compact
              caption="Activity log"
              rows={d.rows}
              actionMeta={accessAction}
              roleLabel={roleLabel}
              pagination={{ page: filters.page, pageSize: PAGE, total: d.total, onPageChange: (page) => set({ page }), itemLabel: "entries" }}
            />
          )}
        </AsyncContent>
      </div>
    </Card>
  );
}

/** Users & Access › Security & Activity (?section= opens a rules group). */
export function SecurityActivityPage() {
  const [url, setUrl] = useUrlState({ section: "", days: "7" });
  const days = url.days === "14" ? 14 : 7;
  const section = (SECTIONS.includes(url.section as RulesSectionId) ? url.section : "sign-in") as RulesSectionId;
  const [sessions, setSessions] = useState(false);
  const [filters, setFilters] = useState<ActivityQuery>({ module: "all", search: "", action: "", days: 7, page: 1, pageSize: PAGE });
  const rulesRef = useRef<HTMLDivElement>(null);
  const query: ActivityQuery = { ...filters, days };
  const set = useCallback((patch: Partial<ActivityQuery>) => setFilters((f) => ({ ...f, page: 1, ...patch })), []);

  const showRules = () => rulesRef.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });

  // A link with ?section= lands on the rules, once the cards above have their height.
  const linked = useRef(Boolean(url.section));
  useEffect(() => {
    if (!linked.current) return;
    const timer = window.setTimeout(showRules, 800);
    return () => window.clearTimeout(timer);
  }, []);

  const exportLog = () =>
    withTwoStep("users.export", () => {
      void (async () => {
        const all = await accessService.getActivity({ ...query, page: 1, pageSize: 10_000 });
        await downloadTable(
          {
            filename: `activity-log-last-${days}-days`,
            headers: ["Time", "User", "Role", "Action", "Details", "Before", "After", "IP", "Device", "Source", "Rule"],
            rows: all.rows.map((e) => [formatDateTime(e.at, { seconds: true }), e.actor.name, e.actor.role, accessAction(e.action).label, e.item, e.before, e.after, e.device.ip, e.device.os, e.source === "auto" ? "Automatic" : "Person", e.rule]),
          },
          "csv",
        );
        await accessService.recordExport(`Activity log exported (${formatCount(all.rows.length)} entries, last ${days} days)`);
        toast.success(`${formatCount(all.rows.length)} entries exported.`);
      })().catch(() => toast.error("The export didn't work. Try again."));
    });

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Users & Access", to: "/users" }, { label: "Security & Activity" }]}
        title="Security & Activity"
        description="See who signed in, spot unusual logins, and set your security rules."
        className="relative z-20"
        actions={
          <>
            <PremiumSelect size="pill" className="w-40" aria-label="Period" value={String(days)} onChange={(v) => { setUrl({ days: v }); set({}); }} options={[{ value: "7", label: "Last 7 days" }, { value: "14", label: "Last 14 days" }]} />
            <Can permission="users.export">
              <Button variant="outline" size="lg" shape="pill" onClick={exportLog}>
                <Download aria-hidden /> Export Log
              </Button>
            </Can>
            <Button
              size="lg"
              shape="pill"
              onClick={() => {
                setUrl({ section });
                showRules();
              }}
            >
              <Settings2 aria-hidden /> Security Settings
            </Button>
          </>
        }
      />

      <Stagger className="space-y-grid">
        <Kpis days={days} onSessions={() => setSessions(true)} />
        <div className={WIDE}>
          <StaggerItem>
            <SignIns days={days} />
          </StaggerItem>
          <StaggerItem>
            <AlertsCard />
          </StaggerItem>
        </div>
        <div className={WIDE}>
          <StaggerItem>
            <ActivityLog filters={query} set={set} />
          </StaggerItem>
          <StaggerItem>
            <div ref={rulesRef} className="h-full scroll-mt-4">
              <SecurityRulesCard section={section} onSection={(s) => setUrl({ section: s })} highlight={Boolean(url.section)} />
            </div>
          </StaggerItem>
        </div>
      </Stagger>
      <SessionsDrawer open={sessions} onOpenChange={setSessions} />
    </div>
  );
}
