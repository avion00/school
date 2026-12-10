import { useMemo } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer,
  Tooltip as RTooltip, XAxis, YAxis,
} from "recharts";

import { PremiumCard } from "@/components/ui/PremiumCard";
import {
  CATEGORY_OPTIONS, PRIORITY_OPTIONS, ROLE_OPTIONS, STATUS_OPTIONS,
} from "@/api/types/helpdesk";
import type { TicketStats } from "@/api/helpdesk";
import { formatDate } from "@/lib/format";

const PRIORITY_COLOR: Record<string, string> = { Low: "#94a3b8", Normal: "#2a78d6", High: "#eda100", Urgent: "#e34948" };
const STATUS_COLOR: Record<string, string> = {
  New: "#2a78d6", Open: "#0ea5e9", Assigned: "#6366f1", "In Progress": "#a855f7",
  "Waiting for User": "#eda100", "Waiting for Department": "#eda100", Escalated: "#e34948",
  Resolved: "#1baf7a", Closed: "#94a3b8", Reopened: "#eb6834",
};
const SERIES_BLUE = "#2a78d6";

function ChartTip({ active, label, payload }: { active?: boolean; label?: string; payload?: { value: number; payload: { fill?: string } }[] }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="font-semibold">{label}</p>
      <p className="text-muted-foreground">{payload[0].value} ticket{payload[0].value === 1 ? "" : "s"}</p>
    </div>
  );
}

function HorizontalBarCard({
  title, data,
}: {
  title: string;
  data: { name: string; value: number; fill: string }[];
}) {
  const height = Math.max(140, data.length * 28);
  return (
    <PremiumCard className="p-4">
      <p className="mb-2 text-[0.8125rem] font-semibold text-foreground">{title}</p>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16, top: 0, bottom: 0 }} barCategoryGap="22%">
            <CartesianGrid horizontal={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
            <XAxis type="number" hide />
            <YAxis
              type="category" dataKey="name" tickLine={false} axisLine={false}
              width={110} tick={{ fontSize: "0.6875rem" }} stroke="hsl(var(--muted-foreground))"
            />
            <RTooltip cursor={{ fill: "hsl(var(--muted))" }} content={<ChartTip />} />
            <Bar animationDuration={700} dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={14}>
              {data.map((d) => <Cell key={d.name} fill={d.fill} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </PremiumCard>
  );
}

function TrendCard({ title, data, dataKey, formatValue }: {
  title: string; data: { day: string; value: number }[]; dataKey: string; formatValue: (v: number) => string;
}) {
  return (
    <PremiumCard className="p-4">
      <p className="mb-2 text-[0.8125rem] font-semibold text-foreground">{title}</p>
      <div className="h-44">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ left: -20, right: 8, top: 4, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
            <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: "0.6875rem" }} stroke="hsl(var(--muted-foreground))" />
            <YAxis tickLine={false} axisLine={false} tick={{ fontSize: "0.6875rem" }} stroke="hsl(var(--muted-foreground))" width={40} />
            <RTooltip
              cursor={{ stroke: "hsl(var(--muted-foreground))", strokeDasharray: "3 3" }}
              content={({ active, label, payload }) =>
                active && payload?.length ? (
                  <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
                    <p className="font-semibold">{label}</p>
                    <p className="text-muted-foreground">{formatValue(payload[0].value as number)}</p>
                  </div>
                ) : null
              }
            />
            <Line animationDuration={700} type="monotone" dataKey={dataKey} stroke={SERIES_BLUE} strokeWidth={2} dot={{ r: 3, fill: SERIES_BLUE }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </PremiumCard>
  );
}

export function SupportAnalytics({ stats }: { stats: TicketStats }) {
  const byCategory = useMemo(() =>
    CATEGORY_OPTIONS
      .map((c) => ({ name: c, value: stats.byCategory[c]?.total ?? 0, fill: SERIES_BLUE }))
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value),
  [stats]);

  const byPriority = useMemo(() =>
    PRIORITY_OPTIONS.map((p) => ({ name: p, value: stats.byPriority[p] ?? 0, fill: PRIORITY_COLOR[p] })),
  [stats]);

  const byStatus = useMemo(() =>
    STATUS_OPTIONS
      .map((s) => ({ name: s, value: stats.byStatus[s] ?? 0, fill: STATUS_COLOR[s] }))
      .filter((d) => d.value > 0),
  [stats]);

  const byRole = useMemo(() =>
    ROLE_OPTIONS
      .map((r) => ({ name: r, value: stats.byRole[r] ?? 0, fill: SERIES_BLUE }))
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value),
  [stats]);

  const trendDays = useMemo(() => stats.trend.map((t) => ({
    day: formatDate(`${t.date}T00:00:00`, { style: "dayMonth" }),
    resolved: t.resolved,
    responseHours: t.avgHours ?? 0,
  })), [stats]);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <HorizontalBarCard title="Tickets by Category" data={byCategory} />
        <HorizontalBarCard title="Tickets by Requester Role" data={byRole} />
        <HorizontalBarCard title="Tickets by Priority" data={byPriority} />
        <HorizontalBarCard title="Tickets by Status" data={byStatus} />
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <TrendCard title="Resolution Trend — last 14 days" data={trendDays.map((d) => ({ day: d.day, value: d.resolved }))} dataKey="value"
          formatValue={(v) => `${v} resolved`} />
        <TrendCard title="Response Time Trend — last 14 days" data={trendDays.map((d) => ({ day: d.day, value: d.responseHours }))} dataKey="value"
          formatValue={(v) => `${v}h avg. first response`} />
      </div>
    </div>
  );
}
