import { Laptop } from "lucide-react";

import { PersonAvatar } from "@/components/ui/avatar";
import { DataTable, type DataTableColumn, type DataTablePagination } from "@/components/ui/DataTable";
import { StatusChip, type ChipTone } from "@/components/ui/StatusChip";
import { formatShortDateTime } from "@/lib/finance/calendar";
import type { AuditEntry } from "@/types/access";

/** The shared audit log as a table (Finance › Audit Log, Security › Activity Log). Newest first. */
export function AuditLogTable<A extends string>({
  rows,
  actionMeta,
  roleLabel,
  pagination,
  caption = "Audit log",
  compact,
}: {
  rows: AuditEntry<A>[];
  /** The chip for an entry's action. */
  actionMeta: (action: A) => { label: string; tone: ChipTone };
  roleLabel: (role: string) => string;
  pagination?: DataTablePagination;
  caption?: string;
  /** For a narrow card: the change sits under the item and the device under the time. */
  compact?: boolean;
}) {
  const change = (a: AuditEntry<A>) => (a.before || a.after ? `${a.before ? `${a.before} → ` : ""}${a.after ?? "—"}` : null);
  const columns: DataTableColumn<AuditEntry<A>>[] = [
    {
      key: "time",
      header: compact ? "Time · Device" : "Time",
      render: (a) => (
        <span className="block whitespace-nowrap text-xs">
          {formatShortDateTime(a.at)}
          {compact && (
            <span className="block text-fg-muted">
              {a.device.os}
              {a.device.ip !== "—" && ` · ${a.device.ip}`}
            </span>
          )}
        </span>
      ),
    },
    {
      key: "user",
      header: "User",
      render: (a) => (
        <span className="flex items-center gap-2.5">
          {!compact && <PersonAvatar name={a.actor.name} size="sm" />}
          <span className="min-w-0">
            <span className="block font-medium text-fg">{a.actor.name}</span>
            <span className="block text-xs text-fg-muted">{a.actor.role === "system" ? "Automatic" : roleLabel(a.actor.role)}</span>
          </span>
        </span>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (a) => {
        const meta = actionMeta(a.action);
        return (
          <span className="flex flex-col items-start gap-1">
            <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
            {a.source === "auto" && <StatusChip tone="success">⚙ Auto</StatusChip>}
          </span>
        );
      },
    },
    {
      key: "item",
      header: compact ? "Details" : "Item",
      card: "title",
      render: (a) => (
        <span className="block min-w-[9rem] whitespace-normal text-body text-fg">
          {a.item}
          {compact && change(a) && <span className="block text-xs text-fg-muted">{change(a)}</span>}
          {a.rule && <span className="block text-xs text-fg-muted">Rule: {a.rule}</span>}
        </span>
      ),
    },
    {
      key: "change",
      header: "Before → After",
      card: "full",
      render: (a) => (change(a) ? <span className="block max-w-[12rem] whitespace-normal text-xs">{change(a)}</span> : <span className="text-fg-muted">—</span>),
    },
    {
      key: "device",
      header: "IP / Device",
      render: (a) => (
        <span className="flex items-center gap-2 text-xs">
          <Laptop className="h-4 w-4 text-fg-muted" aria-hidden />
          <span>
            <span className="block tabular text-fg">{a.device.ip}</span>
            <span className="text-fg-muted">({a.device.os})</span>
          </span>
        </span>
      ),
    },
  ];
  const shown = compact ? columns.filter((c) => c.key !== "change" && c.key !== "device") : columns;
  return <DataTable empty={{ title: "No entries yet", description: "Changes appear here as people work." }} caption={caption} density="tight" cardsOnPhone columns={shown} rows={rows} rowKey={(a) => a.id} pagination={pagination} />;
}
