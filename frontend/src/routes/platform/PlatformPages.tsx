/** The platform console's screens: dashboard, schools, one school and the pages still to come. */
import { Building2, Clock3, Construction, GraduationCap, Plus, UsersRound } from "lucide-react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

import { PageHeader } from "@/components/layout/PageHeader";
import { SchoolActions } from "@/components/platform/SchoolActions";
import { SchoolStatusChip } from "@/components/platform/SchoolStatusChip";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ListItem, ListSkeleton } from "@/components/ui/ListItem";
import { StatusChip } from "@/components/ui/StatusChip";
import { AdminAccountsCard } from "@/components/platform/AdminAccountsCard";
import { EditSchoolButton, SchoolDangerZone, SchoolPeopleCard } from "@/components/platform/SchoolManagement";
import { usePlatformOverview, usePlatformSchool, usePlatformSchools } from "@/hooks/usePlatform";
import { formatDate, formatNumber } from "@/lib/format";
import { FEATURE_LABEL, MODULE_LABEL } from "@/lib/tenancy/modules";
import type { SchoolRow } from "@/services/platform/platformService";
import { MODULE_KEYS } from "@/types/tenancy";

export function PlatformDashboardPage() {
  const query = usePlatformOverview();
  const data = query.data;
  return (
    <div className="space-y-grid">
      <PageHeader size="display" title="Platform" description="Every school at a glance." />
      <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
        {data ? (
          <>
            <KpiCard highlighted label="Schools" value={data.schools} format={formatNumber} icon={Building2} iconStyle="tile" />
            <KpiCard label="Active users" value={data.activeUsers} format={formatNumber} icon={UsersRound} iconStyle="tile" />
            <KpiCard label="Students across schools" value={data.students} format={formatNumber} icon={GraduationCap} iconStyle="tile" />
            <KpiCard label="Trials ending soon" value={data.trialsEndingSoon} format={formatNumber} icon={Clock3} iconStyle="tile" />
          </>
        ) : (
          Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} tile />)
        )}
      </div>
      <Card title="Schools needing attention" icon={Building2} arrow={{ label: "Open schools", to: "/platform/schools" }}>
        <AsyncContent query={query} skeleton={<ListSkeleton />} compact>
          {(overview) =>
            overview?.attention.length ? (
              <ul>
                {overview.attention.map((a) => (
                  <li key={`${a.schoolId}-${a.reason}`}>
                    <ListItem
                      divided
                      leading={<Building2 aria-hidden className="h-5 w-5 text-fg-muted" />}
                      title={<Link to={`/platform/schools/${a.schoolId}`}>{a.name}</Link>}
                      subtitle={a.reason}
                      trailing={<StatusChip tone={a.tone}>{a.tone === "danger" ? "Act now" : "Check"}</StatusChip>}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState compact title="Nothing needs attention" />
            )
          }
        </AsyncContent>
      </Card>
    </div>
  );
}

const COLUMNS: DataTableColumn<SchoolRow>[] = [
  { key: "name", header: "School", sortValue: (r) => r.name, render: (r) => <span className="font-medium text-fg">{r.name}</span> },
  { key: "code", header: "Code", sortValue: (r) => r.code, render: (r) => <span className="font-mono text-xs">{r.code}</span> },
  { key: "status", header: "Status", render: (r) => <SchoolStatusChip status={r.status} /> },
  { key: "plan", header: "Plan", sortValue: (r) => r.planName, render: (r) => r.planName },
  { key: "students", header: "Students", align: "right", sortValue: (r) => r.students, render: (r) => formatNumber(r.students) },
  { key: "staff", header: "Staff", align: "right", sortValue: (r) => r.staff, render: (r) => formatNumber(r.staff), hideOnMobile: true },
  { key: "activity", header: "Last activity", sortValue: (r) => r.lastActivity ?? "", render: (r) => (r.lastActivity ? formatDate(r.lastActivity) : "—"), hideOnMobile: true },
];

export function PlatformSchoolsPage() {
  const query = usePlatformSchools();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const term = params.get("q")?.toLowerCase() ?? "";
  return (
    <div className="space-y-grid">
      <PageHeader
        title="Schools"
        description="Every school on the platform."
        actions={
          <Button asChild shape="pill" size="lg">
            <Link to="/platform/schools/new">
              <Plus aria-hidden />
              Create school
            </Link>
          </Button>
        }
      />
      <Card>
        <DataTable
          caption="Schools"
          columns={COLUMNS}
          rows={(query.data ?? []).filter((r) => !term || `${r.name} ${r.code} ${r.slug}`.toLowerCase().includes(term))}
          rowKey={(r) => r.id}
          loading={query.isPending}
          error={query.isError ? { message: query.error.message, onRetry: () => void query.refetch() } : undefined}
          rowActions={(r) => (
            <div className="flex items-center justify-end gap-2">
              <Button size="xs" variant="ghost" shape="pill" onClick={() => navigate(`/platform/schools/${r.id}`)}>
                View
              </Button>
              <SchoolActions school={r} />
            </div>
          )}
        />
      </Card>
    </div>
  );
}

export function PlatformSchoolPage() {
  const { id = "" } = useParams();
  const query = usePlatformSchool(id);
  const school = query.data;
  if (!query.isPending && !school) return <EmptyState icon={Building2} title="That school doesn't exist" />;
  if (!school) return <ListSkeleton />;
  const facts: [string, string][] = [
    ["Web address", school.address],
    ["School code", school.code],
    ["Plan", school.planName],
    ["Students", `${formatNumber(school.students)} of ${formatNumber(school.limits.students)}`],
    ["Staff", `${formatNumber(school.staff)} of ${formatNumber(school.limits.staff)}`],
    ["SMS per month", formatNumber(school.limits.smsPerMonth)],
    ["Time zone", school.timezone],
    ["Created", `${formatDate(school.createdAt)} by ${school.createdBy}`],
    ...(school.trialEndsAt ? [["Trial ends", formatDate(school.trialEndsAt)] as [string, string]] : []),
  ];
  return (
    <div className="space-y-grid">
      <PageHeader
        title={school.name}
        breadcrumbs={[{ label: "Schools", to: "/platform/schools" }, { label: school.name }]}
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <EditSchoolButton school={school} />
            <SchoolActions school={school} size="default" />
          </div>
        }
      />
      <Card title="Overview" icon={Building2} actions={<SchoolStatusChip status={school.status} />}>
        <dl className="mb-card-body grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-fg-muted">{label}</dt>
              <dd className="break-words text-sm font-medium text-fg">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <SchoolPeopleCard school={school} />
      <AdminAccountsCard school={school} />
      <Card title="Enabled modules">
        <ul className="mb-card-body flex flex-wrap gap-2">
          {MODULE_KEYS.map((m) => (
            <li key={m}>
              <StatusChip tone={school.enabledModules.includes(m) ? "success" : "neutral"}>
                {MODULE_LABEL[m]}
                {school.enabledModules.includes(m) ? "" : " · not included"}
              </StatusChip>
            </li>
          ))}
          {school.excludedFeatures.map((f) => (
            <li key={f}>
              <StatusChip tone="neutral">{FEATURE_LABEL[f]} · not included</StatusChip>
            </li>
          ))}
        </ul>
      </Card>
      <SchoolDangerZone school={school} />
    </div>
  );
}

const SOON: Record<string, string> = { billing: "Plans & Billing", templates: "Templates", support: "Support", settings: "Platform Settings", audit: "Audit" };

export function PlatformSoonPage() {
  const { page = "" } = useParams();
  const title = SOON[page];
  return (
    <div className="space-y-grid">
      <PageHeader title={title ?? "Page not found"} />
      <Card>
        <EmptyState icon={Construction} title={title ? "Coming in the next step" : "This page doesn't exist"} />
      </Card>
    </div>
  );
}
