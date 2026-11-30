import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Download, GitCompareArrows } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { OverviewBlockCard } from "@/components/reports/OverviewBlocks";
import { ReportPrintSheet } from "@/components/reports/ReportDocument";
import { ReportsPage } from "@/components/reports/ReportsPage";
import { formatValue } from "@/components/reports/meta";
import { RingChart } from "@/components/charts/RingChart";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InfoPopover } from "@/components/ui/InfoPopover";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ChartSkeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { Switch } from "@/components/ui/switch";
import { useBuildPack, useOverview, useReportReference } from "@/hooks/reports/useReports";
import { useSchoolDocumentProfile } from "@/hooks/useSchoolDocumentProfile";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { usePrint } from "@/hooks/usePrint";
import { useUrlState } from "@/hooks/useUrlState";
import { useAuth } from "@/lib/auth";
import { formatCount } from "@/lib/format";
import { panelSwap } from "@/lib/motion";
import { previousTerm, TERMS, termOf } from "@/lib/reports/periods";
import { cn } from "@/lib/utils";
import type { OverviewData, OverviewKpi, OverviewTab, ReportResult, TermId } from "@/types/reports";

const TABS: { value: OverviewTab; label: string; permissions: string[] }[] = [
  { value: "overview", label: "Overview", permissions: ["superuser"] },
  { value: "students", label: "Students", permissions: ["student.view.all", "attendance.report"] },
  { value: "academics", label: "Academics", permissions: ["superuser", "student.view.all"] },
  { value: "fees", label: "Fees", permissions: ["fee.view"] },
  { value: "staff", label: "Staff", permissions: ["superuser"] },
];

const WIDE = "xl:grid-cols-dash-3-2";

function KpiValue({ kpi, highlighted }: { kpi: OverviewKpi; highlighted: boolean }) {
  const format = (v: number) =>
    kpi.of !== undefined ? `${formatCount(v)} / ${formatCount(kpi.of)}` : kpi.format === "gpa" ? v.toFixed(2) : kpi.format === "money" ? formatValue(v, "money") : formatValue(v, kpi.format === "percent" ? "percent" : "number");
  // Two cards share a phone's width: the number is the link, so the ↗ and the ring step aside.
  const phone = useMediaQuery("(max-width: 639px)");
  return (
    <KpiCard
      className="[&_h3]:text-sm sm:[&_h3]:text-lg"
      highlighted={highlighted}
      label={kpi.label}
      value={kpi.value}
      format={format}
      valueTo={kpi.to}
      valueSize={phone ? (kpi.format === "money" ? "md" : "lg") : kpi.format === "money" ? "lg" : "kpi"}
      wrapLabel
      info={
        <InfoPopover label={kpi.label} inverse={highlighted}>
          {kpi.explain}
        </InfoPopover>
      }
      arrow={phone ? undefined : { label: `Open the records behind ${kpi.label}`, to: kpi.to }}
      aside={kpi.of !== undefined && !phone ? <RingChart value={kpi.of ? (kpi.value / kpi.of) * 100 : 0} label={`${kpi.label}: ${kpi.value} of ${kpi.of}`} size="sm" tone={highlighted ? "inverse" : "brand"} /> : undefined}
      trend={kpi.delta ? { value: kpi.delta.label, direction: kpi.delta.direction, suffix: kpi.delta.suffix, positive: kpi.delta.good ? kpi.delta.direction : kpi.delta.direction === "up" ? "down" : "up" } : undefined}
      footer={
        kpi.action ? (
          <Button asChild variant="soft" size="xs" shape="pill">
            <Link to={kpi.action.to}>{kpi.action.label}</Link>
          </Button>
        ) : undefined
      }
    />
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-grid">
      <div className="grid grid-cols-2 gap-grid xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <KpiCardSkeleton key={i} />
        ))}
      </div>
      {[0, 1].map((row) => (
        <div key={row} className={cn("grid grid-cols-1 gap-grid", WIDE)}>
          <Card className="p-card">
            <ChartSkeleton height="h-64" />
          </Card>
          <Card className="p-card">
            <ChartSkeleton height="h-64" />
          </Card>
        </div>
      ))}
    </div>
  );
}

function Content({ data }: { data: OverviewData }) {
  return (
    <Stagger className="space-y-grid">
      <div className={cn("grid grid-cols-2 gap-grid", data.kpis.length > 4 ? "xl:grid-cols-3 2xl:grid-cols-5" : "xl:grid-cols-4")}>
        {data.kpis.map((kpi, i) => (
          <StaggerItem key={kpi.id}>
            <KpiValue kpi={kpi} highlighted={i === 0} />
          </StaggerItem>
        ))}
      </div>
      {data.rows.map(([left, right], i) => (
        // People tiles share a row evenly; the other rows lead with the wide card.
        <div key={`${left.kind}-${i}`} className={cn("grid grid-cols-1 gap-grid", left.kind === "people" ? "xl:grid-cols-2" : WIDE)}>
          <StaggerItem>
            <OverviewBlockCard block={left} />
          </StaggerItem>
          <StaggerItem>
            <OverviewBlockCard block={right} />
          </StaggerItem>
        </div>
      ))}
    </Stagger>
  );
}

/** /reports: the school's key numbers, one shared layout for the five tabs. */
export function ReportsOverviewPage() {
  const [url, setUrl] = useUrlState({ tab: "overview", term: "t2", compare: "on", class: "all", department: "all" });
  const { hasPermission } = useAuth();
  const tabs = TABS.filter((t) => t.permissions.some(hasPermission));
  const tab = tabs.some((t) => t.value === url.tab) ? (url.tab as OverviewTab) : (tabs[0]?.value ?? "overview");
  const term = TERMS.some((t) => t.id === url.term) ? (url.term as TermId) : "t2";
  const compare = url.compare !== "off";
  const reference = useReportReference();
  const classId = reference.data?.classes.some((c) => c.value === url.class) ? url.class : "all";
  const department = reference.data?.departments.some((c) => c.value === url.department) ? url.department : "all";
  const query = useOverview({ tab, term, compare, classId: reference.data ? classId : url.class, department: reference.data ? department : url.department });
  const profile = useSchoolDocumentProfile();
  const pack = useBuildPack();
  const { printing, print } = usePrint();
  const [packResults, setPackResults] = useState<ReportResult[]>([]);

  const previous = previousTerm(term);
  const session = reference.data?.session ?? "";

  const downloadPack = () =>
    pack.mutate(undefined, {
      onSuccess: (results) => {
        setPackResults(results);
        print();
        toast.success("Monthly pack ready.", { description: "Choose “Save as PDF” in the print window." });
      },
    });

  return (
    <ReportsPage
      crumbs={[{ label: TABS.find((t) => t.value === tab)!.label }]}
      title="Reports & Analytics"
      description="Key numbers for this term. Choose any number to see the students or records behind it."
      actions={
        <>
          <PremiumSelect size="pill" aria-label="Term" value={term} onChange={(v) => setUrl({ term: v })} options={TERMS.map((t) => ({ value: t.id, label: `${t.label} · ${session}` }))} />
          {tab === "staff" ? (
            <PremiumSelect size="pill" aria-label="Department" value={department} onChange={(v) => setUrl({ department: v })} options={[{ value: "all", label: "All departments" }, ...(reference.data?.departments ?? [])]} />
          ) : (
            <PremiumSelect size="pill" aria-label="Class" value={classId} onChange={(v) => setUrl({ class: v })} options={[{ value: "all", label: "Whole school" }, ...(reference.data?.classes ?? [])]} />
          )}
          <label className={cn("flex items-center gap-2 rounded-pill border border-border bg-surface px-3 py-1.5 text-sm text-fg", !previous && "opacity-60")}>
            <GitCompareArrows className="h-4 w-4 text-fg-muted" aria-hidden />
            {previous ? `Compare with ${termOf(previous).label}` : "Compare with last session"}
            <Switch checked={compare} onCheckedChange={(on) => setUrl({ compare: on ? "on" : "off" })} />
          </label>
          <Button shape="pill" size="lg" onClick={downloadPack} loading={pack.isPending} disabled={!hasPermission("superuser")}>
            <Download aria-hidden /> Download Monthly Pack
          </Button>
        </>
      }
    >
      <div className="max-w-full overflow-x-auto pb-1">
        <SegmentedControl ariaLabel="Report area" variant="pills" value={tab} onChange={(v) => setUrl({ tab: v })} options={tabs.map(({ value, label }) => ({ value, label }))} />
      </div>
      <AsyncContent query={query} skeleton={<OverviewSkeleton />} empty={{ title: "No figures to show yet" }}>
        {(data) => (
          // The earlier tab stays until the new figures arrive, then the two cross-fade.
          <AnimatePresence initial={false} mode="popLayout">
            <motion.div key={data.tab} variants={panelSwap} initial="hidden" animate="show" exit="exit">
              <Content data={data} />
            </motion.div>
          </AnimatePresence>
        )}
      </AsyncContent>
      {printing && profile.data && packResults.length > 0 && <ReportPrintSheet results={packResults} profile={profile.data} />}
    </ReportsPage>
  );
}
