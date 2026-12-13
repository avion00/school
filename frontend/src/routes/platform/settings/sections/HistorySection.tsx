import { useState } from "react";
import { Eye, History, RotateCcw } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";

import { useCodeGate } from "@/components/platform/useCodeGate";
import { AppliesToBadge, ImpactNote } from "@/components/platform/settings/PlatformField";
import { PlatformSectionHeading } from "@/components/platform/settings/PlatformSectionHeading";
import { usePlatformRoles, usePlatformSettingsState, usePlatformValues } from "@/components/platform/settings/usePlatformSettings";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/drawer";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatDate, formatDateTime, formatTime } from "@/lib/format";
import { rollbackProblem, type PlatformChange } from "@/lib/settings/platform/changes";
import { isPlatformSectionId, PLATFORM_SECTIONS, platformSectionInfo } from "@/lib/settings/platform/sections";
import { platformDef, type PlatformSettingDef } from "@/lib/settings/platform/schema";
import { canEditSection, rollbackChange } from "@/services/platform/platformSettingsService";

/** The full before and after: JSON values laid out, secrets stay masked. */
function DiffDrawer({ change, onClose }: { change: PlatformChange | null; onClose: () => void }) {
  const def = change ? (platformDef(change.key) as PlatformSettingDef) : null;
  const show = (raw: unknown, text: string) => (def?.type === "json" || (typeof raw === "object" && raw !== null && def?.type !== "secret") ? JSON.stringify(raw, null, 2) : text);
  return (
    <Drawer open={!!change} onOpenChange={(o) => !o && onClose()} title={def?.label ?? ""} description={change ? `${platformSectionInfo(change.section).label} · ${change.actor.name} · ${formatDateTime(change.createdAt)}` : undefined}>
      {change && def && (
        <div className="space-y-4 p-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
            <AppliesToBadge def={def} />
            {change.affected > 0 && <span>{change.affected} schools affected</span>}
          </div>
          {(
            [
              ["Before", show(change.before, change.beforeText), "border-danger/25 bg-danger-soft/40"],
              ["After", show(change.after, change.afterText), "border-success/25 bg-success-soft/40"],
            ] as const
          ).map(([label, text, tone]) => (
            <section key={label} aria-label={label}>
              <p className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-fg-muted">{label}</p>
              <pre className={`max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-tile border p-3 font-mono text-xs text-fg ${tone}`}>{text}</pre>
            </section>
          ))}
        </div>
      )}
    </Drawer>
  );
}

const STATUS = {
  applied: ["success", "Applied"],
  scheduled: ["info", "Scheduled"],
  "rolled-back": ["neutral", "Rolled back"],
  cancelled: ["neutral", "Cancelled"],
} as const;

export function HistorySection() {
  const { changes } = usePlatformSettingsState();
  const values = usePlatformValues();
  const roles = usePlatformRoles();
  const [params, setParams] = useSearchParams();
  const area = params.get("area") ?? "";
  const [target, setTarget] = useState<PlatformChange | null>(null);
  const [viewing, setViewing] = useState<PlatformChange | null>(null);
  const gate = useCodeGate();
  const rows = changes.filter((c) => !area || c.section === area);

  const run = (change: PlatformChange) => {
    const go = () => {
      try {
        rollbackChange(change.id);
        toast.success(change.status === "scheduled" ? "Scheduled change cancelled." : `${platformDef(change.key).label} is back to ${change.beforeText}.`);
      } catch (e) {
        toast.error((e as Error).message);
      }
    };
    setTarget(null);
    if (platformDef(change.key).sensitive) gate.ask(`Roll back “${platformDef(change.key).label}”`, go);
    else go();
  };

  const columns: DataTableColumn<PlatformChange>[] = [
    { key: "at", header: "When", sortValue: (c) => c.createdAt, render: (c) => (
        <div className="whitespace-nowrap text-xs">
          <p className="text-fg">{formatDate(c.createdAt)}</p>
          <p className="text-fg-muted">{formatTime(c.createdAt)}</p>
        </div>
      ) },
    { key: "who", header: "By", render: (c) => <span className="whitespace-nowrap text-sm text-fg">{c.actor.name}</span>, showFrom: 1100 },
    {
      key: "what",
      header: "Setting",
      card: "title",
      render: (c) => (
        <div className="min-w-0">
          <p className="font-medium text-fg">{platformDef(c.key).label}</p>
          <p className="text-xs text-fg-muted">{platformSectionInfo(c.section).label}</p>
        </div>
      ),
    },
    {
      key: "change",
      header: "Change",
      render: (c) => (
        <div className="max-w-[13rem] text-sm" title={`${c.beforeText} → ${c.afterText}`}>
          <p className="truncate font-medium text-fg">{c.afterText}</p>
          <p className="truncate text-xs text-fg-muted">was {c.beforeText}</p>
        </div>
      ),
    },
    { key: "scope", header: "Applies to", render: (c) => <AppliesToBadge def={platformDef(c.key) as PlatformSettingDef} />, showFrom: 1200 },
    { key: "reach", header: "Schools", align: "right", render: (c) => <span className="tabular text-sm">{c.affected || "—"}</span>, showFrom: 900 },
    {
      key: "status",
      header: "Status",
      render: (c) => (
        <div className="space-y-0.5">
          <StatusChip tone={STATUS[c.status][0]}>{STATUS[c.status][1]}</StatusChip>
          {c.status === "scheduled" && <p className="text-2xs text-fg-muted">from {formatDateTime(c.appliesFrom)}</p>}
          {c.reverts && <p className="text-2xs text-fg-muted">Undid an earlier change</p>}
        </div>
      ),
    },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      render: (c) => {
        const view = (
          <Button size="xs" variant="ghost" onClick={() => setViewing(c)} aria-label={`View the change to ${platformDef(c.key).label}`}>
            <Eye aria-hidden />
          </Button>
        );
        if (!canEditSection(roles, c.section) || c.status === "rolled-back" || c.status === "cancelled") return <div className="flex justify-end">{view}</div>;
        const problem = rollbackProblem(c, values);
        return (
          <div className="flex justify-end gap-1">
            {view}
            <Button size="xs" variant="outline" disabled={!!problem} title={problem ?? undefined} onClick={() => setTarget(c)}>
              <RotateCcw aria-hidden />
              {c.status === "scheduled" ? "Cancel" : "Roll back"}
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <>
      <PlatformSectionHeading section="history" />
      <Card title="Changes" icon={History} subtitle={`${rows.length} ${rows.length === 1 ? "change" : "changes"}`} className="p-card" wrapHeader
        actions={
          <PremiumSelect
            aria-label="Section"
            value={area}
            onChange={(v) => setParams(v ? { area: v } : {}, { replace: true })}
            options={[{ value: "", label: "All sections" }, ...PLATFORM_SECTIONS.map((s) => ({ value: s.id, label: s.label }))]}
            className="w-52"
          />
        }
      >
        <DataTable caption="Platform setting changes" columns={columns} rows={rows} rowKey={(c) => c.id} pageSize={20} cardsOnPhone empty={{ title: "No changes yet", description: area && isPlatformSectionId(area) ? `Nothing changed in ${platformSectionInfo(area).label}.` : "Changes appear here once applied." }} />
      </Card>
      <ConfirmDialog
        open={!!target}
        onOpenChange={(open) => !open && setTarget(null)}
        icon={RotateCcw}
        title={target?.status === "scheduled" ? "Cancel this scheduled change?" : `Roll back “${target ? platformDef(target.key).label : ""}”?`}
        description={target ? `${target.afterText} → ${target.beforeText}. The rollback is recorded as a new change.` : undefined}
        confirmLabel={target?.status === "scheduled" ? "Cancel change" : "Roll back"}
        onConfirm={() => target && run(target)}
      >
        {target && target.status !== "scheduled" && <ImpactNote field={target.key} before={target.after} after={target.before} />}
      </ConfirmDialog>
      <DiffDrawer change={viewing} onClose={() => setViewing(null)} />
      {gate.dialog}
    </>
  );
}
