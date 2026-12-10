import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ArrowRight, ExternalLink, History, Undo2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { usePermissions, useSession } from "@/components/access/useAccess";
import { withTwoStep } from "@/components/access/twoStep";
import { SectionHeading } from "@/components/settings/module/SectionHeading";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { DateInput } from "@/components/ui/DateInput";
import { FilterBar } from "@/components/ui/FilterBar";
import { StatusChip } from "@/components/ui/StatusChip";
import { useSettingsVersion } from "@/hooks/settings/useSettings";
import { useFormat } from "@/hooks/useFormat";
import { useUrlState } from "@/hooks/useUrlState";
import { isSettingKey, settingDef } from "@/lib/settings/schema";
import { editPermission, isSectionId, sectionInfo, settingsPath } from "@/lib/settings/sections";
import { canEditKey, settingsService } from "@/services/settingsService";
import { settingsLog } from "@/services/settingsStore";
import type { SettingHistoryEntry } from "@/types/settings";

const sectionLabel = (id: string) => (isSectionId(id) ? sectionInfo(id).label : id);

/** System › Change History: every settings change, with undo and a link to the field. */
export function HistorySection() {
  const version = useSettingsVersion();
  const format = useFormat();
  const { check } = usePermissions();
  const { roles } = useSession();
  const [url, setUrl, reset] = useUrlState({ area: "", user: "", from: "", to: "" });
  const [asking, setAsking] = useState<SettingHistoryEntry | null>(null);

  const all = useMemo(
    () => [...settingsLog()].reverse().sort((a, b) => b.at.localeCompare(a.at)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` stands for the log
    [version],
  );
  // Personal changes of other people are theirs, not the school's.
  const rows = all.filter((e) => (!url.area || e.section === url.area) && (!url.user || e.actor.name === url.user) && (!url.from || e.at.slice(0, 10) >= url.from) && (!url.to || e.at.slice(0, 10) <= url.to));
  const undone = new Set(all.flatMap((e) => (e.reverts ? [e.reverts] : [])));

  const revert = useMutation({
    mutationFn: settingsService.revertChange,
    onSuccess: () => toast.success("Change undone. A new history entry records it."),
    onError: (e: Error) => toast.error(e.message),
  });

  const mayRevert = (e: SettingHistoryEntry) => {
    if (!e.revertable || !e.change || undone.has(e.id) || !isSettingKey(e.change.key)) return false;
    return check("settings.history.edit") && canEditKey(e.change.key);
  };

  const confirm = () => {
    const entry = asking!;
    setAsking(null);
    const key = entry.change!.key;
    const permission = isSettingKey(key) && settingDef(key).sensitive ? editPermission(settingDef(key).section) : null;
    if (permission) withTwoStep(permission, () => revert.mutate(entry.id));
    else revert.mutate(entry.id);
  };

  const columns: DataTableColumn<SettingHistoryEntry>[] = [
    { key: "at", header: "Time", card: "full", render: (e) => <span className="block min-w-[6.5rem] whitespace-normal text-xs tabular">{format.dateTime(e.at)}</span>, sortValue: (e) => e.at },
    {
      key: "user",
      header: "User",
      card: "full",
      render: (e) => (
        <span className="block">
          <span className="block font-medium text-fg">{e.actor.name}</span>
          <span className="block text-xs text-fg-muted">{e.actor.role === "system" ? "Automatic" : (roles.find((r) => r.id === e.actor.role)?.name ?? e.actor.role)}</span>
        </span>
      ),
    },
    {
      key: "setting",
      header: "Setting",
      card: "title",
      render: (e) => {
        const field = e.change && isSettingKey(e.change.key) ? e.change.key : undefined;
        const target = field ? settingDef(field).section : isSectionId(e.section) ? e.section : null;
        return (
          <span className="block whitespace-normal">
            {target ? (
              <Link to={settingsPath(target, field)} className="inline-flex items-center gap-1 text-left text-sm font-medium text-fg hover:text-primary hover:underline">
                {e.label}
                <ExternalLink aria-hidden className="h-3 w-3 shrink-0" />
              </Link>
            ) : (
              <span className="text-sm font-medium text-fg">{e.label}</span>
            )}
            <span className="block text-xs text-fg-muted">{sectionLabel(e.section)}</span>
          </span>
        );
      },
    },
    {
      key: "change",
      header: "Before → After",
      card: "full",
      render: (e) => (
        <span className="flex max-w-[22rem] flex-wrap items-center gap-1.5 whitespace-normal text-xs">
          {e.before && (
            <>
              <span className="break-all text-fg-muted">{e.before}</span>
              <ArrowRight aria-label="changed to" className="h-3 w-3 shrink-0 text-fg-muted" />
            </>
          )}
          <span className="break-all font-medium text-fg">{e.after || "—"}</span>
          {undone.has(e.id) && <StatusChip tone="neutral">Undone</StatusChip>}
          {e.reverts && <StatusChip tone="info">Undo</StatusChip>}
        </span>
      ),
    },
    {
      key: "revert",
      header: "",
      align: "right",
      render: (e) =>
        mayRevert(e) ? (
          <Button size="xs" variant="outline" shape="pill" onClick={() => setAsking(e)} aria-label={`Revert ${e.label}`}>
            <Undo2 aria-hidden />
            Revert
          </Button>
        ) : null,
    },
  ];

  const users = [...new Set(all.map((e) => e.actor.name))].sort();
  const areas = [...new Set(all.map((e) => e.section))];

  return (
    <>
      <SectionHeading section="history" />
      <div className="flex flex-wrap items-end gap-3">
        <FilterBar
          filters={[
            { key: "area", label: "Section", value: url.area, onChange: (area) => setUrl({ area }), options: areas.map((a) => ({ value: a, label: sectionLabel(a) })) },
            { key: "user", label: "User", value: url.user, onChange: (user) => setUrl({ user }), options: users.map((u) => ({ value: u, label: u })) },
          ]}
          onClearAll={() => reset(["area", "user", "from", "to"])}
        />
        <label className="text-xs font-medium text-fg-muted">
          From
          <DateInput value={url.from} onChange={(e) => setUrl({ from: e.target.value })} className="mt-1 w-40" />
        </label>
        <label className="text-xs font-medium text-fg-muted">
          To
          <DateInput value={url.to} onChange={(e) => setUrl({ to: e.target.value })} className="mt-1 w-40" />
        </label>
        {(url.from || url.to) && (
          <Button variant="link" size="xs" onClick={() => setUrl({ from: "", to: "" })}>
            Clear dates
          </Button>
        )}
      </div>
      <Card title="Changes" icon={History} subtitle={`${format.number(rows.length)} entries · added to, never edited`}>
        <DataTable key={`${url.area}${url.user}${url.from}${url.to}`} caption="Settings change history" columns={columns} rows={rows} rowKey={(e) => e.id} pageSize={12} cardsOnPhone empty={{ title: "No changes match", description: "Try clearing the filters." }} />
      </Card>
      <ConfirmDialog
        open={!!asking}
        onOpenChange={(o) => !o && setAsking(null)}
        icon={Undo2}
        title="Undo this change?"
        description="The earlier value is put back, and the undo is recorded."
        confirmLabel="Revert"
        onConfirm={confirm}
      >
        {asking && (
          <p className="rounded-control bg-surface-muted px-3 py-2 text-sm text-fg">
            <span className="font-medium">{asking.label}:</span> {asking.after} → <strong>{asking.before}</strong>
          </p>
        )}
      </ConfirmDialog>
    </>
  );
}
