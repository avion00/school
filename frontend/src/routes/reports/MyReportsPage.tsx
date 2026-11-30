import { formatTime } from "@/lib/format";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Bookmark, CalendarClock, Download, Eye, FileSpreadsheet, FileText, Info, Pencil, Pin, Plus, Settings, Trash2, Users } from "lucide-react";
import { toast } from "sonner";

import { SchoolEmblem } from "@/components/exams/SchoolEmblem";
import { FORMAT_LABEL, formatDay, formatStamp, lastRun } from "@/components/reports/meta";
import { ScheduleDialog } from "@/components/reports/ReportDialogs";
import { ReportPageSheet, ReportPrintSheet } from "@/components/reports/ReportDocument";
import { ReportsPage } from "@/components/reports/ReportsPage";
import { ScheduledReportRow } from "@/components/reports/ScheduledReportRow";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { IconTile } from "@/components/ui/IconTile";
import { ListItem, ListSkeleton } from "@/components/ui/ListItem";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { useExportReport } from "@/hooks/reports/useExportReport";
import {
  useBuildPack, useDeleteSaved, useDeleteSchedule, useDownloads, useMonthlyPack, useRedownload, useRunSchedule, useSavedReports, useSavePack, useSaveSchedule, useSchedules, useShares, useToggleSchedule,
} from "@/hooks/reports/useReports";
import { useSchoolDocumentProfile } from "@/hooks/useSchoolDocumentProfile";
import { useUrlState } from "@/hooks/useUrlState";
import { useAuth } from "@/lib/auth";
import { formatBytes } from "@/lib/format";
import { fadeIn } from "@/lib/motion";
import { reportPath } from "@/lib/reports/filters";
import { pagesOf } from "@/lib/reports/runner";
import type { DownloadRecord, MonthlyPack, ReportResult, ReportScheduleEntry, SavedReport, SharedReport } from "@/types/reports";

type Tab = "saved" | "scheduled" | "shared" | "downloads";

const CLOCK = { format: (d: Date) => formatTime(d) };
const sentLabel = (iso: string) => (new Date(iso).toDateString() === new Date().toDateString() ? `today ${CLOCK.format(new Date(iso))}` : formatDay(iso));

/* ── Monthly School Pack ──────────────────────────────────────────────── */

function PackCard({ onPreview, previewing, onEdit }: { onPreview: () => void; previewing: boolean; onEdit: (pack: MonthlyPack) => void }) {
  const query = useMonthlyPack();
  const profile = useSchoolDocumentProfile();
  return (
    <Card variant="highlighted" className="p-card">
      <AsyncContent query={query} inverse compact skeleton={<Skeleton className="h-28 w-full rounded-tile bg-surface/20" />}>
        {(pack) => {
          if (!pack) return null;
          return (
            <div className="flex flex-wrap items-center gap-5">
              <Pin className="h-5 w-5 self-start" aria-label="Pinned" />
              <div aria-hidden className="hidden w-28 flex-col items-center gap-2 rounded-control bg-surface p-3 text-center text-fg shadow-pop sm:flex">
                <SchoolEmblem className="w-7" />
                <span className="text-2xs font-semibold">{profile.data?.name}</span>
                <span className="w-full border-t border-border pt-2 text-xs font-semibold">Monthly Report</span>
                <span className="text-2xs text-fg-muted">{pack.monthLabel}</span>
              </div>
              <div className="min-w-0 flex-1 basis-72 space-y-3">
                <h2 className="text-2xl font-semibold">{pack.title}</h2>
                <ul className="flex flex-wrap gap-2" aria-label="Contents">
                  {pack.sections.filter((s) => s.included).map((s) => (
                    <li key={s.id} className="rounded-pill bg-surface px-3 py-1 text-xs font-medium text-fg">
                      {s.label}
                    </li>
                  ))}
                </ul>
                <p className="flex items-start gap-2 text-sm">
                  <Settings className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  {pack.scheduleId ? `Auto · sent ${pack.scheduleLabel.toLowerCase()} to ${pack.recipients.join(" and ")}` : "Not sent automatically"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" shape="pill" loading={previewing} onClick={onPreview} className="bg-surface text-fg hover:bg-surface-muted">
                  <Eye aria-hidden /> Preview
                </Button>
                <Button permission="reports.edit" variant="ghost" shape="pill" onClick={() => onEdit(pack)} className="border border-primary-foreground/40 text-primary-foreground hover:bg-surface/15 hover:text-primary-foreground">
                  <Pencil aria-hidden /> Edit contents
                </Button>
              </div>
            </div>
          );
        }}
      </AsyncContent>
    </Card>
  );
}

function EditPackDialog({ pack, onClose }: { pack: MonthlyPack; onClose: () => void }) {
  const [chosen, setChosen] = useState(() => pack.sections.filter((s) => s.included).map((s) => s.id as string));
  const save = useSavePack();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle>Edit contents</DialogTitle>
          <DialogDescription>The summary page is always included. Choose what follows it.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {pack.sections.map((s) => (
            <label key={s.id} className="flex items-center gap-2.5 text-sm text-fg">
              <Checkbox checked={chosen.includes(s.id)} onCheckedChange={(on) => setChosen((c) => (on ? [...c, s.id] : c.filter((id) => id !== s.id)))} />
              {s.label}
            </label>
          ))}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" shape="pill" onClick={onClose}>
            Cancel
          </Button>
          <Button permission="reports.edit" shape="pill" loading={save.isPending} onClick={() => save.mutate(chosen, { onSuccess: () => { toast.success("Pack updated."); onClose(); } })}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PackPreview({ results, onClose, onPrint }: { results: ReportResult[]; onClose: () => void; onPrint: () => void }) {
  const profile = useSchoolDocumentProfile();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto rounded-card border-border bg-surface">
        <DialogHeader>
          <DialogTitle>Monthly School Pack</DialogTitle>
          <DialogDescription>The first page of each part. Printing includes every page.</DialogDescription>
        </DialogHeader>
        {profile.data &&
          results.map((r) => (
            <div key={r.reportId} className="overflow-x-auto rounded-tile border border-border p-5">
              <div className="min-w-[40rem]">
                <ReportPageSheet result={r} profile={profile.data!} page={0} pages={pagesOf(r)} />
              </div>
            </div>
          ))}
        <DialogFooter className="gap-2">
          <Button variant="outline" shape="pill" onClick={onClose}>
            Close
          </Button>
          <Button permission="reports.export" shape="pill" onClick={onPrint}>
            <Download aria-hidden /> Download PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── Lists ────────────────────────────────────────────────────────────── */

function SavedList() {
  const query = useSavedReports();
  const remove = useDeleteSaved();
  const [deleting, setDeleting] = useState<SavedReport | null>(null);
  return (
    <Card title="Saved" icon={Bookmark}>
      <AsyncContent query={query} skeleton={<ListSkeleton rows={5} />} empty={{ title: "Nothing saved yet", description: "Choose “Save” on any report.", icon: Bookmark }}>
        {(list) => (
          <ul>
            {list.map((s) => (
              <li key={s.id}>
                <ListItem
                  divided
                  leading={<IconTile icon={s.spec ? Pencil : FileText} />}
                  title={s.name}
                  subtitle={`${s.spec ? "Your own report" : "Saved choices"} · ${lastRun(s.lastRunAt)}`}
                  trailing={
                    <div className="flex items-center gap-2">
                      <Button asChild variant="outline-primary" size="sm" shape="pill">
                        <Link to={reportPath(s.reportId, s.filters)} aria-label={`Run ${s.name}`}>
                          Run
                        </Link>
                      </Button>
                      {s.spec && (
                        <Button asChild variant="ghost" size="sm" shape="pill">
                          <Link to={`/reports/builder/${s.id}`} aria-label={`Edit ${s.name}`}>
                            Edit
                          </Link>
                        </Button>
                      )}
                      <IconButton icon={Trash2} size="sm" label={`Remove ${s.name}`} onClick={() => setDeleting(s)} />
                    </div>
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </AsyncContent>
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        variant="danger"
        title={`Remove “${deleting?.name ?? ""}”?`}
        description={deleting?.spec ? "The report and its schedules are deleted." : "It leaves your saved list. The report stays in the library."}
        confirmLabel="Remove"
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => toast.success(`${deleting.name} removed.`), onSettled: () => setDeleting(null) })}
      />
    </Card>
  );
}

function ScheduleList() {
  const query = useSchedules();
  const toggle = useToggleSchedule();
  const run = useRunSchedule();
  const remove = useDeleteSchedule();
  const save = useSaveSchedule();
  const navigate = useNavigate();
  const [editing, setEditing] = useState<ReportScheduleEntry | null>(null);
  const [deleting, setDeleting] = useState<ReportScheduleEntry | null>(null);
  const send = (s: ReportScheduleEntry) => run.mutate(s.id, { onSuccess: () => toast.success(`${s.name} sent to ${s.recipients.join(", ")}.`) });
  return (
    <Card title="Scheduled" icon={CalendarClock}>
      <AsyncContent query={query} skeleton={<ListSkeleton rows={6} />} empty={{ title: "Nothing scheduled", description: "Choose “Schedule” on any report.", icon: CalendarClock }}>
        {(list) => (
          <div>
            {list.map((s) => {
              // Communication's own summary is managed on its page.
              const external = s.module === "communication";
              const failed = s.lastStatus === "failed";
              return (
                <ScheduledReportRow
                  key={s.id}
                  name={s.name}
                  recipient={s.recipients.join(", ")}
                  recipients={s.recipients}
                  scheduleLabel={s.scheduleLabel}
                  formats={s.formats.map((f) => FORMAT_LABEL[f])}
                  icon={s.icon}
                  enabled={s.enabled}
                  pausable
                  status={
                    failed
                      ? { label: "Failed", tone: "danger" }
                      : s.lastRunAt
                        ? { label: `Sent ✓ ${sentLabel(s.lastRunAt)}`, tone: "success" }
                        : { label: "Not sent yet", tone: "neutral" }
                  }
                  onRetry={failed ? () => send(s) : undefined}
                  retrying={run.isPending && run.variables === s.id}
                  onToggle={() => toggle.mutate({ id: s.id, enabled: !s.enabled }, { onSuccess: () => toast.success(`${s.name} ${s.enabled ? "paused" : "will send automatically"}.`) })}
                  onRun={external ? () => navigate("/communication/automations") : () => send(s)}
                  onEdit={external ? () => navigate("/communication/automations") : () => setEditing(s)}
                  onDelete={external ? undefined : () => setDeleting(s)}
                />
              );
            })}
          </div>
        )}
      </AsyncContent>
      {editing && (
        <ScheduleDialog
          reportId={editing.reportId}
          reportName={editing.name}
          filters={editing.filters}
          editing={editing}
          pending={save.isPending}
          onClose={() => setEditing(null)}
          onSave={(input) => save.mutate(input, { onSuccess: () => { toast.success("Schedule updated."); setEditing(null); } })}
        />
      )}
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        variant="danger"
        title={`Delete “${deleting?.name ?? ""}”?`}
        description="It stops sending. You can schedule the report again at any time."
        confirmLabel="Delete"
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => toast.success(`${deleting.name} deleted.`), onSettled: () => setDeleting(null) })}
      />
    </Card>
  );
}

function SharedList({ compact }: { compact?: boolean }) {
  const query = useShares();
  return (
    <Card title="Shared with me" icon={Users} iconStyle={compact ? "tile" : "plain"}>
      <AsyncContent query={query} compact={compact} skeleton={<ListSkeleton rows={compact ? 2 : 4} />} empty={{ title: "Nothing shared yet", icon: Users }}>
        {(list) => {
          const mine = list.filter((s: SharedReport) => s.sharedBy !== "You");
          return (
            <ul>
              {(compact ? mine.slice(0, 2) : list).map((s) => (
                <li key={s.id}>
                  <ListItem
                    divided
                    leading={<IconTile icon={FileText} tone="violet" />}
                    title={s.name}
                    subtitle={s.sharedBy === "You" ? `You shared this with ${s.sharedWith.join(", ")}` : `Shared by ${s.sharedBy}, ${s.sharedByRole} · ${formatDay(s.sharedAt)}`}
                    trailing={
                      <Button asChild variant="outline-primary" size="sm" shape="pill">
                        <Link to={reportPath(s.reportId, s.filters)} aria-label={`Open ${s.name}`}>
                          Open
                        </Link>
                      </Button>
                    }
                  />
                </li>
              ))}
            </ul>
          );
        }}
      </AsyncContent>
    </Card>
  );
}

function DownloadList({ compact, onAgain, busyId }: { compact?: boolean; onAgain: (d: DownloadRecord) => void; busyId: string | null }) {
  const query = useDownloads();
  return (
    <Card title={compact ? "Recent Downloads" : "Downloads"} icon={Download} iconStyle={compact ? "tile" : "plain"}>
      <AsyncContent query={query} compact={compact} skeleton={<ListSkeleton rows={4} />} empty={{ title: "No downloads yet", icon: Download }}>
        {(list) => (
          <ul>
            {(compact ? list.slice(0, 4) : list).map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-border py-2.5 last:border-b-0">
                <IconTile icon={d.format === "pdf" ? FileText : FileSpreadsheet} tone={d.format === "pdf" ? "danger" : "success"} size="sm" />
                <div className="min-w-0 flex-1 basis-32">
                  <p className="truncate text-sm font-medium text-fg" title={d.fileName}>
                    {d.fileName}
                  </p>
                  <p className="truncate text-xs text-fg-muted">
                    {formatBytes(d.sizeBytes)} · {compact ? formatDay(d.at) : formatStamp(d.at)}
                  </p>
                </div>
                <Button permission="reports.export" variant="outline-primary" size="xs" shape="pill" className="ml-auto" loading={busyId === d.id} onClick={() => onAgain(d)}>
                  Download again
                </Button>
              </li>
            ))}
          </ul>
        )}
      </AsyncContent>
      <p className="mt-3 flex items-center gap-2 text-xs text-fg-muted">
        <Info className="h-4 w-4" aria-hidden /> Files are kept for 90 days.
      </p>
    </Card>
  );
}

/* ── Page ─────────────────────────────────────────────────────────────── */

/** /reports/mine: saved reports, schedules, shares and downloads in one place. */
export function MyReportsPage() {
  const [url, setUrl] = useUrlState({ tab: "scheduled" });
  const tab: Tab = (["saved", "scheduled", "shared", "downloads"] as const).find((t) => t === url.tab) ?? "scheduled";
  const saved = useSavedReports();
  const schedules = useSchedules();
  const shares = useShares();
  const { hasPermission } = useAuth();
  const build = useBuildPack();
  const redownload = useRedownload();
  const { exportAs, printReports, printing, sheets } = useExportReport();
  const profile = useSchoolDocumentProfile();
  const [preview, setPreview] = useState<ReportResult[] | null>(null);
  const [editing, setEditing] = useState<MonthlyPack | null>(null);

  const again = (d: DownloadRecord) =>
    redownload.mutate(d, {
      onSuccess: (result) => {
        if (result) void exportAs(result, d.format);
      },
    });
  const busyId = redownload.isPending ? (redownload.variables?.id ?? null) : null;
  const admin = hasPermission("superuser");

  return (
    <ReportsPage
      crumbs={[{ label: "My Reports" }]}
      title="My Reports"
      description="Your saved reports, schedules and downloads in one place."
      actions={
        <Button asChild size="lg" shape="pill">
          <Link to="/reports/builder">
            <Plus aria-hidden /> Create Custom Report
          </Link>
        </Button>
      }
    >
      {admin && <PackCard previewing={build.isPending} onPreview={() => build.mutate(undefined, { onSuccess: (r) => setPreview(r) })} onEdit={setEditing} />}
      <div className="max-w-full overflow-x-auto pb-1">
        <SegmentedControl<Tab>
          ariaLabel="My reports"
          variant="pills"
          size="lg"
          value={tab}
          onChange={(t) => setUrl({ tab: t })}
          options={[
            { value: "saved", label: "Saved", icon: Bookmark, count: saved.data?.length },
            { value: "scheduled", label: "Scheduled", icon: CalendarClock, count: schedules.data?.length },
            { value: "shared", label: "Shared with me", icon: Users, count: shares.data?.filter((s) => s.sharedBy !== "You").length },
            { value: "downloads", label: "Downloads", icon: Download },
          ]}
        />
      </div>
      <div className="grid grid-cols-1 items-start gap-grid xl:grid-cols-main-aside">
        <motion.div key={tab} variants={fadeIn} initial="hidden" animate="show" className="min-w-0">
          {tab === "saved" && <SavedList />}
          {tab === "scheduled" && <ScheduleList />}
          {tab === "shared" && <SharedList />}
          {tab === "downloads" && <DownloadList onAgain={again} busyId={busyId} />}
        </motion.div>
        <aside className="min-w-0 space-y-grid">
          {tab !== "downloads" && <DownloadList compact onAgain={again} busyId={busyId} />}
          {tab !== "shared" && <SharedList compact />}
        </aside>
      </div>

      {preview && (
        <PackPreview
          results={preview}
          onClose={() => setPreview(null)}
          onPrint={() => {
            printReports(preview);
            setPreview(null);
          }}
        />
      )}
      {editing && <EditPackDialog pack={editing} onClose={() => setEditing(null)} />}
      {printing && profile.data && sheets.length > 0 && <ReportPrintSheet results={sheets} profile={profile.data} />}
    </ReportsPage>
  );
}
