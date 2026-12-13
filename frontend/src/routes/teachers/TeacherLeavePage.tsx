import { useMemo, useState } from "react";
import { Bell, CalendarDays, FileText, Plus, Repeat, Scale, Send, TrendingUp, Users } from "lucide-react";
import { toast } from "sonner";

import { PillBarChart } from "@/components/charts/ColumnChart";
import { RingChart } from "@/components/charts/RingChart";
import { PageHeader } from "@/components/layout/PageHeader";
import { LiveBadge } from "@/components/live/Live";
import { AddLeaveDialog, LeavePolicyDialog, RejectLeaveDialog } from "@/components/teachers/leave/LeaveDialogs";
import { LeaveAttachmentDialog } from "@/components/teachers/leave/LeaveAttachmentDialog";
import { LeaveNepaliCalendar } from "@/components/teachers/leave/LeaveNepaliCalendar";
import { LeaveRequestCard } from "@/components/teachers/leave/LeaveRequestCard";
import { SubstitutionTimeline } from "@/components/teachers/leave/SubstitutionTimeline";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TableSkeleton } from "@/components/ui/DataTable";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ListSkeleton } from "@/components/ui/ListItem";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ChartSkeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { TimelineSkeleton } from "@/components/ui/Timeline";
import {
  useApproveLeave,
  useAssignSubstitute,
  useLeaveBalances,
  useLeaveOverview,
  useLeaveRequests,
  useSubstitutions,
} from "@/hooks/teachers/useTeachers";
import { isoDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { LeaveBalance, LeaveRequest } from "@/types/teacher";

const left = (b: { total: number; used: number }) => b.total - b.used;

const BALANCE_KINDS = [
  { key: "sick", label: "Sick" },
  { key: "casual", label: "Casual" },
  { key: "annual", label: "Annual" },
] as const;

/** Leave days left per teacher: name, then sick · casual · annual, each with a small bar. Fixed columns, so it never scrolls sideways. */
function BalanceList({ rows }: { rows: LeaveBalance[] }) {
  return (
    <div className="min-w-0" role="table" aria-label="Leave days left per teacher">
      <div role="row" className="grid grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,4.25rem))] items-center gap-3 border-b border-border px-1 pb-2 text-xs font-medium text-fg-muted">
        <span role="columnheader">Teacher</span>
        {BALANCE_KINDS.map((k) => (
          <span key={k.key} role="columnheader" className="text-right">
            {k.label}
          </span>
        ))}
      </div>
      <div role="rowgroup">
        {rows.map((b) => (
          <div key={b.teacherId} role="row" className="grid grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,4.25rem))] items-center gap-3 border-b border-border/60 px-1 py-2.5 last:border-0">
            <span role="cell" className="flex min-w-0 items-center gap-2">
              <PersonAvatar name={b.name} src={b.photoUrl} size="sm" />
              <span className="truncate text-sm font-medium text-fg">{b.name}</span>
            </span>
            {BALANCE_KINDS.map((k) => {
              const n = left(b[k.key]);
              const low = n / Math.max(1, b[k.key].total) <= 0.25;
              return (
                <span key={k.key} role="cell" className="min-w-0 text-right">
                  <span className={cn("text-sm font-semibold tabular", low ? "text-danger" : "text-fg")}>{n}</span>
                  <span className="text-xs text-fg-muted tabular">/{b[k.key].total}</span>
                  <ProgressBar value={n} max={b[k.key].total} size="xs" label={`${b.name}: ${n} of ${b[k.key].total} ${k.label.toLowerCase()} days left`} className="mt-1" />
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

const RANGES = [
  { value: "6", label: "6M" },
  { value: "12", label: "12M" },
];

/** Teachers › Leave & Substitution (design image 8). */
export function TeacherLeavePage() {
  const today = isoDay(new Date());
  const overview = useLeaveOverview();
  const pendingFilter = useMemo(() => ({ status: "pending" as const }), []);
  const requests = useLeaveRequests(pendingFilter);
  const subs = useSubstitutions(today);
  const balances = useLeaveBalances();
  const approve = useApproveLeave();
  const assign = useAssignSubstitute();
  const [viewing, setViewing] = useState<LeaveRequest | null>(null);
  const [rejecting, setRejecting] = useState<LeaveRequest | null>(null);
  const [adding, setAdding] = useState(false);
  const [policy, setPolicy] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [suggestingId, setSuggestingId] = useState<string | null>(null);
  const [range, setRange] = useState("6");
  const [allBalances, setAllBalances] = useState(false);
  const [allSubs, setAllSubs] = useState(false);

  const teachers = useMemo(() => (balances.data ?? []).map((b) => ({ id: b.teacherId, name: b.name })).sort((a, b) => a.name.localeCompare(b.name)), [balances.data]);

  const onApprove = (l: LeaveRequest) => {
    setApprovingId(l.id);
    approve.mutate(l.id, {
      onSuccess: (result) => {
        toast.success(`${l.teacherName}'s leave approved.`, {
          description: result.covered + result.open === 0 ? "No classes affected." : `${result.covered} periods covered automatically${result.open ? `, ${result.open} still need a substitute` : ""}.`,
        });
      },
      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't approve. Please try again."),
      onSettled: () => setApprovingId(null),
    });
  };

  const onSuggest = (id: string) => {
    setSuggestingId(id);
    assign.mutate(
      { substitutionId: id },
      {
        onSuccess: (s) => toast.success(`${s.substituteName} will take ${s.sectionShort} ${s.subjectName} (P${s.period.number}).`, { description: "They've been notified." }),
        onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't find a substitute."),
        onSettled: () => setSuggestingId(null),
      },
    );
  };


  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Teachers", to: "/teachers" }, { label: "Leave" }]}
        title="Leave & Substitution"
        description="Approve leaves — substitutes are arranged automatically."
        actions={
          <>
            <Button variant="outline-primary" size="lg" shape="pill" onClick={() => setPolicy(true)}>
              <FileText aria-hidden />
              Leave Policy
            </Button>
            <Button permission="teachers.edit" size="lg" shape="pill" onClick={() => setAdding(true)}>
              <Plus aria-hidden />
              Add Leave
            </Button>
          </>
        }
      />

      <Stagger className="space-y-grid">
        <AsyncContent
          query={overview}
          skeleton={<div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>}
          frame={(n) => <Card className="p-card">{n}</Card>}
          empty={{ title: "No leave data yet", icon: CalendarDays }}
        >
          {(o) => (
            <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
              <StaggerItem>
                <KpiCard
                  highlighted
                  label="Pending Requests"
                  icon={Bell}
                  value={o.pending}
                  headerAside={<LiveBadge />}
                  footer={<span className="text-sm text-primary-foreground/85">{o.pending ? "Waiting for your approval" : "All caught up"}</span>}
                />
              </StaggerItem>
              <StaggerItem>
                <KpiCard
                  label="On Leave Today"
                  icon={Users}
                  value={o.onLeaveToday.count}
                  trend={{ value: Math.abs(o.onLeaveToday.deltaVsLastWeek), direction: o.onLeaveToday.deltaVsLastWeek >= 0 ? "up" : "down", suffix: "vs last week", positive: "down" }}
                  aside={o.onLeaveToday.people.length ? <AvatarGroup items={o.onLeaveToday.people.map((p) => ({ id: p.id, name: p.name, imageUrl: p.photoUrl ?? undefined }))} size="lg" maxVisible={4} /> : undefined}
                />
              </StaggerItem>
              <StaggerItem>
                <KpiCard
                  label="Substitutions Today"
                  icon={Repeat}
                  value={o.substitutionsToday.count}
                  trend={{ value: Math.abs(o.substitutionsToday.deltaVsYesterday), direction: o.substitutionsToday.deltaVsYesterday >= 0 ? "up" : "down", suffix: "vs yesterday", positive: "down" }}
                  sparkline={o.substitutionsToday.trend}
                  sparklineArea
                />
              </StaggerItem>
              <StaggerItem>
                <KpiCard
                  label="Leave Balance Avg."
                  icon={Scale}
                  value={`${o.balanceAvg.days} days`}
                  trend={{ value: `${Math.abs(o.balanceAvg.deltaVsLastMonth)} day`, direction: o.balanceAvg.deltaVsLastMonth >= 0 ? "up" : "down", suffix: "vs last month" }}
                  aside={<RingChart value={100 - o.balanceAvg.usedPct} label={`${100 - o.balanceAvg.usedPct}% of leave left on average`} className="h-16 w-16" />}
                />
              </StaggerItem>
            </div>
          )}
        </AsyncContent>

        <div className="grid gap-grid xl:grid-cols-dash-3-2">
          <StaggerItem className="min-w-0">
            <Card title="Leave Requests" icon={Send} className="h-full" subtitle="Expand a request to see who covers each period">
              <AsyncContent query={requests} skeleton={<ListSkeleton rows={3} />} empty={{ title: "No requests waiting", description: "New leave requests appear here.", icon: Send }}>
                {(list) => (
                  <div className="space-y-1">
                    {list.map((l, i) => (
                      <LeaveRequestCard
                        key={l.id}
                        leave={l}
                        defaultOpen={i === 0}
                        approving={approvingId === l.id}
                        onApprove={() => onApprove(l)}
                        onReject={() => setRejecting(l)}
                        onViewAttachment={() => setViewing(l)}
                      />
                    ))}
                  </div>
                )}
              </AsyncContent>
            </Card>
          </StaggerItem>
          <StaggerItem className="min-w-0">
            <Card
              title="Today's Substitutions"
              icon={CalendarDays}
              className="h-full"
              actions={
                (subs.data?.length ?? 0) > 5 ? (
                  <Button variant="link" size="sm" onClick={() => setAllSubs((v) => !v)}>
                    {allSubs ? "Show fewer" : `View all ${subs.data?.length}`}
                  </Button>
                ) : undefined
              }
            >
              <AsyncContent query={subs} skeleton={<TimelineSkeleton rows={3} />} empty={{ title: "No substitutions today", description: "Nobody is on leave today.", icon: CalendarDays }}>
                {(list) => (
                  <SubstitutionTimeline
                    items={[...list].sort((a, b) => Number(Boolean(a.substituteId)) - Number(Boolean(b.substituteId)) || a.period.number - b.period.number)}
                    limit={allSubs ? undefined : 5}
                    onSuggest={onSuggest}
                    suggesting={suggestingId}
                  />
                )}
              </AsyncContent>
            </Card>
          </StaggerItem>
        </div>

        <StaggerItem>
          <Card className="min-w-0 overflow-hidden p-card">
            <LeaveNepaliCalendar today={today} />
          </Card>
        </StaggerItem>

        <div className="grid gap-grid lg:grid-cols-2">
          <StaggerItem className="min-w-0">
            <Card
              title="Leave Balance"
              icon={Scale}
              className="h-full"
              subtitle="Days left this year"
              actions={
                (balances.data?.length ?? 0) > 5 ? (
                  <Button variant="link" size="sm" onClick={() => setAllBalances((v) => !v)}>
                    {allBalances ? "Show fewer" : `View all ${balances.data?.length}`}
                  </Button>
                ) : undefined
              }
            >
              <AsyncContent query={balances} skeleton={<TableSkeleton rows={4} />} empty={{ title: "No teachers yet", description: "Add teachers to see their leave days.", icon: Scale }}>
                {(rows) => {
                  const sorted = [...rows].sort((a, b) => left(a.sick) + left(a.casual) - (left(b.sick) + left(b.casual)));
                  return <BalanceList rows={allBalances ? sorted : sorted.slice(0, 5)} />;
                }}
              </AsyncContent>
            </Card>
          </StaggerItem>
          <StaggerItem className="min-w-0">
            <Card title="Leave Trend" icon={TrendingUp} className="h-full" actions={<SegmentedControl options={RANGES} value={range} onChange={setRange} size="sm" ariaLabel="Trend range" />}>
              <AsyncContent query={overview} skeleton={<ChartSkeleton bars={6} height="h-48" />}>
                {(o) => (
                  <>
                    <PillBarChart
                      title="Leave days per month"
                      data={o.trend.slice(-Number(range)).map((t) => ({ label: t.label, value: t.regular, hatched: t.vacation }))}
                      valueLabels
                      formatValue={(v) => `${v} days`}
                      height={190}
                    />
                    <ul className="mt-3 flex flex-wrap gap-4 text-xs text-fg-muted">
                      <li className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-pill bg-primary" />Regular leave</li>
                      <li className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-pill bg-hatch ring-1 ring-border" />Vacation month</li>
                    </ul>
                  </>
                )}
              </AsyncContent>
            </Card>
          </StaggerItem>
        </div>
      </Stagger>

      <LeaveAttachmentDialog
        leave={viewing}
        onOpenChange={(o) => !o && setViewing(null)}
        approving={Boolean(viewing && approvingId === viewing.id)}
        onApprove={(l) => {
          onApprove(l);
          setViewing(null);
        }}
        onReject={(l) => {
          setViewing(null);
          setRejecting(l);
        }}
      />
      <RejectLeaveDialog leave={rejecting} onOpenChange={(o) => !o && setRejecting(null)} />
      <AddLeaveDialog open={adding} onOpenChange={setAdding} teachers={teachers} />
      <LeavePolicyDialog open={policy} onOpenChange={setPolicy} />
    </div>
  );
}
