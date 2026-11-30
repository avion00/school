import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Download, ExternalLink, RotateCcw, ShieldCheck, Settings2, ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { withTwoStep } from "@/components/access/twoStep";
import { usePermissions } from "@/components/access/useAccess";
import { DiffView } from "@/components/audit/DiffView";
import { IntegrityBadge } from "@/components/audit/IntegrityBadge";
import { changesOf, KIND_ICON, KIND_TONE } from "@/components/audit/meta";
import { PageHeader } from "@/components/layout/PageHeader";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { DateInput } from "@/components/ui/DateInput";
import { Drawer } from "@/components/ui/drawer";
import { Dropdown } from "@/components/ui/Dropdown";
import { ErrorState } from "@/components/ui/EmptyState";
import { FilterBar, SearchField } from "@/components/ui/FilterBar";
import { IconTile } from "@/components/ui/IconTile";
import { KeyValueGrid } from "@/components/ui/InfoItem";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { ListSkeleton } from "@/components/ui/ListItem";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { useAuditDetail, useAuditPage } from "@/hooks/audit/useAudit";
import { useFormat } from "@/hooks/useFormat";
import { useUrlState } from "@/hooks/useUrlState";
import { downloadTable } from "@/lib/exportTable";
import { AUDIT_KIND_LABEL, AUDIT_MODULE_LABEL } from "@/lib/audit/kinds";
import { fadeUp } from "@/lib/motion";
import { isSettingKey, settingDef } from "@/lib/settings/schema";
import { editPermission } from "@/lib/settings/sections";
import { accessNow } from "@/services/accessSession";
import { auditLogService, type AuditQuery, type AuditRow, type IntegrityResult } from "@/services/auditLogService";
import { canEditKey, settingsService } from "@/services/settingsService";
import { settingsLog } from "@/services/settingsStore";
import type { AuditKind, AuditModule } from "@/types/access";
import { Checkbox } from "@/components/ui/checkbox";

const NO_FILTERS = { module: "", user: "", action: "", source: "", from: "", to: "", record: "", q: "", id: "", archived: "" };

/** Everything that happened, who did it and whether the log is untouched. Filters live in the URL. */
export function AuditLogPage() {
  const [url, setUrl] = useUrlState(NO_FILTERS);
  const query: AuditQuery = {
    module: url.module as AuditModule | "",
    user: url.user,
    kind: url.action as AuditKind | "",
    source: url.source as "user" | "auto" | "",
    from: url.from,
    to: url.to,
    record: url.record,
    q: url.q,
    archived: url.archived === "1",
  };
  const page = useAuditPage(query);
  const format = useFormat();
  const { check } = usePermissions();
  const today = accessNow().slice(0, 10);
  const filtered = Object.entries(url).some(([k, v]) => k !== "id" && v);
  const clear = () => setUrl({ ...NO_FILTERS });

  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<IntegrityResult | null>(null);
  const verify = async () => {
    setResult(null);
    setProgress(0);
    try {
      const done = await auditLogService.verify((n, total) => setProgress(Math.round((n / total) * 100)));
      setResult(done);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The check couldn't run.");
    } finally {
      setProgress(null);
    }
  };

  const exporting = useMutation({
    mutationFn: async (as: "csv" | "excel") => {
      const table = await auditLogService.export(query);
      await downloadTable(table, as);
      return table.rows.length;
    },
    onSuccess: (n) => toast.success(`${n} entries downloaded.`, { description: "The export was recorded in the log." }),
    onError: (e: Error) => toast.error(e.message),
  });

  const columns: DataTableColumn<AuditRow>[] = [
    { key: "time", header: "Time", card: "full", sortValue: (r) => r.entry.at, render: (r) => <span className="whitespace-nowrap text-xs tabular">{format.dateTime(r.entry.at)}</span> },
    {
      key: "user",
      header: "User",
      render: (r) => (
        <span className="flex items-center gap-2">
          {r.entry.source === "auto" ? <IconTile icon={Settings2} tone="neutral" size="sm" round /> : <PersonAvatar name={r.entry.actor.name} size="sm" />}
          <span className="whitespace-nowrap text-xs font-medium text-fg">{r.entry.source === "auto" ? "Auto" : r.entry.actor.name}</span>
        </span>
      ),
    },
    { key: "module", header: "Module", render: (r) => <StatusChip tone="neutral">{AUDIT_MODULE_LABEL[r.entry.module]}</StatusChip>, hideOnMobile: true },
    { key: "action", header: "Action", render: (r) => <StatusChip tone={KIND_TONE[r.kind]}>{AUDIT_KIND_LABEL[r.kind]}</StatusChip> },
    { key: "text", header: "What happened", card: "title", render: (r) => <span className="line-clamp-2 min-w-[14rem] max-w-md whitespace-normal text-sm text-fg">{r.text}</span> },
    {
      key: "record",
      header: "Record",
      render: (r) =>
        r.entry.record?.route ? (
          <Link to={r.entry.record.route} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-primary hover:underline">
            {r.entry.record.label}
            <ExternalLink aria-hidden className="h-3 w-3" />
          </Link>
        ) : (
          <span className="text-fg-muted">—</span>
        ),
    },
    { key: "result", header: "Result", render: (r) => <StatusChip tone={r.entry.result === "failed" ? "danger" : "success"}>{r.entry.result === "failed" ? "Failed" : "Done"}</StatusChip> },
    { key: "device", header: "Device", card: "hidden", hideOnMobile: true, render: (r) => <span className="whitespace-nowrap text-xs text-fg-muted">{r.entry.device.os}</span> },
  ];

  const stats = page.data?.stats;

  return (
    <div className="space-y-grid">
      <PageHeader
        size="display"
        title="Audit Log"
        description="Every change, approval and export — added to, never edited."
        actions={
          <>
            <IntegrityBadge />
            {check("audit.verify") && (
              <Button shape="pill" size="lg" loading={progress !== null} onClick={() => void verify()}>
                <ShieldCheck aria-hidden />
                Verify Integrity
              </Button>
            )}
            {check("audit.export") && (
              <Dropdown<"csv" | "excel">
                label="Export these entries"
                onSelect={(as) => withTwoStep("audit.export", () => exporting.mutate(as))}
                items={[
                  { value: "excel", label: "Excel (.xlsx)" },
                  { value: "csv", label: "CSV" },
                ]}
                trigger={
                  <Button shape="pill" size="lg" variant="outline-primary" loading={exporting.isPending}>
                    <Download aria-hidden />
                    Export
                  </Button>
                }
              />
            )}
          </>
        }
      />

      <AnimatePresence initial={false}>
        {(progress !== null || result) && (
          <motion.div variants={fadeUp} initial="hidden" animate="show" exit="hidden" role="status">
            <Card className="flex flex-wrap items-center gap-4 p-card">
              {result ? (
                <>
                  <IconTile icon={result.check.ok ? ShieldCheck : ShieldAlert} tone={result.check.ok ? "success" : "danger"} size="lg" />
                  <div className="min-w-0 flex-1">
                    <p className="text-title font-semibold text-fg">{result.check.ok ? "The log is intact" : "The log has been altered"}</p>
                    <p className="text-sm text-fg-muted">
                      {result.check.ok
                        ? `All ${format.number(result.check.count)} entries match their seals.`
                        : `Entry ${format.number(result.check.index + 1)} of ${format.number(result.check.count)} doesn't match its seal. Tell your administrator.`}
                    </p>
                  </div>
                  {!result.check.ok && (
                    <Button variant="outline-primary" shape="pill" onClick={() => setUrl({ ...NO_FILTERS, id: result.check.ok ? "" : result.check.id })}>
                      Show the broken entry
                    </Button>
                  )}
                  <Button variant="ghost" shape="pill" onClick={() => setResult(null)}>
                    Dismiss
                  </Button>
                </>
              ) : (
                <div className="w-full">
                  <p className="mb-2 text-sm text-fg">Checking every entry…</p>
                  <ProgressBar value={progress ?? 0} max={100} label="Integrity check progress" />
                </div>
              )}
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      <Stagger className="grid grid-cols-1 gap-grid sm:grid-cols-2 xl:grid-cols-4">
        {!stats ? (
          Array.from({ length: 4 }, (_, i) => <KpiCardSkeleton key={i} />)
        ) : (
          <>
            <StaggerItem>
              <KpiCard highlighted label="Entries today" value={stats.today} arrow={{ label: "Show today's entries", onClick: () => setUrl({ ...NO_FILTERS, from: today, to: today }) }} footer={<StatusChip tone="neutral" className="bg-surface/15 text-primary-foreground">{format.date(today)}</StatusChip>} />
            </StaggerItem>
            <StaggerItem>
              <KpiCard label="Sensitive actions" value={stats.sensitive} footer={<StatusChip tone={stats.sensitive ? "warning" : "success"}>Exports, removals, access</StatusChip>} />
            </StaggerItem>
            <StaggerItem>
              <KpiCard label="Failed actions" value={stats.failed} footer={<StatusChip tone={stats.failed ? "danger" : "success"}>{stats.failed ? "Worth a look" : "None today"}</StatusChip>} />
            </StaggerItem>
            <StaggerItem>
              <KpiCard label="Automatic actions" value={stats.auto} arrow={{ label: "Show automatic actions", onClick: () => setUrl({ ...NO_FILTERS, source: "auto" }) }} footer={<StatusChip tone="info">Done by rules</StatusChip>} />
            </StaggerItem>
          </>
        )}
      </Stagger>

      <Card className="space-y-3 p-card">
        <div className="flex flex-wrap items-end gap-3">
          <SearchField className="w-full sm:w-64" value={url.q} onChange={(q) => setUrl({ q })} placeholder="Search records, people…" label="Search the audit log" />
          <label className="text-xs text-fg-muted">
            From
            <DateInput className="mt-1 w-40" value={url.from} onChange={(e) => setUrl({ from: e.target.value })} />
          </label>
          <label className="text-xs text-fg-muted">
            To
            <DateInput className="mt-1 w-40" value={url.to} onChange={(e) => setUrl({ to: e.target.value })} />
          </label>
          <label className="flex h-11 cursor-pointer items-center gap-2 text-sm text-fg">
            <Checkbox checked={url.archived === "1"} onCheckedChange={(on) => setUrl({ archived: on === true ? "1" : "" })} />
            Include archived
          </label>
        </div>
        <FilterBar
          onClearAll={clear}
          filters={[
            { key: "module", label: "Module", value: url.module, onChange: (module) => setUrl({ module }), options: (page.data?.modules ?? []).map((m) => ({ value: m, label: AUDIT_MODULE_LABEL[m] })) },
            { key: "user", label: "User", value: url.user, onChange: (user) => setUrl({ user }), options: (page.data?.users ?? []).map((u) => ({ value: u.id, label: u.name })) },
            { key: "action", label: "Action", value: url.action, onChange: (action) => setUrl({ action }), options: (Object.keys(AUDIT_KIND_LABEL) as AuditKind[]).map((k) => ({ value: k, label: AUDIT_KIND_LABEL[k] })) },
            { key: "source", label: "Source", value: url.source, onChange: (source) => setUrl({ source }), options: [{ value: "user", label: "Person" }, { value: "auto", label: "Automatic" }] },
          ]}
        />
        {url.record && (
          <p className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
            Showing one record's entries.
            <Button variant="link" size="xs" className="h-auto p-0" onClick={() => setUrl({ record: "" })}>
              Show all
            </Button>
          </p>
        )}
        {page.isError ? (
          <ErrorState description={page.error.message} onRetry={() => void page.refetch()} />
        ) : !page.data ? (
          <ListSkeleton rows={8} />
        ) : (
          <DataTable
            key={JSON.stringify(query)}
            caption="Audit log entries"
            columns={columns}
            rows={page.data.rows}
            rowKey={(r) => r.entry.id}
            rowLabel={(r) => r.text}
            onRowClick={(r) => setUrl({ id: r.entry.id })}
            pageSize={25}
            cardsOnPhone
            density="compact"
            dimmed={page.isPlaceholderData}
            empty={filtered ? { title: "No entries match these filters", description: "Try a wider date range or clear the filters.", action: <Button variant="outline-primary" shape="pill" onClick={clear}>Clear filters</Button> } : { title: "Nothing recorded yet", description: "Changes appear here as people work." }}
          />
        )}
      </Card>

      <EntryDrawer id={url.id} onClose={() => setUrl({ id: "" })} />
    </div>
  );
}

function EntryDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const detail = useAuditDetail(id);
  const format = useFormat();
  const { check } = usePermissions();
  const [asking, setAsking] = useState(false);
  const entry = id && detail.data?.entry.id === id ? detail.data : null;

  // Only a settings change can be undone, through the settings module's own rules.
  const change = entry?.entry.module === "settings" ? settingsLog().find((e) => e.id === entry.entry.targets[0]) : undefined;
  const undone = !!change && settingsLog().some((e) => e.reverts === change.id);
  const key = change?.change?.key;
  const revertable = !!change?.revertable && !undone && !!key && isSettingKey(key) && check("settings.history.edit") && canEditKey(key);

  const revert = useMutation({
    mutationFn: settingsService.revertChange,
    onSuccess: () => toast.success("Change undone. A new entry records it."),
    onError: (e: Error) => toast.error(e.message),
  });
  const confirm = () => {
    setAsking(false);
    const permission = key && isSettingKey(key) && settingDef(key).sensitive ? editPermission(settingDef(key).section) : null;
    if (permission) withTwoStep(permission, () => revert.mutate(change!.id));
    else revert.mutate(change!.id);
  };

  const Icon = entry ? KIND_ICON[entry.kind] : ShieldCheck;

  return (
    <Drawer
      open={!!id}
      onOpenChange={(open) => !open && onClose()}
      title="Entry details"
      footer={
        revertable ? (
          <Button variant="outline-primary" shape="pill" loading={revert.isPending} onClick={() => setAsking(true)}>
            <RotateCcw aria-hidden />
            Revert this change
          </Button>
        ) : undefined
      }
    >
      {!entry ? (
        detail.data === null && id ? (
          <ErrorState title="Entry not available" description="It doesn't exist, or it's outside what you may read." />
        ) : (
          <div className="space-y-3 p-5">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        )
      ) : (
        <div className="space-y-5 p-5">
          <div className="flex gap-3">
            <IconTile icon={Icon} tone={KIND_TONE[entry.kind]} size="lg" />
            <div className="min-w-0">
              <p className="text-title font-semibold text-fg">{entry.text}</p>
              <p className="mt-1 flex flex-wrap gap-1.5">
                <StatusChip tone={KIND_TONE[entry.kind]}>{AUDIT_KIND_LABEL[entry.kind]}</StatusChip>
                <StatusChip tone="neutral">{AUDIT_MODULE_LABEL[entry.entry.module]}</StatusChip>
                <StatusChip tone={entry.entry.result === "failed" ? "danger" : "success"}>{entry.entry.result === "failed" ? "Failed" : "Done"}</StatusChip>
              </p>
            </div>
          </div>
          <KeyValueGrid
            columns={2}
            items={[
              { label: "When", value: format.dateTime(entry.entry.at, { seconds: true }) },
              { label: "Who", value: entry.entry.source === "auto" ? `Automatic · ${entry.entry.rule ?? "rule"}` : `${entry.entry.actor.name} (${entry.entry.actor.role.replace(/-/g, " ")})` },
              { label: "Device", value: `${entry.entry.device.os} · ${entry.entry.device.ip}` },
              { label: "Location", value: entry.entry.location ?? "School network" },
              ...(entry.entry.record ? [{ label: "Record", value: entry.entry.record.route ? <Link className="text-primary hover:underline" to={entry.entry.record.route}>{entry.entry.record.label}</Link> : entry.entry.record.label }] : []),
              ...(entry.entry.reason ? [{ label: "Reason", value: entry.entry.reason }] : []),
            ]}
          />
          <section aria-label="Changes">
            <h3 className="mb-2 text-sm font-semibold text-fg">Changes</h3>
            <DiffView changes={changesOf(entry.entry)} />
          </section>
          <section aria-label="Seal" className="rounded-tile bg-surface-muted p-3">
            <p className={entry.intact ? "flex items-center gap-2 text-sm font-medium text-success" : "flex items-center gap-2 text-sm font-medium text-danger"}>
              {entry.intact ? <ShieldCheck aria-hidden className="h-4 w-4" /> : <ShieldAlert aria-hidden className="h-4 w-4" />}
              {entry.intact ? "Chain verified: this entry matches its seal" : "This entry doesn't match its seal"}
            </p>
            <p className="mt-1 break-all font-mono text-2xs text-fg-muted">
              {entry.entry.id} · {entry.hash}
            </p>
          </section>
        </div>
      )}
      <ConfirmDialog open={asking} onOpenChange={setAsking} title="Undo this change?" description={change ? `${change.label}: ${change.after || "—"} → ${change.before || "the default"}` : ""} confirmLabel="Revert" onConfirm={confirm} />
    </Drawer>
  );
}
