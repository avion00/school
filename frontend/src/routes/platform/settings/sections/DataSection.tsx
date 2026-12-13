import { useMemo, useState } from "react";
import { Archive, Check, DatabaseBackup, FileLock2, Globe2, History, Lock, ShieldCheck, X } from "lucide-react";

import { act, useOps } from "@/components/platform/settings/opsHooks";
import { PlatformField } from "@/components/platform/settings/PlatformField";
import { PlatformSectionHeading } from "@/components/platform/settings/PlatformSectionHeading";
import { useCanEditPlatformSection, usePlatformPermission } from "@/components/platform/settings/usePlatformSettings";
import { SettingsCard } from "@/components/settings/module/SettingRow";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatBytes, formatDate, timeAgo } from "@/lib/format";
import { backUpAllNow, backupRuns, decidePrivacy } from "@/services/platform/platformOpsService";
import type { BackupRun, PrivacyRequest } from "@/services/platform/platformOpsStore";
import { findSchool } from "@/services/platform/platformStore";

const schoolName = (id: string) => findSchool(id)?.name ?? id;

function BackupsCard() {
  const { backups } = useOps();
  const can = usePlatformPermission();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- backups is the trigger: re-read after a run.
  const runs = useMemo(() => backupRuns(), [backups]);
  const failed = runs.filter((r) => r.status === "failed").length;
  const run = () => {
    setConfirming(false);
    setBusy(true);
    window.setTimeout(() => {
      act(() => {
        const done = backUpAllNow();
        const bad = done.filter((r) => r.status === "failed").length;
        if (bad) throw new Error(`Backed up ${done.length - bad} schools. ${bad} failed; the platform team is notified.`);
      }, `All ${runs.length} schools backed up.`);
      setBusy(false);
    }, 30);
  };
  const columns: DataTableColumn<BackupRun>[] = [
    { key: "school", header: "School", card: "title", render: (r) => <span className="font-medium text-fg">{schoolName(r.schoolId)}</span>, sortValue: (r) => schoolName(r.schoolId) },
    { key: "at", header: "Last backup", render: (r) => <span className="whitespace-nowrap text-xs text-fg-muted">{timeAgo(r.at)}</span>, sortValue: (r) => r.at },
    { key: "size", header: "Size", render: (r) => <span className="tabular text-xs text-fg-muted">{r.sizeBytes ? formatBytes(r.sizeBytes) : "—"}</span>, sortValue: (r) => r.sizeBytes, showFrom: 640 },
    { key: "status", header: "Status", render: (r) => <StatusChip tone={r.status === "ok" ? "success" : r.status === "failed" ? "danger" : "info"} dot>{r.status === "ok" ? "Done" : r.status === "failed" ? "Failed" : "Running"}</StatusChip> },
  ];
  return (
    <Card
      title="Last backup per school"
      icon={Archive}
      subtitle={failed ? `${failed} ${failed === 1 ? "school" : "schools"} failed last time.` : "Every school's last backup worked."}
      className="p-card"
      wrapHeader
      actions={
        can("platform.settings.edit") && (
          <Button size="sm" variant="outline" onClick={() => setConfirming(true)} loading={busy}>
            <DatabaseBackup aria-hidden />
            Back up all now
          </Button>
        )
      }
    >
      <DataTable caption="Backups" columns={columns} rows={runs} rowKey={(r) => r.schoolId} cardsOnPhone />
      <ConfirmDialog open={confirming} onOpenChange={setConfirming} icon={DatabaseBackup} title={`Back up all ${runs.length} schools now?`} description="Each school gets the same full copy it can download from Settings › Data & Backup. Schools can keep working." confirmLabel="Back up now" onConfirm={run} />
    </Card>
  );
}

const KIND = { export: "Data export", deletion: "Deletion" } as const;
const PSTATUS = { open: ["warning", "Waiting"], approved: ["info", "Approved"], rejected: ["neutral", "Rejected"], done: ["success", "Done"] } as const;

function PrivacyCard() {
  const { privacy } = useOps();
  const canEdit = useCanEditPlatformSection("data");
  const [deciding, setDeciding] = useState<{ request: PrivacyRequest; status: "approved" | "rejected" | "done" } | null>(null);
  const open = privacy.filter((r) => r.status === "open").length;
  const columns: DataTableColumn<PrivacyRequest>[] = [
    {
      key: "who",
      header: "Request",
      card: "title",
      render: (r) => (
        <div className="min-w-0">
          <p className="font-medium text-fg">
            {KIND[r.kind]} · {r.person ?? "Whole school"}
          </p>
          <p className="text-xs text-fg-muted">{schoolName(r.schoolId)}</p>
        </div>
      ),
    },
    { key: "note", header: "Note", render: (r) => <span className="line-clamp-2 text-xs text-fg-muted">{r.note || "—"}</span>, showFrom: 900 },
    { key: "due", header: "Due", render: (r) => <span className="whitespace-nowrap text-xs text-fg-muted">{formatDate(r.dueAt)}</span>, sortValue: (r) => r.dueAt, showFrom: 640 },
    { key: "status", header: "Status", render: (r) => <StatusChip tone={PSTATUS[r.status][0]} dot>{PSTATUS[r.status][1]}</StatusChip> },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      render: (r) =>
        !canEdit ? null : r.status === "open" ? (
          <div className="flex justify-end gap-1.5">
            <Button size="xs" variant="outline" onClick={() => setDeciding({ request: r, status: "rejected" })}>
              <X aria-hidden />
              Reject
            </Button>
            <Button size="xs" onClick={() => setDeciding({ request: r, status: "approved" })}>
              <Check aria-hidden />
              Approve
            </Button>
          </div>
        ) : r.status === "approved" ? (
          <Button size="xs" variant="outline" onClick={() => setDeciding({ request: r, status: "done" })}>
            Mark done
          </Button>
        ) : null,
    },
  ];
  const verb = deciding?.status === "approved" ? "Approve" : deciding?.status === "rejected" ? "Reject" : "Mark done";
  return (
    <Card title="Privacy requests" icon={FileLock2} subtitle={open ? `${open} waiting. Answer within 30 days.` : "Requests from schools to export or delete personal data."} className="p-card" wrapHeader>
      <DataTable caption="Privacy requests" columns={columns} rows={privacy} rowKey={(r) => r.id} cardsOnPhone empty={{ title: "No requests", description: "Schools send them from Settings › Data & Backup." }} />
      <ConfirmDialog
        open={!!deciding}
        onOpenChange={(o) => !o && setDeciding(null)}
        icon={deciding?.status === "rejected" ? X : Check}
        title={deciding ? `${verb} this ${KIND[deciding.request.kind].toLowerCase()}?` : ""}
        description={deciding ? (deciding.status === "approved" ? `${schoolName(deciding.request.schoolId)} is told it's approved. Mark it done once the ${deciding.request.kind === "export" ? "file is sent" : "data is erased"}.` : deciding.status === "rejected" ? "The school is told it was rejected. Add the reason in the note when you reply." : "The request is closed and kept in the audit log.") : undefined}
        confirmLabel={verb}
        variant={deciding?.status === "rejected" ? "danger" : "default"}
        onConfirm={() => {
          if (deciding) act(() => decidePrivacy(deciding.request.id, deciding.status), `${verb === "Mark done" ? "Marked done" : `${verb}d`}.`);
          setDeciding(null);
        }}
      />
    </Card>
  );
}

export function DataSection() {
  return (
    <>
      <PlatformSectionHeading section="data" />
      <SettingsCard title="Backup schedule" icon={DatabaseBackup} subtitle="Backups run every night for every school.">
        <PlatformField field="data.backupTime" />
        <PlatformField field="data.keepDaily" />
        <PlatformField field="data.keepWeekly" />
        <PlatformField field="data.keepMonthly" />
      </SettingsCard>
      <BackupsCard />
      <SettingsCard title="Restoring" icon={History}>
        <PlatformField field="data.restoreBy" />
        <PlatformField field="data.restoreApproval" />
      </SettingsCard>
      <SettingsCard title="How long data is kept" icon={Archive} subtitle="Minimums apply to every school; schools may keep data longer.">
        <PlatformField field="data.auditYears" />
        <PlatformField field="data.financeYears" />
        <PlatformField field="data.loginHistoryDays" />
        <PlatformField field="data.messagesDays" />
        <PlatformField field="data.deletedSchoolDays" />
      </SettingsCard>
      <PrivacyCard />
      <SettingsCard title="Privacy notices" icon={ShieldCheck}>
        <PlatformField field="data.processingSummary" as="textarea" stacked />
        <PlatformField field="data.consentText" as="textarea" stacked />
      </SettingsCard>
      <SettingsCard title="Hosting" icon={Globe2}>
        <PlatformField field="data.residency" as="textarea" stacked help="Shown on the legal pages and to schools." />
        <div className="flex items-start gap-3 py-4">
          <Lock aria-hidden className="mt-0.5 h-4 w-4 text-fg-muted" />
          <p className="text-xs text-fg-muted">Data is encrypted when stored and when sent. Backups are encrypted with separate keys. These are facts about the hosting, not settings.</p>
        </div>
      </SettingsCard>
    </>
  );
}
