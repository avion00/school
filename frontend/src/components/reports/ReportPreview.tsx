import { motion } from "framer-motion";
import { CalendarDays, Trophy, TriangleAlert, UsersRound, type LucideIcon } from "lucide-react";

import { pctTone } from "@/components/attendance/meta";
import { PillBarChart } from "@/components/charts/ColumnChart";
import { Sparkline } from "@/components/charts/Sparkline";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { fadeIn } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { ReportPreviewData, ReportRow } from "@/types/attendance";

function Stat({ icon: Icon, label, value, hint, tone }: { icon: LucideIcon; label: string; value: string; hint?: string; tone: string }) {
  return (
    <div className="flex min-w-[9rem] flex-1 items-start gap-3 border-border sm:border-l sm:pl-4 sm:first:border-l-0 sm:first:pl-0">
      <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", tone)} aria-hidden />
      <div>
        <p className="text-xs text-fg-muted">{label}</p>
        <p className="text-xl font-semibold tabular text-fg">{value}</p>
        {hint && <p className="text-xs text-fg-muted">{hint}</p>}
      </div>
    </div>
  );
}

/**
 * What a report will contain: title, headline stats, a bar per class (the
 * lowest one in amber) and the table with weekly trend lines. Fades in when
 * the data changes.
 */
export function ReportPreview({ data }: { data: ReportPreviewData }) {
  const columns: DataTableColumn<ReportRow>[] = [
    { key: "label", header: data.rowHeader, sortValue: (r) => r.label, render: (r) => <span className="font-medium text-fg">{r.label}</span> },
    { key: "students", header: data.config.type === "late-comers" ? "Late days" : "Students", align: "right", hideOnMobile: true, render: (r) => <span className="tabular">{r.students}</span> },
    { key: "present", header: "Present Days", align: "right", sortValue: (r) => r.presentDays, render: (r) => <span className="tabular">{r.presentDays}</span> },
    { key: "absent", header: "Absent Days", align: "right", sortValue: (r) => r.absentDays, render: (r) => <span className="tabular">{r.absentDays}</span> },
    { key: "pct", header: "%", align: "right", sortValue: (r) => r.pct, render: (r) => <span className="font-medium tabular">{r.pct}%</span> },
    {
      key: "trend",
      header: "Trend",
      hideOnMobile: true,
      render: (r) => (r.trend.length > 1 ? <Sparkline data={r.trend} tone={pctTone(r.pct)} label={`${r.label} weekly trend`} className="h-6 w-20" /> : <span className="text-fg-muted">—</span>),
    },
  ];
  const lowest = data.bars.length ? data.bars.reduce((a, b) => (b.pct < a.pct ? b : a)) : null;
  return (
    <motion.div key={JSON.stringify(data.config)} variants={fadeIn} initial="hidden" animate="show" className="space-y-5">
      <h3 className="text-lg font-semibold text-fg">{data.title}</h3>
      <div className="flex flex-wrap gap-4">
        <Stat icon={CalendarDays} label="Working Days" value={String(data.workingDays)} tone="text-primary" />
        <Stat icon={UsersRound} label="Avg Attendance" value={`${data.avgPct}%`} tone="text-primary" />
        {data.best && <Stat icon={Trophy} label={data.rowHeader === "Class" ? "Best Class" : "Highest"} value={data.best.label} hint={`${data.best.pct}%`} tone="text-attendance-late" />}
        {data.lowest && <Stat icon={TriangleAlert} label={data.rowHeader === "Class" ? "Lowest Class" : "Lowest"} value={data.lowest.label} hint={`${data.lowest.pct}%`} tone="text-attendance-absent" />}
      </div>
      {data.bars.length > 0 && (
        <PillBarChart
          title={`${data.title}: attendance by class (percent)`}
          data={data.bars.map((b) => ({ label: b.label, value: b.pct }))}
          max={100}
          yTicks={[0, 25, 50, 75, 100]}
          formatTick={(v) => `${v}%`}
          valueLabels={data.bars.length <= 12}
          formatValue={(v) => `${Math.round(v)}%`}
          tone={(d) => (lowest && d.label === lowest.label ? "warning" : "primary")}
          defaultActive={-1}
          height={170}
        />
      )}
      <DataTable
        columns={columns}
        hiddenColumns={data.rowHeader === "Student" && data.config.type !== "late-comers" ? ["students"] : []}
        rows={data.rows}
        rowKey={(r) => r.label}
        pageSize={8} density="compact" minWidth="min-w-[30rem]" empty={{ title: "Nothing to report for these choices" }} caption={data.title} />
    </motion.div>
  );
}
