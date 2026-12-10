import { ArrowRight, BarChart3, ExternalLink, IndianRupee, MoreHorizontal, RefreshCw, UserPlus, Zap } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import type { UseQueryResult } from "@tanstack/react-query";

import { PillBarChart } from "@/components/charts/ColumnChart";
import { RingChart } from "@/components/charts/RingChart";
import { ACTIVITY_META, formatDate } from "@/components/students/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { illustrationFor, PersonAvatar } from "@/components/ui/avatar";
import { Card, CardMenu } from "@/components/ui/card";
import { DataTable, TableSkeleton, type DataTableColumn } from "@/components/ui/DataTable";
import { GaugePanel, GaugeSkeleton } from "@/components/ui/GaugeCard";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ChartSkeleton } from "@/components/ui/skeleton";
import { StaggerItem } from "@/components/ui/Stagger";
import { StatusChip, TrendChip } from "@/components/ui/StatusChip";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { ActivityList, TimelineSkeleton } from "@/components/ui/Timeline";
import { formatCount, formatPercent, timeAgo } from "@/lib/format";
import type { StudentOverview } from "@/types/student";

type OverviewQuery = UseQueryResult<StudentOverview | null>;

const linkClass =
  "inline-flex items-center gap-1.5 rounded-pill px-2 py-1 text-body font-medium text-primary hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";

const trendOf = (pct: number | null, suffix: string) =>
  pct === null ? undefined : { value: formatPercent(Math.abs(pct)), direction: pct >= 0 ? ("up" as const) : ("down" as const), suffix };

/** Total / New admissions / Attendance / Top student. */
export function HubKpis({ query }: { query: OverviewQuery }) {
  const grid = "grid gap-grid sm:grid-cols-2 xl:grid-cols-4";
  return (
    <AsyncContent
      query={query}
      skeleton={<div className={grid}>{Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)}</div>}
      frame={(n) => <Card className="p-card">{n}</Card>}
      empty={{ title: "No students yet", description: "Add or import students to see the overview." }}
    >
      {(o) => (
        <div className={grid}>
          <StaggerItem>
            <KpiCard
              highlighted label="Total Students" value={o.total} format={formatCount}
              trend={trendOf(o.totalChangePct, "from last year")} sparkline={o.totalTrend} sparklineArea
              arrow={{ label: "Open all students", to: "/students/list" }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="New Admissions" value={o.newAdmissions} format={formatCount}
              sparkline={o.newAdmissionsTrend} sparklineArea
              footer={<NewAdmissionsFooter o={o} />}
              arrow={{ label: "Open new admissions", to: "/students/list?tab=new" }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Attendance Rate" value={o.attendanceRate ?? "—"} format={(n) => formatPercent(n)}
              trend={trendOf(o.attendanceChangePct, "this week")}
              aside={o.attendanceRate !== null ? <RingChart value={o.attendanceRate} label={`Attendance ${formatPercent(o.attendanceRate)}`} className="h-14 w-14" /> : undefined}
              arrow={{ label: "Open attendance", to: "/attendance" }}
            />
          </StaggerItem>
          <StaggerItem>
            <KpiCard
              label="Top Student" valueSize="md" value={o.topStudent?.name ?? "—"}
              footer={o.topStudent && (
                <p className="text-body text-fg">
                  <span className="font-semibold text-primary">{formatPercent(o.topStudent.scorePct)}</span> ({o.topStudent.className})
                </p>
              )}
              aside={o.topStudent ? <PersonAvatar name={o.topStudent.name} src={o.topStudent.photoUrl} size="lg" /> : undefined}
              arrow={o.topStudent ? { label: `Open ${o.topStudent.name}`, to: `/students/${o.topStudent.id}` } : undefined}
            />
          </StaggerItem>
        </div>
      )}
    </AsyncContent>
  );
}

/** The month's trend, and the newest students' faces when there are any. */
function NewAdmissionsFooter({ o }: { o: StudentOverview }) {
  const trend = trendOf(o.newAdmissionsChangePct, "this month");
  const faces = o.newAdmissions > 0 ? o.newStudents : [];
  if (!trend && !faces.length) return null;
  return (
    <div className="flex items-center justify-between gap-3">
      {trend ? <TrendChip {...trend} /> : <span />}
      {faces.length > 0 && (
        <AvatarGroup items={faces.map((s) => ({ id: s.id, name: s.name, imageUrl: s.photoUrl ?? undefined }))} size="xs" maxVisible={3} />
      )}
    </div>
  );
}

/** Average attendance per class with the best class marked "Top". */
export function ClassStrengthCard({ query }: { query: OverviewQuery }) {
  return (
    <Card
      title="Class-wise Strength" icon={BarChart3} className="h-full"
      actions={<Link to="/students/list" className={linkClass}>View Details <ArrowRight className="h-4 w-4" aria-hidden /></Link>}
    >
      <AsyncContent
        query={query} compact skeleton={<ChartSkeleton bars={10} height="h-56" />}
        isEmpty={(o) => !o || o.classStrength.length === 0}
        empty={{ title: "No attendance recorded yet", icon: BarChart3 }}
      >
        {(o) => {
          const top = o.classStrength.reduce((b, c, i, all) => (c.pct > all[b].pct ? i : b), 0);
          return (
            <PillBarChart
              title="Average attendance by class (percent)"
              data={o.classStrength.map((c) => ({ label: c.className, value: c.pct }))}
              max={100} valueLabels badge={{ index: top, label: "Top" }} defaultActive={top} tone={() => "light"}
              formatValue={(v) => `${Math.round(v)}%`} height={150}
            />
          );
        }}
      </AsyncContent>
    </Card>
  );
}

export function HubActivityCard({ query }: { query: OverviewQuery }) {
  const navigate = useNavigate();
  return (
    <Card
      title="Recent Activities" icon={Zap} className="h-full"
      actions={
        <CardMenu
          label="Activity options"
          items={[
            { label: "Refresh", icon: RefreshCw, onSelect: () => void query.refetch() },
            { label: "All notifications", icon: MoreHorizontal, onSelect: () => navigate("/notifications") },
          ]}
        />
      }
    >
      <AsyncContent query={query} compact skeleton={<TimelineSkeleton rows={4} />} isEmpty={(o) => !o || o.activity.length === 0} empty={{ title: "No recent activity", icon: Zap }}>
        {(o) => (
          <ActivityList
            items={o.activity.map((a) => ({ id: a.id, message: a.title, time: timeAgo(a.at), icon: ACTIVITY_META[a.kind].icon, tone: ACTIVITY_META[a.kind].tone }))}
          />
        )}
      </AsyncContent>
    </Card>
  );
}

type AdmissionRow = StudentOverview["admissions"][number];

const ADMISSION_COLUMNS: DataTableColumn<AdmissionRow>[] = [
  {
    key: "student", header: "Student",
    render: (r) => (
      <span className="flex items-center gap-3">
        <PersonAvatar name={r.name} size="sm" />
        <span className="font-medium">{r.name}</span>
      </span>
    ),
  },
  { key: "class", header: "Class", render: (r) => r.className },
  { key: "date", header: "Date", render: (r) => formatDate(r.date), hideOnMobile: true },
  {
    key: "status", header: "Status",
    render: (r) => <StatusChip tone={r.status === "admitted" ? "success" : "warning"}>{r.status === "admitted" ? "Admitted" : "Pending"}</StatusChip>,
  },
];

export function AdmissionsOverviewCard({ query }: { query: OverviewQuery }) {
  const navigate = useNavigate();
  return (
    <Card
      title="Admissions Overview" icon={UserPlus} className="h-full"
      actions={<Link to="/students/list?tab=new" className={linkClass}>View All <ArrowRight className="h-4 w-4" aria-hidden /></Link>}
    >
      <AsyncContent query={query} compact skeleton={<TableSkeleton rows={4} columns={4} />} isEmpty={(o) => !o || o.admissions.length === 0} empty={{ title: "No admissions yet", icon: UserPlus }}>
        {(o) => (
          <DataTable
            empty={{ title: "No admissions yet", description: "Add a student to see them here." }} caption="Latest admissions" columns={ADMISSION_COLUMNS} rows={o.admissions} rowKey={(r) => r.id} density="compact" minWidth="min-w-[22rem]"
            onRowClick={(r) => navigate(`/students/${r.id}`)} rowLabel={(r) => `Open ${r.name}`}
          />
        )}
      </AsyncContent>
    </Card>
  );
}

export function HubFeeCard({ query }: { query: OverviewQuery }) {
  return (
    <Card title="Fee Collection Progress" icon={IndianRupee} className="h-full">
      <AsyncContent
        query={query} compact skeleton={<GaugeSkeleton />}
        isEmpty={(o) => !o || o.fees.collected + o.fees.pending + o.fees.overdue === 0}
        empty={{ title: "No fees billed", icon: IndianRupee }}
      >
        {(o) => {
          const total = o.fees.collected + o.fees.pending + o.fees.overdue;
          return (
            <GaugePanel
              title="Fee collection" value={`${Math.round((o.fees.collected / total) * 100)}%`} caption="Collected"
              segments={[
                { label: "Collected", value: o.fees.collected, kind: "primary" },
                { label: "Pending", value: o.fees.pending, kind: "light" },
                { label: "Overdue", value: o.fees.overdue, kind: "hatch" },
              ]}
            />
          );
        }}
      </AsyncContent>
    </Card>
  );
}

/** Dark promo card linking to the student portal sign-in. */
export function StudentPortalCard() {
  const open = () => window.open("/login", "_blank", "noopener");
  return (
    <Card variant="dark-pattern" className="h-full">
      <div className="relative flex h-full min-h-[14rem] flex-col p-card">
        <div className="flex items-start justify-between gap-3">
          <h3 className="flex items-center gap-2 text-xl font-semibold text-primary-foreground">
            Student Portal
            <ExternalLink className="h-[1.125rem] w-[1.125rem] opacity-80" aria-hidden />
          </h3>
          <button type="button" onClick={open} aria-label="Open the student portal in a new tab" className="rounded-pill p-1 text-primary-foreground/80 hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/70">
            <ExternalLink className="h-[1.125rem] w-[1.125rem]" aria-hidden />
          </button>
        </div>
        <p className="mt-3 max-w-[60%] text-sm text-primary-foreground/85">Let students access their profile, attendance and results.</p>
        <button
          type="button" onClick={open}
          className="relative z-10 mt-auto inline-flex h-12 w-fit items-center gap-2 rounded-pill bg-surface px-6 text-sm font-semibold text-primary transition-transform duration-fast ease-out hover:-translate-y-0.5 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/70"
        >
          View Portal <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
        <img src={illustrationFor("Aarav Thapa")} alt="" aria-hidden className="pointer-events-none absolute -bottom-2 right-2 h-40 w-40" />
      </div>
    </Card>
  );
}
