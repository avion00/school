import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Network,
  Send,
  TriangleAlert,
  UserPlus,
  Users,
  UsersRound,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import type { UseQueryResult } from "@tanstack/react-query";

import { AIInsightCard } from "@/components/ai/AIInsightCard";
import { AI_ICON } from "@/components/ai/aiIcons";
import { PillBarChart } from "@/components/charts/ColumnChart";
import { RingChart } from "@/components/charts/RingChart";
import { Sparkline } from "@/components/charts/Sparkline";
import { LiveBadge, PresenceStatus } from "@/components/live/Live";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { PersonAvatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ListItem, ListSkeleton } from "@/components/ui/ListItem";
import { ModuleActionCard } from "@/components/ui/ModuleActionCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { ChartSkeleton, Skeleton } from "@/components/ui/skeleton";
import { StaggerItem } from "@/components/ui/Stagger";
import { useAiInsights } from "@/hooks/teachers/useTeacherAi";
import { useAssignSubstitute, useLiveStaffStatus } from "@/hooks/teachers/useTeachers";
import { formatCount } from "@/lib/format";
import { fastTransition, listItemIn } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { AIInsight, TeacherOverview } from "@/types/teacher";

type OverviewQuery = UseQueryResult<TeacherOverview>;

const KPI_GRID = "grid gap-grid sm:grid-cols-2 xl:grid-cols-4";

/** Total (highlighted) · Present today (live ring) · On leave (avatars) · Avg workload (sparkline). */
export function HubKpis({ query }: { query: OverviewQuery }) {
  return (
    <AsyncContent
      query={query}
      skeleton={<div className={KPI_GRID}>{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>}
      isEmpty={(o) => o.total === 0}
      frame={(n) => <Card className="p-card">{n}</Card>}
      empty={{ title: "No teachers yet", description: "Add your first teacher to see the overview.", icon: Users }}
    >
      {(o) => (
        <div className={KPI_GRID}>
          <StaggerItem>
            <KpiCard
              highlighted
              label="Total Teachers"
              value={o.total}
              format={formatCount}
              trend={o.newThisTerm ? { value: o.newThisTerm, direction: "up", suffix: "new this term" } : undefined}
              arrow={{ label: "Open all teachers", to: "/teachers/list" }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Present Today"
              icon={CalendarCheck}
              value={`${o.present.count} / ${o.present.total}`}
              headerAside={<LiveBadge />}
              aside={<RingChart value={o.present.pct} showValue size="lg" tone="success" thickness={7} className="h-20 w-20 text-lg" label={`${o.present.pct}% of staff present`} />}
              footer={<Sparkline data={o.present.trend} area label="Present teachers, last school days" className="h-9 w-32" />}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="On Leave"
              icon={CalendarClock}
              iconStyle="tile"
              iconTone="warning"
              value={o.onLeave.count}
              aside={
                o.onLeave.people.length ? (
                  <AvatarGroup items={o.onLeave.people.map((p) => ({ id: p.id, name: p.name, imageUrl: p.photoUrl ?? undefined }))} size="lg" maxVisible={3} />
                ) : undefined
              }
              arrow={{ label: "Open leave and substitution", to: "/teachers/leave" }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Avg. Workload"
              icon={BarChart3}
              iconStyle="tile"
              value={o.avgWorkload.value}
              valueCaption="periods/week"
              sparkline={o.avgWorkload.trend}
              sparklineArea
              arrow={{ label: "Open assignments", to: "/teachers/assignments" }}
            />
          </StaggerItem>
        </div>
      )}
    </AsyncContent>
  );
}

/** AI insights with working actions (assign a substitute, notify, auto-balance). */
export function HubInsightsCard() {
  const navigate = useNavigate();
  const insights = useAiInsights({ kind: "hub" });
  const assign = useAssignSubstitute();

  const runAction = async (insight: AIInsight) => {
    const action = insight.action;
    if (!action) return;
    if (action.kind === "assign-substitute" && action.payload?.substitutionId) {
      const sub = await assign.mutateAsync({ substitutionId: action.payload.substitutionId, teacherId: action.payload.teacherId });
      toast.success(`${sub.substituteName} will take ${sub.sectionShort} ${sub.subjectName} (P${sub.period.number}).`);
      return;
    }
    if (action.kind === "notify-teacher") {
      toast.success(`Reminder sent to ${action.payload?.teacherName ?? "the teacher"}.`);
      return;
    }
    if (action.payload?.to) navigate(action.payload.to);
  };

  return (
    <AIInsightCard
      title="AI Insights for Today"
      loading={insights.isPending}
      error={insights.isError ? { onRetry: () => void insights.refetch() } : undefined}
      generatedAt={insights.dataUpdatedAt ? new Date(insights.dataUpdatedAt).toISOString() : null}
      items={(insights.data ?? []).map((i) => ({
        id: i.id,
        icon: AI_ICON[i.icon],
        text: i.text,
        actionLabel: i.action?.label,
        onAction: i.action ? () => runAction(i).catch((e: unknown) => {
          toast.error(e instanceof Error ? e.message : "Couldn't apply this suggestion.");
          throw e;
        }) : undefined,
        doneLabel: i.action?.kind === "notify-teacher" ? "Sent" : "Done",
      }))}
    />
  );
}

/** Who is where right now; refreshes every 30 s and animates changes. */
export function LiveStaffCard() {
  const live = useLiveStaffStatus();
  return (
    <Card title="Live Staff Status" icon={UsersRound} className="h-full" actions={<LiveBadge />}>
      <AsyncContent query={live} skeleton={<ListSkeleton rows={5} />} empty={{ title: "Nobody to show yet", icon: Users }}>
        {(rows) => (
          <ul className="divide-y divide-border" aria-live="polite">
            <AnimatePresence initial={false}>
              {rows.map((r) => (
                <motion.li key={r.id} layout variants={listItemIn} initial="hidden" animate="show" exit="exit">
                  <ListItem
                    leading={<PersonAvatar name={r.name} src={r.photoUrl} size="md" />}
                    title={<Link to={`/teachers/${r.id}`} className="hover:underline focus-visible:underline focus-visible:outline-none">{r.name}</Link>}
                    meta={<span className="text-body text-fg-muted">{r.activity}</span>}
                    metaClassName="sm:w-44"
                    trailing={
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.span key={r.presence} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={fastTransition}>
                          <PresenceStatus presence={r.presence} />
                        </motion.span>
                      </AnimatePresence>
                    }
                  />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </AsyncContent>
    </Card>
  );
}

/** Mon–Sat attendance %, today highlighted, days not yet reached hatched. */
export function WeekAttendanceCard({ query }: { query: OverviewQuery }) {
  return (
    <Card title="Attendance This Week" icon={BarChart3} className="h-full" arrow={{ label: "Open teacher attendance", to: "/teachers/attendance" }}>
      <AsyncContent query={query} skeleton={<ChartSkeleton bars={6} height="h-48" />} isEmpty={(o) => o.week.length === 0} empty={{ title: "No attendance this week", icon: CalendarCheck }}>
        {(o) => (
          <PillBarChart
            title="Teacher attendance this week (percent present)"
            data={o.week.map((d) => ({ label: d.label, value: d.value }))}
            max={100}
            valueLabels
            defaultActive={Math.max(0, o.week.findIndex((d) => d.today))}
            formatValue={(v) => `${Math.round(v)}%`}
            height={190}
          />
        )}
      </AsyncContent>
    </Card>
  );
}

/** Head-count per department with a bar and a few faces. */
export function DepartmentCard({ query }: { query: OverviewQuery }) {
  return (
    <Card title="Department Overview" icon={Network} className="h-full" arrow={{ label: "Open all teachers", to: "/teachers/list" }}>
      <AsyncContent
        query={query}
        skeleton={<div className="space-y-3">{Array.from({ length: 7 }, (_, i) => <Skeleton key={i} className="h-5 w-full" />)}</div>}
        isEmpty={(o) => o.departments.length === 0}
        empty={{ title: "No departments yet", icon: Network }}
      >
        {(o) => {
          const max = Math.max(...o.departments.map((d) => d.count), 1);
          return (
            <ul className="space-y-2.5">
              {o.departments.map((d) => (
                <li key={d.id}>
                  <Link
                    to={`/teachers/list?department=${d.id}`}
                    className="grid grid-cols-[6rem_minmax(0,1fr)_2rem_auto] items-center gap-3 rounded-control px-1 py-0.5 text-body hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                  >
                    <span className="truncate text-fg">{d.name}</span>
                    <ProgressBar value={d.count} max={max} size="sm" label={`${d.name}: ${d.count} teachers`} />
                    <span className="text-right tabular text-fg">{d.count}</span>
                    <AvatarGroup items={d.people.map((p) => ({ id: p.id, name: p.name, imageUrl: p.photoUrl ?? undefined }))} size="xs" maxVisible={4} className="hidden sm:flex" />
                  </Link>
                </li>
              ))}
            </ul>
          );
        }}
      </AsyncContent>
    </Card>
  );
}

interface PendingRow {
  key: keyof TeacherOverview["pending"];
  label: string;
  icon: LucideIcon;
  to: string;
  tone: "brand" | "warning";
}

const PENDING: PendingRow[] = [
  { key: "leaveRequests", label: "Leave Requests", icon: Send, to: "/teachers/leave", tone: "brand" },
  { key: "marksApprovals", label: "Marks Approvals", icon: CheckCircle2, to: "/exams/marks-entry", tone: "brand" },
  { key: "documentsExpiring", label: "Documents Expiring", icon: CalendarClock, to: "/teachers/list", tone: "brand" },
  { key: "timetableConflicts", label: "Timetable Conflicts", icon: TriangleAlert, to: "/teachers/assignments", tone: "warning" },
];

/** Things waiting for the principal, each a link to where it's handled. */
export function PendingActionsCard({ query }: { query: OverviewQuery }) {
  return (
    <Card title="Pending Actions" icon={CheckCircle2} className="h-full" arrow={{ label: "Open leave requests", to: "/teachers/leave" }}>
      <AsyncContent query={query} skeleton={<ListSkeleton rows={4} />}>
        {(o) => (
          <ul className="divide-y divide-border">
            {PENDING.map((p) => (
              <li key={p.key}>
                <Link
                  to={p.to}
                  className="group flex items-center gap-3 rounded-control px-1 py-3 hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                >
                  <p.icon className={cn("h-5 w-5 shrink-0", p.tone === "warning" ? "text-warning" : "text-primary")} aria-hidden />
                  <span className="flex-1 text-sm text-fg">{p.label}</span>
                  <span className="flex h-7 min-w-7 items-center justify-center rounded-pill bg-surface-muted px-2 text-body font-medium tabular text-fg">
                    {o.pending[p.key]}
                  </span>
                  <ChevronRight className="h-4 w-4 text-fg-muted transition-transform duration-fast group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </AsyncContent>
    </Card>
  );
}

const QUICK: { to: string; icon: LucideIcon; title: string }[] = [
  { to: "/teachers/list", icon: Users, title: "All Teachers" },
  { to: "/teachers/new", icon: UserPlus, title: "Add Teacher" },
  { to: "/teachers/assignments", icon: ClipboardList, title: "Assign Classes" },
  { to: "/teachers/attendance", icon: CalendarCheck, title: "Mark Attendance" },
  { to: "/teachers/leave", icon: Send, title: "Leave Requests" },
  { to: "/teachers/performance", icon: BarChart3, title: "Performance Reports" },
];

export function QuickActionsCard() {
  return (
    <Card title="Quick Actions" icon={Zap}>
      <nav aria-label="Teacher quick actions" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {QUICK.map((q) => (
          <ModuleActionCard key={q.to} layout="tile" {...q} />
        ))}
      </nav>
    </Card>
  );
}
