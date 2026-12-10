import { useEffect, type CSSProperties } from "react";
import { GraduationCap, LayoutDashboard, Sparkles, Users, Wallet } from "lucide-react";

import { PillBarChart } from "@/components/charts/ColumnChart";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/DataTable";
import { KpiCard } from "@/components/ui/KpiCard";
import { StatusChip } from "@/components/ui/StatusChip";
import { useFormat } from "@/hooks/useFormat";
import { cn } from "@/lib/utils";
import { resolveMode } from "@/theme/applyTheme";
import { buildAiPalette, buildPalette, buildStatusPalette, STATUS_NAMES } from "@/theme/color";
import { fontPreset, type ThemeSettings } from "@/theme/presets";

const BARS = [
  { label: "S", value: 88 },
  { label: "M", value: 93 },
  { label: "T", value: 96 },
  { label: "W", value: 91 },
  { label: "T", value: 94 },
  { label: "F", value: 86 },
];

const ROWS = [
  { id: "1", name: "Aarav Thapa", status: "Paid", due: 0 },
  { id: "2", name: "प्रिशा कार्की", status: "Due", due: 650_000 },
];

/**
 * A miniature dashboard drawn with a theme that isn't saved yet: the draft's
 * CSS variables are scoped to this box, so the rest of the app is untouched.
 */
export function ThemePreview({ theme, schoolName }: { theme: ThemeSettings; schoolName: string }) {
  const format = useFormat();
  const mode = resolveMode(theme.mode);
  const font = fontPreset(theme.fontFamily);
  useEffect(() => void font.load?.(), [font]);
  const status = STATUS_NAMES.reduce<Record<string, string>>((all, name) => {
    const hex = theme.statusColors[name];
    return hex ? { ...all, ...buildStatusPalette(name, hex, mode) } : all;
  }, {});
  const current = typeof document === "undefined" ? 16 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const style = {
    ...buildPalette(theme.primaryColor, mode),
    ...buildAiPalette(theme.aiColor, mode),
    ...status,
    "--font-family": font.stack,
    // Aliases declared on :root are re-pointed so borders follow the preview.
    "--border": "var(--color-border)",
    fontFamily: font.stack,
    zoom: theme.fontSizeBase / current,
  } as CSSProperties;

  return (
    <div
      // Not interactive: it only shows what the theme looks like.
      {...{ inert: "" }}
      style={style}
      className={cn("theme-transition overflow-hidden rounded-card border border-border bg-shell text-fg", mode, `corners-${theme.corners}`, theme.density === "compact" ? "density-compact" : "density-comfortable")}
    >
      <div className="grid grid-cols-[3.5rem_minmax(0,1fr)]">
        <div className="flex flex-col items-center gap-3 border-r border-border bg-surface py-4">
          <GraduationCap className="h-6 w-6 text-primary" />
          {[LayoutDashboard, Users, Wallet].map((Icon, i) => (
            <span key={i} className={cn("flex h-9 w-9 items-center justify-center rounded-tile", i === 0 ? "bg-primary-soft text-primary" : "text-fg-muted")}>
              <Icon className="h-4 w-4" />
            </span>
          ))}
        </div>
        <div className="space-y-grid p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="truncate text-title font-semibold">{schoolName}</p>
            <div className="flex gap-2">
              <Button size="xs" shape="pill" tabIndex={-1}>
                Add Student
              </Button>
              <Button size="xs" shape="pill" variant="ai" tabIndex={-1}>
                <Sparkles aria-hidden />
                Ask AI
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-grid">
            <KpiCard highlighted label="Students" value={1245} format={format.number} />
            <KpiCard label="Fees due" value={format.money(48_500_000, { compact: true })} />
          </div>
          <Card className="p-card">
            <PillBarChart data={BARS} title="Attendance this week" max={100} height={110} formatValue={(v) => format.percent(v)} />
          </Card>
          <Card className="p-card">
            <DataTable
              empty={{ title: "No sample rows", description: "The preview shows sample fees here." }} caption="Sample fees"
              density="compact"
              minWidth="min-w-0"
              rows={ROWS}
              rowKey={(r) => r.id}
              columns={[
                { key: "name", header: "Student", render: (r) => r.name },
                { key: "due", header: "Due", render: (r) => format.money(r.due) },
                { key: "status", header: "Status", render: (r) => <StatusChip tone={r.status === "Paid" ? "success" : "warning"}>{r.status}</StatusChip> },
              ]}
            />
          </Card>
        </div>
      </div>
    </div>
  );
}
