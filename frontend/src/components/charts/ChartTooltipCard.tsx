import { formatNumber } from "@/lib/format";
interface PayloadItem {
  dataKey?: string | number;
  name?: string;
  value?: number | string;
  color?: string;
}

/**
 * HTML tooltip for Recharts (`<Tooltip content={<ChartTooltipCard …/>} />`).
 * One readout lists every series at that X: value first, label after, a
 * colored swatch carrying identity. Text stays in text tokens.
 */
export function ChartTooltipCard({
  active,
  label,
  payload,
  formatValue = (v) => formatNumber(v),
}: {
  active?: boolean;
  label?: string | number;
  payload?: PayloadItem[];
  formatValue?: (v: number) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="t-tooltip min-w-[8rem] rounded-control border border-border bg-surface px-3 py-2 shadow-pop">
      {label !== undefined && <p className="mb-1 text-xs text-fg-muted">{label}</p>}
      <ul className="space-y-1">
        {payload.map((p, i) => (
          <li key={String(p.dataKey ?? i)} className="flex items-center gap-2 text-body">
            <span aria-hidden className="h-2 w-2 shrink-0 rounded-pill" style={{ background: p.color }} />
            <span className="font-semibold tabular text-fg">{typeof p.value === "number" ? formatValue(p.value) : p.value}</span>
            <span className="text-fg-muted">{p.name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
