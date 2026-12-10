import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ChevronDown, DatabaseBackup, Download, FileSpreadsheet, RotateCcw, ShieldAlert, ShieldCheck, Upload, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";

import { withTwoStep } from "@/components/access/twoStep";
import { DraftBar } from "@/components/settings/module/DraftBar";
import { SettingField } from "@/components/settings/module/fields";
import { SectionHeading } from "@/components/settings/module/SectionHeading";
import { SettingRow, SettingsCard } from "@/components/settings/module/SettingRow";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { FileDropzone, FileRow } from "@/components/ui/FileDropzone";
import { Input } from "@/components/ui/input";
import { ModuleActionCard } from "@/components/ui/ModuleActionCard";
import { Dropdown } from "@/components/ui/Dropdown";
import { StatusChip, type ChipTone } from "@/components/ui/StatusChip";
import { useSchoolSetting, useSettingsDraft, useSettingsVersion } from "@/hooks/settings/useSettings";
import { useFormat } from "@/hooks/useFormat";
import { formatBytes } from "@/lib/format";
import { backupContent, backupService, readBackup } from "@/services/backupService";
import type { BackupRecord, ConsentRecord, DeletionRequest, RetentionRules } from "@/types/settings";

const KEYS = ["data.autoBackup", "data.backupTime", "data.backupKeep", "data.retention", "data.notificationDays"] as const;

const RETENTION: { id: keyof RetentionRules; label: string; min: number }[] = [
  { id: "deletedRecordsDays", label: "Deleted records", min: 7 },
  { id: "loginHistoryDays", label: "Sign-in history", min: 30 },
  { id: "messagesDays", label: "Messages", min: 30 },
  { id: "auditMinDays", label: "Audit log (at least)", min: 365 },
];

const CONSENT: Record<ConsentRecord["consent"], string> = { photos: "Use of photos", messages: "Messages from the school", "data-sharing": "Sharing data with partners" };
const REQUEST_STATUS: Record<DeletionRequest["status"], { label: string; tone: ChipTone }> = {
  pending: { label: "Pending", tone: "warning" },
  "in-review": { label: "In review", tone: "info" },
  completed: { label: "Completed", tone: "success" },
  rejected: { label: "Rejected", tone: "neutral" },
};

const fail = (e: Error) => toast.error(e.message);

function download(content: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

interface Chosen {
  name: string;
  content: string;
  size: number;
  createdAt: string;
  school: string;
}

/** Restoring replaces everything: file check, school name typed, 2-step. */
function RestoreCard({ chosen, onChoose }: { chosen: Chosen | null; onChoose: (c: Chosen | null) => void }) {
  const school = useSchoolSetting("school.name");
  const format = useFormat();
  const client = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState("");
  const restore = useMutation({
    mutationFn: () => backupService.restore(chosen!.content, typed),
    onSuccess: () => {
      setAsking(false);
      onChoose(null);
      setTyped("");
      void client.invalidateQueries();
      toast.success("Data restored from the backup.");
    },
    onError: (e: Error) => {
      setAsking(false);
      fail(e);
    },
  });
  const matches = typed.trim().toLowerCase() === school.trim().toLowerCase();
  const take = async (file: File) => {
    try {
      const content = await file.text();
      const data = readBackup(content);
      onChoose({ name: file.name, content, size: file.size, createdAt: data.createdAt, school: data.school });
    } catch (e) {
      onChoose(null);
      fail(e as Error);
    }
  };
  return (
    <div data-setting="data.restore" className="setting-row relative">
      <Card title="Restore a backup" icon={ShieldAlert} subtitle="Danger zone">
        <div className="space-y-4">
          <Callout tone="danger" title="This replaces the school's data">
            Everything entered after the backup was made is lost. Make a backup of today's data first.
          </Callout>
          {chosen ? (
            <FileRow name={chosen.name} size={chosen.size} state="done" detail={`${chosen.school} · made ${format.dateTime(chosen.createdAt)}`} onRemove={() => onChoose(null)} />
          ) : (
            <FileDropzone compact accept=".json" maxBytes={60 * 1024 * 1024} hint="A backup file from this system (.json), or choose one from the list above" onFiles={(f) => void take(f[0])} onError={(m) => toast.error(m)} />
          )}
          <Button variant="danger" shape="pill" disabled={!chosen} onClick={() => setAsking(true)}>
            <RotateCcw aria-hidden />
            Restore this backup
          </Button>
        </div>
      </Card>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        variant="danger"
        title="Replace all data with this backup?"
        description={chosen ? `The backup was made ${format.dateTime(chosen.createdAt)}.` : undefined}
        confirmLabel="Restore"
        confirmDisabled={!matches}
        loading={restore.isPending}
        onConfirm={() => {
          setAsking(false);
          withTwoStep("settings.data.edit", () => restore.mutate());
        }}
      >
        <label className="block space-y-1.5 text-sm text-fg">
          <span>
            Type the school name, <strong>{school}</strong>, to confirm
          </span>
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} />
        </label>
      </ConfirmDialog>
    </div>
  );
}

/** System › Data & Backup. */
export function DataSection() {
  const draft = useSettingsDraft("data", KEYS);
  const format = useFormat();
  const client = useQueryClient();
  const version = useSettingsVersion();
  const list = useQuery({ queryKey: ["settings", "backups", version], queryFn: backupService.list, placeholderData: (p) => p });
  const consents = useSchoolSetting("data.consents");
  const requests = useSchoolSetting("data.deletionRequests");
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const create = useMutation({
    mutationFn: backupService.create,
    onSuccess: (b) => {
      void client.invalidateQueries({ queryKey: ["settings", "backups"] });
      toast.success("Backup saved.", { action: { label: "Download", onClick: () => download(backupContent(b.id) ?? "", b.fileName) } });
    },
    onError: fail,
  });
  const exportAll = useMutation({ mutationFn: backupService.exportAll, onSuccess: (n) => toast.success(`Workbook downloaded with ${n} sheets.`), onError: fail });
  const status = useMutation({ mutationFn: (v: { id: string; status: DeletionRequest["status"] }) => backupService.setDeletionStatus(v.id, v.status), onSuccess: () => toast.success("Request updated."), onError: fail });
  const retention = draft.values["data.retention"];

  const pick = (b: BackupRecord) => {
    const content = backupContent(b.id);
    if (!content) return void toast.error("That file isn't available any more: choose the downloaded copy.");
    setChosen({ name: b.fileName, content, size: b.sizeBytes, createdAt: b.at, school: readBackup(content).school });
    document.querySelector('[data-setting="data.restore"]')?.scrollIntoView({ block: "center" });
  };

  const columns: DataTableColumn<BackupRecord>[] = [
    { key: "at", header: "Date", card: "title", render: (b) => <span className="whitespace-nowrap">{format.dateTime(b.at)}</span>, sortValue: (b) => b.at },
    { key: "size", header: "Size", render: (b) => formatBytes(b.sizeBytes) },
    { key: "type", header: "Type", render: (b) => <StatusChip tone={b.type === "auto" ? "success" : "brand"}>{b.type === "auto" ? "Automatic" : "Manual"}</StatusChip> },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (b) =>
        b.available ? (
          <span className="flex justify-end gap-2">
            <Button size="xs" variant="outline" shape="pill" onClick={() => withTwoStep("settings.data.edit", () => download(backupContent(b.id) ?? "", b.fileName))} aria-label={`Download backup of ${format.dateTime(b.at)}`}>
              <Download aria-hidden />
              Download
            </Button>
            <Button size="xs" variant="ghost" shape="pill" onClick={() => pick(b)} aria-label={`Restore backup of ${format.dateTime(b.at)}`}>
              Restore
            </Button>
          </span>
        ) : (
          <span className="text-xs text-fg-muted">Kept for one session</span>
        ),
    },
  ];

  return (
    <>
      <SectionHeading section="data" />
      <SettingsCard title="Automatic backup" icon={DatabaseBackup}>
        <SettingField draft={draft} field="data.autoBackup" />
        {draft.values["data.autoBackup"] && (
          <>
            <SettingField draft={draft} field="data.backupTime" />
            <SettingField draft={draft} field="data.backupKeep" min={1} max={60} />
          </>
        )}
      </SettingsCard>

      <div data-setting="data.backupNow" className="setting-row relative">
        <Card
          title="Backups"
          icon={Archive}
          wrapHeader
          actions={
            <Button shape="pill" size="sm" loading={create.isPending} onClick={() => withTwoStep("settings.data.edit", () => create.mutate())}>
              <DatabaseBackup aria-hidden />
              Back up now
            </Button>
          }
        >
          <DataTable caption="Backups" columns={columns} rows={list.data ?? []} loading={list.isPending} rowKey={(b) => b.id} pageSize={8} cardsOnPhone empty={{ title: "No backups yet", description: "Back up now to save a copy of the school's data." }} />
        </Card>
      </div>

      <RestoreCard chosen={chosen} onChoose={setChosen} />

      <div data-setting="data.export" className="setting-row relative">
        <Card title="Export all data" icon={FileSpreadsheet}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-xl text-sm text-fg-muted">One Excel workbook with sheets for every module, using your date and number formats. Keys and passwords are never exported.</p>
            <Button variant="outline-primary" shape="pill" loading={exportAll.isPending} onClick={() => withTwoStep("settings.data.edit", () => exportAll.mutate())}>
              <Download aria-hidden />
              Export workbook
            </Button>
          </div>
        </Card>
      </div>

      <section aria-labelledby="data-imports" className="space-y-3">
        <h2 id="data-imports" className="text-2xs font-semibold uppercase tracking-wider text-fg-muted">
          Import
        </h2>
        <div className="grid grid-cols-1 gap-grid md:grid-cols-2">
          <ModuleActionCard to="/students/import" icon={Upload} title="Import students" description="From an Excel or CSV file." />
          <ModuleActionCard to="/users/new" icon={UserPlus} title="Add users in bulk" description="Accounts from records or a file." />
          <ModuleActionCard to="/teachers/new" icon={Users} title="Add teachers" description="With details read from a CV." />
        </div>
      </section>

      <SettingsCard title="Data retention" icon={Archive}>
        <SettingRow settingKey="data.retention" stacked group edited={"data.retention" in draft.patch} error={draft.issueFor("data.retention")?.message}>
          <div className="grid gap-3 sm:grid-cols-2">
            {RETENTION.map((r) => (
              <label key={r.id} className="flex items-center justify-between gap-3 rounded-control border border-border px-3 py-2 text-sm text-fg">
                {r.label}
                <span className="flex items-center gap-2">
                  <Input type="number" min={r.min} className="w-24 text-right" value={Number.isNaN(retention[r.id]) ? "" : retention[r.id]} onChange={(e) => draft.set("data.retention", { ...retention, [r.id]: e.target.value === "" ? Number.NaN : Number(e.target.value) })} />
                  days
                </span>
              </label>
            ))}
          </div>
        </SettingRow>
        <SettingField draft={draft} field="data.notificationDays" min={30} max={3650} suffix="days" />
      </SettingsCard>

      <div data-setting="data.consents" className="setting-row relative">
        <Card title="Parent consent records" icon={ShieldCheck} subtitle="Privacy">
          <DataTable
            caption="Parent consent records"
            rows={consents}
            rowKey={(c) => c.id}
            pageSize={8}
            cardsOnPhone
            empty={{ title: "No consent records" }}
            columns={[
              { key: "parent", header: "Parent", card: "title", render: (c) => c.parent },
              { key: "student", header: "Student", render: (c) => c.student },
              { key: "consent", header: "Consent for", render: (c) => CONSENT[c.consent] },
              { key: "given", header: "Answer", render: (c) => <StatusChip tone={c.given ? "success" : "neutral"}>{c.given ? "Agreed" : "Declined"}</StatusChip> },
              { key: "at", header: "Recorded", render: (c) => format.date(c.at) },
            ]}
          />
        </Card>
      </div>

      <div data-setting="data.deletionRequests" className="setting-row relative">
        <Card title="Data deletion requests" icon={ShieldAlert} subtitle="Privacy">
          <DataTable
            caption="Data deletion requests"
            rows={requests}
            rowKey={(r) => r.id}
            cardsOnPhone
            empty={{ title: "No requests" }}
            columns={[
              { key: "who", header: "Requested by", card: "title", render: (r) => r.requester },
              { key: "about", header: "About", render: (r) => r.about },
              { key: "at", header: "Requested", render: (r) => format.date(r.requestedAt) },
              { key: "status", header: "Status", render: (r) => <StatusChip tone={REQUEST_STATUS[r.status].tone}>{REQUEST_STATUS[r.status].label}</StatusChip> },
              {
                key: "set",
                header: "Change status",
                render: (r) => (
                  <Dropdown
                    label="Status"
                    value={r.status}
                    onSelect={(next) => next !== r.status && withTwoStep("settings.data.edit", () => status.mutate({ id: r.id, status: next }))}
                    items={(Object.keys(REQUEST_STATUS) as DeletionRequest["status"][]).map((s) => ({ value: s, label: REQUEST_STATUS[s].label }))}
                    trigger={
                      <Button size="xs" variant="outline" shape="pill" aria-label={`Change the status of the request about ${r.about}`}>
                        {REQUEST_STATUS[r.status].label}
                        <ChevronDown aria-hidden />
                      </Button>
                    }
                  />
                ),
              },
            ]}
          />
        </Card>
      </div>

      <DraftBar draft={draft} permission="settings.data.edit" successMessage="Backup and retention settings saved." />
    </>
  );
}
