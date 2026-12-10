/**
 * The cards of the Overview tabs: one component per block kind, all built from
 * the shared Card, chart, matrix and table components.
 */
import { memo, useMemo, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowDown, ArrowRight, Check, CircleDashed, FileText, Megaphone, Minus, Send, Star, TrendingDown, Trophy, BarChart3, Grid3x3, Users, type LucideIcon } from "lucide-react";
import { toast } from "sonner";

import { AreaTrendChart } from "@/components/charts/AreaTrendChart";
import { BarChart } from "@/components/charts/BarChart";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { Sparkline } from "@/components/charts/Sparkline";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconTile } from "@/components/ui/IconTile";
import { InfoPopover } from "@/components/ui/InfoPopover";
import { StatusChip, TrendChip } from "@/components/ui/StatusChip";
import { StatusMatrix, type MatrixStatusDef } from "@/components/ui/StatusMatrix";
import { cn } from "@/lib/utils";
import type { AttentionBlock, BarsBlock, MatrixBlock, MatrixCell, OverviewBlock, PeopleBlock, ReportsBlock, TableBlock, TrendBlock } from "@/types/reports";

import { AREA, formatCell, formatValue, isNumericColumn, lastRun, REPORT_ICON } from "./meta";

/* ── Card frame ───────────────────────────────────────────────────────── */

function BlockCard({ block, icon, actions, children }: { block: OverviewBlock; icon: LucideIcon; actions?: ReactNode; children: ReactNode }) {
  return (
    <Card
      as="section"
      className="h-full"
      icon={icon}
      iconStyle="tile"
      wrapHeader
      title={
        <span className="flex items-center gap-1.5">
          {block.title}
          <InfoPopover label={block.title}>{block.explain}</InfoPopover>
        </span>
      }
      actions={actions}
    >
      {children}
    </Card>
  );
}

const ViewAll = ({ to, label }: { to: string; label: string }) => (
  <Button asChild variant="ghost" size="sm" shape="pill">
    <Link to={to}>
      {label} <ArrowRight aria-hidden />
    </Link>
  </Button>
);

const Nothing = ({ title }: { title: string }) => <EmptyState compact title={title} icon={CircleDashed} />;

/* ── Trend ────────────────────────────────────────────────────────────── */

const TrendCard = memo(function TrendCard({ block }: { block: TrendBlock }) {
  const { data, series } = useMemo(() => {
    const current = block.series.filter((s) => !s.previous);
    // A dashed line takes the colour of the current series in the same position.
    let n = 0;
    return {
      data: block.points.map((p) => ({ label: p.label, ...p.values })) as Record<string, string | number>[],
      series: block.series.map((s) => (s.previous ? { key: s.key, label: s.label, dashed: Math.min(n++, current.length - 1) } : { key: s.key, label: s.label })),
    };
  }, [block]);
  const format = (v: number) => formatValue(v, block.unit, true);
  return (
    <BlockCard block={block} icon={BarChart3}>
      {block.points.length ? (
        <>
          <AreaTrendChart title={block.title} data={data} xKey="label" series={series} formatValue={format} height={240} yDomain={block.unit === "percent" ? [0, 100] : undefined} yTicks={block.unit === "percent" ? [0, 25, 50, 75, 100] : undefined} dots={block.points.length <= 8} />
          <table className="sr-only">
            <caption>{block.title}</caption>
            <thead>
              <tr>
                <th>Period</th>
                {block.series.map((s) => (
                  <th key={s.key}>{s.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.points.map((p) => (
                <tr key={p.label}>
                  <th scope="row">{p.label}</th>
                  {block.series.map((s) => (
                    <td key={s.key}>{p.values[s.key] === null || p.values[s.key] === undefined ? "No data" : format(p.values[s.key] as number)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <Nothing title="No figures for this period yet" />
      )}
    </BlockCard>
  );
});

/* ── Bars ─────────────────────────────────────────────────────────────── */

const GRADE_FILL: Record<string, string> = {
  "grade-a-plus": "fill-grade-a-plus",
  "grade-a": "fill-grade-a",
  "grade-b-plus": "fill-grade-b-plus",
  "grade-b": "fill-grade-b",
  "grade-c-plus": "fill-grade-c-plus",
  "grade-c": "fill-grade-c",
  "grade-d": "fill-grade-d",
  "grade-ng": "fill-grade-ng",
};

const BarsCard = memo(function BarsCard({ block }: { block: BarsBlock }) {
  const navigate = useNavigate();
  const open = (i: number) => navigate(block.items[i].to);
  const format = (v: number) => formatValue(v, block.unit, true);
  const grouped = useMemo(() => block.items.map((i) => ({ label: i.label, current: i.value, previous: i.previous ?? 0 })), [block]);
  const columns = useMemo(
    () => block.items.map((i) => ({ label: i.label, value: i.value, fillClassName: i.tone ? GRADE_FILL[i.tone] : undefined })),
    [block],
  );
  const flagged = block.items.findIndex((i) => i.flag);
  return (
    <BlockCard block={block} icon={block.style === "single" ? Trophy : BarChart3} actions={block.viewAll && <ViewAll {...block.viewAll} />}>
      <div className="overflow-x-auto">
        <div className={cn(block.items.length > 6 && "min-w-[28rem] sm:min-w-0")}>
          {!block.items.length ? (
            <Nothing title="No figures yet" />
          ) : block.style === "grouped" ? (
            <>
              <BarChart
                title={block.title}
                data={grouped}
                xKey="label"
                series={[
                  { key: "current", label: block.currentLabel ?? "This period" },
                  { key: "previous", label: block.previousLabel ?? "Earlier", ghost: true },
                ]}
                formatValue={format}
                valueLabels={grouped.length <= 8}
                badge={flagged >= 0 ? { index: flagged, label: block.items[flagged].flag! } : undefined}
                cellClassName={(row, key) => (key === "current" && block.items.some((i) => i.label === row.label && i.tone === "warning") ? "fill-warning" : undefined)}
                onSelect={open}
                height={230}
              />
              <ul className="sr-only">
                {block.items.map((i) => (
                  <li key={i.id}>
                    <Link to={i.to}>
                      {i.label}: {format(i.value)}
                      {i.previous !== undefined && `, ${block.previousLabel ?? "earlier"} ${format(i.previous)}`}
                      {i.flag && ` (${i.flag})`}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <ColumnChart title={block.title} data={columns} formatValue={format} valueLabels onSelect={open} height={200} max={block.unit === "percent" ? 100 : undefined} defaultActive={-1} />
          )}
        </div>
      </div>
    </BlockCard>
  );
});

/* ── Needs attention ──────────────────────────────────────────────────── */

/** Rows of things to act on, each with a count chip and a link (also used by Parents). */
export function AttentionCard({ block }: { block: AttentionBlock }) {
  return (
    <BlockCard block={block} icon={Megaphone}>
      {block.items.length ? (
        <ul className="divide-y divide-border">
          {block.items.map((item) => (
            <li key={item.id}>
              <Link to={item.to} className="group flex items-center gap-3 rounded-control py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                <IconTile icon={REPORT_ICON[item.icon]} tone={item.tone} />
                <span className="min-w-0 flex-1 text-sm text-fg">{item.text}</span>
                <StatusChip tone={item.chipTone} size="md" className="tabular">
                  {item.chip}
                </StatusChip>
                <span className="hidden items-center gap-1 text-sm font-medium text-primary sm:flex">
                  View <ArrowRight className="h-4 w-4 transition-transform duration-fast group-hover:translate-x-0.5" aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState compact title="Nothing needs attention" icon={Check} />
      )}
    </BlockCard>
  );
}

/* ── Class × subject / month / weekday ────────────────────────────────── */

const BANDS: Record<MatrixCell["band"], MatrixStatusDef> = {
  good: { label: "On track", className: "bg-success-soft text-success", icon: Check },
  watch: { label: "Watch", className: "bg-warning-soft text-warning", icon: Minus },
  low: { label: "Low", className: "bg-danger-soft text-danger", icon: ArrowDown },
  none: { label: "No data", className: "bg-surface-muted text-fg-muted", icon: CircleDashed },
};

const MatrixCard = memo(function MatrixCard({ block }: { block: MatrixBlock }) {
  const navigate = useNavigate();
  const cells = useMemo(() => new Map(block.rows.map((r) => [r.id, r.cells])), [block]);
  const cell = (row: string, col: string) => cells.get(row)?.[col];
  const statuses = useMemo(
    () => (block.bandLabels ? (Object.fromEntries(Object.entries(BANDS).map(([k, v]) => [k, { ...v, label: block.bandLabels![k as MatrixCell["band"]] }])) as typeof BANDS) : BANDS),
    [block],
  );
  return (
    <BlockCard block={block} icon={Grid3x3}>
      {block.rows.length && block.columns.length ? (
        <StatusMatrix
          caption={block.title}
          rowHeader={block.rowHeader}
          rows={block.rows}
          columns={block.columns}
          statuses={statuses}
          statusOf={(r, c) => cell(r, c)?.band ?? "none"}
          labelOf={(r, c) => cell(r, c)?.display ?? "—"}
          tooltipOf={(r, c) => cell(r, c)?.tooltip ?? ""}
          onSelect={(r, c) => {
            const to = cell(r, c)?.to;
            if (to) navigate(to);
          }}
          density="compact"
          maxHeight="max-h-80"
          legend
        />
      ) : (
        <Nothing title="No figures for this period yet" />
      )}
    </BlockCard>
  );
});

/* ── Table ────────────────────────────────────────────────────────────── */

function TableCard({ block }: { block: TableBlock }) {
  const navigate = useNavigate();
  type Row = TableBlock["rows"][number];
  const columns: DataTableColumn<Row>[] = block.columns.map((c, i) => ({
    key: c.key,
    header: c.label,
    align: isNumericColumn(c.type) ? "right" : "left",
    card: i === 0 ? "title" : undefined,
    sortValue: (r) => r.cells[c.key] ?? "",
    render: (r) => {
      if (i === 0) {
        return (
          <span className="flex items-center gap-2 font-medium text-fg">
            {r.photoUrl !== undefined && <PersonAvatar name={String(r.cells[c.key])} src={r.photoUrl} size="xs" />}
            {r.cells[c.key]}
          </span>
        );
      }
      if (c.key === "change" && typeof r.cells[c.key] === "number") {
        const v = r.cells[c.key] as number;
        return <TrendChip value={`${v > 0 ? "+" : ""}${v}%`} direction={v < 0 ? "down" : "up"} />;
      }
      return <span className="tabular">{formatCell(r.cells[c.key], c.type)}</span>;
    },
  }));
  if (block.rows.some((r) => r.trend)) {
    columns.push({ key: "trend", header: "Trend", hideOnMobile: true, render: (r) => (r.trend ? <Sparkline data={r.trend} label={`${r.cells[block.columns[0].key]} trend`} className="h-7 w-20" /> : null) });
  }
  return (
    <BlockCard block={block} icon={Users} actions={block.viewAll && <ViewAll {...block.viewAll} />}>
      {block.note && <p className="mb-2 text-xs text-fg-muted">{block.note}</p>}
      {block.rows.length ? (
        <DataTable empty={{ title: "No figures for this period", description: "Choose another period or scope." }} caption={block.title} density="tight" cardsOnPhone columns={columns} rows={block.rows} rowKey={(r) => r.id} onRowClick={(r) => r.to && navigate(r.to)} />
      ) : (
        <Nothing title="Nobody to show" />
      )}
    </BlockCard>
  );
}

/* ── Most used reports ────────────────────────────────────────────────── */

function ReportsCard({ block }: { block: ReportsBlock }) {
  return (
    <BlockCard block={block} icon={FileText}>
      <ul className="divide-y divide-border">
        {block.items.map((r) => {
          const Icon = REPORT_ICON[r.icon];
          return (
            <li key={r.id} className="flex items-center gap-3 py-2.5">
              <IconTile icon={Icon} className={AREA[r.area].tile} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-fg">{r.name}</p>
                <p className="text-xs text-fg-muted">{lastRun(r.lastRunAt)}</p>
              </div>
              <Button asChild variant="outline-primary" size="sm" shape="pill">
                <Link to={r.to} aria-label={`Run ${r.name}`}>
                  Run
                </Link>
              </Button>
            </li>
          );
        })}
      </ul>
    </BlockCard>
  );
}

/* ── People tiles ─────────────────────────────────────────────────────── */

function PeopleCard({ block }: { block: PeopleBlock }) {
  const good = block.tone === "good";
  return (
    <BlockCard
      block={block}
      icon={good ? Star : TrendingDown}
      actions={
        <>
          {block.action && (
            <Button variant="outline-primary" size="sm" shape="pill" onClick={() => toast.success(block.action!.message)}>
              <Send aria-hidden /> {block.action.label}
            </Button>
          )}
          {block.viewAll && <ViewAll {...block.viewAll} />}
        </>
      }
    >
      {block.items.length ? (
        <ul className="grid gap-3 sm:grid-cols-3">
          {block.items.map((p) => (
            <li key={p.id}>
              <Link to={p.to} className="flex h-full items-start gap-2.5 rounded-tile border border-border/60 p-3 transition-transform duration-fast hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 active:scale-[0.99]">
                <PersonAvatar name={p.name} src={p.photoUrl} size="md" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-fg">{p.name}</span>
                  <span className="block truncate text-xs text-fg-muted">{p.subtitle}</span>
                  <StatusChip tone={good ? "success" : "danger"} size="md" className={cn("mt-2 tabular")}>
                    {p.value}
                  </StatusChip>
                  <span className="mt-1 block truncate text-xs text-fg-muted">{p.caption}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Nothing title="Nobody to show" />
      )}
    </BlockCard>
  );
}

export function OverviewBlockCard({ block }: { block: OverviewBlock }) {
  switch (block.kind) {
    case "trend":
      return <TrendCard block={block} />;
    case "bars":
      return <BarsCard block={block} />;
    case "attention":
      return <AttentionCard block={block} />;
    case "matrix":
      return <MatrixCard block={block} />;
    case "table":
      return <TableCard block={block} />;
    case "reports":
      return <ReportsCard block={block} />;
    case "people":
      return <PeopleCard block={block} />;
  }
}
