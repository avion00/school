import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown, ArrowUp, BarChart3, Bookmark, CalendarClock, Download, Eye, FileText, Layers, Mail, MoreVertical, Pencil, Pin, Play, Plus, RotateCcw, Search, Send, Trash2, Users, type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import { useCan } from "@/components/access/useAccess";
import { SchoolEmblem } from "@/components/exams/SchoolEmblem";
import { FORMAT_LABEL, formatDay, formatStamp, lastRun } from "@/components/reports/meta";
import { ScheduleDialog } from "@/components/reports/ReportDialogs";
import { ReportPageSheet, ReportPrintSheet } from "@/components/reports/ReportDocument";
import { ReportsPage } from "@/components/reports/ReportsPage";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { PersonAvatar } from "@/components/ui/avatar";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Dropdown } from "@/components/ui/Dropdown";
import { SearchField } from "@/components/ui/FilterBar";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { IconTile } from "@/components/ui/IconTile";
import { Input } from "@/components/ui/input";
import { ListSkeleton } from "@/components/ui/ListItem";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useExportReport } from "@/hooks/reports/useExportReport";
import {
  useBuildPack, useDeleteSaved, useDeleteSchedule, useDownloads, useMonthlyPack, useRedownload, useRunSchedule, useSavedReports, useSavePack, useSaveSchedule, useSchedules, useShares, useToggleSchedule,
} from "@/hooks/reports/useReports";
import { useSchoolDocumentProfile } from "@/hooks/useSchoolDocumentProfile";
import { useUrlState } from "@/hooks/useUrlState";
import { useAuth } from "@/lib/auth";
import { formatBytes, formatTime } from "@/lib/format";
import { fadeIn } from "@/lib/motion";
import { reportPath } from "@/lib/reports/filters";
import { pagesOf } from "@/lib/reports/runner";
import { cn } from "@/lib/utils";
import type { DownloadRecord, MonthlyPack, PackSection, ReportResult, ReportScheduleEntry, SavedReport, SharedReport } from "@/types/reports";

type Tab = "saved" | "scheduled" | "shared" | "downloads";

const HINT: Record<Tab, string> = {
  saved: "Reports you saved with your choices, ready to run again.",
  scheduled: "Reports that send themselves. Switch one off to pause it.",
  shared: "Reports colleagues shared with you, and ones you shared.",
  downloads: "Every file you downloaded in the last 90 days.",
};
const SCHEDULE_ICON: Record<string, LucideIcon> = { chart: BarChart3, file: FileText, users: Users, mail: Mail };

const sentLabel = (iso: string) => (new Date(iso).toDateString() === new Date().toDateString() ? `today ${formatTime(new Date(iso))}` : formatDay(iso));
const matches = (q: string, ...text: string[]) => !q || text.some((t) => t.toLowerCase().includes(q.toLowerCase()));
const noMatch = (q: string) => ({ title: `Nothing matches “${q}”`, description: "Try another name.", icon: Search });
/** A cover page, then about two pages a part. */
const pageEstimate = (parts: number) => 1 + parts * 2;

/* ── Monthly School Pack ──────────────────────────────────────────────── */

/** A small stack of printed pages, the pack's cover on top; it lifts on hover. */
function PackCover({ monthLabel, school }: { monthLabel: string; school: string }) {
  return (
    <motion.div aria-hidden className="relative hidden h-44 w-36 shrink-0 sm:block" initial="rest" whileHover="lift" animate="rest">
      <motion.span variants={{ rest: { rotate: -8, x: -10, y: 6 }, lift: { rotate: -12, x: -18, y: 8 } }} className="absolute inset-0 rounded-[10px] bg-primary-foreground/25" />
      <motion.span variants={{ rest: { rotate: 5, x: 8, y: 3 }, lift: { rotate: 9, x: 16, y: 2 } }} className="absolute inset-0 rounded-[10px] bg-primary-foreground/45" />
      <motion.div
        variants={{ rest: { y: 0, rotate: 0 }, lift: { y: -6, rotate: -1 } }}
        transition={{ type: "spring", stiffness: 300, damping: 22 }}
        className="absolute inset-0 flex flex-col rounded-[10px] bg-surface p-3 text-fg shadow-pop"
      >
        <div className="flex items-center gap-1.5">
          <SchoolEmblem className="w-5" />
          <span className="line-clamp-2 text-[9px] font-semibold leading-tight">{school}</span>
        </div>
        <span className="mt-2.5 text-[11px] font-bold leading-tight">Monthly Report</span>
        <span className="text-[9px] text-fg-muted">{monthLabel}</span>
        <div className="mt-auto flex h-10 items-end gap-1">
          {[55, 80, 45, 95, 70, 60].map((h, i) => (
            <span key={i} className={cn("flex-1 rounded-t-[2px]", i === 3 ? "bg-primary" : "bg-primary/30")} style={{ height: `${h}%` }} />
          ))}
        </div>
        <div className="mt-2 space-y-1">
          <span className="block h-1 w-full rounded-pill bg-surface-muted" />
          <span className="block h-1 w-3/4 rounded-pill bg-surface-muted" />
        </div>
      </motion.div>
    </motion.div>
  );
}

function PackBanner({ onPreview, previewing, onEdit }: { onPreview: () => void; previewing: boolean; onEdit: (pack: MonthlyPack) => void }) {
  const query = useMonthlyPack();
  const profile = useSchoolDocumentProfile();
  return (
    <Card variant="highlighted" className="overflow-hidden p-0">
      <AsyncContent query={query} inverse compact skeleton={<Skeleton className="m-card h-40 rounded-tile bg-surface/20" />}>
        {(pack) => {
          if (!pack) return null;
          const parts = pack.sections.filter((s) => s.included);
          const facts = [
            { label: "Parts", value: `${parts.length} of ${pack.sections.length}`, icon: Layers },
            { label: "Length", value: `About ${pageEstimate(parts.length)} pages`, icon: FileText },
            { label: "Sent", value: pack.scheduleId ? pack.scheduleLabel : "Not sent automatically", icon: CalendarClock },
            { label: "To", value: pack.recipients.length ? pack.recipients.join(", ") : "No one yet", icon: Users },
          ];
          return (
            <>
              <div className="flex flex-wrap items-center gap-x-8 gap-y-5 p-card sm:px-8 sm:py-7">
                <PackCover monthLabel={pack.monthLabel} school={profile.data?.name ?? ""} />
                <div className="min-w-0 flex-1 basis-80 space-y-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-primary-foreground/75">
                    <Pin className="h-3.5 w-3.5" aria-hidden /> Pinned · {pack.monthLabel}
                  </p>
                  <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{pack.title}</h2>
                  <ul className="flex flex-wrap gap-2" aria-label="Contents">
                    {parts.map((s, i) => (
                      <motion.li
                        key={s.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.04 * i }}
                        className="rounded-pill bg-surface px-3 py-1 text-xs font-semibold text-fg shadow-sm"
                      >
                        {s.label}
                      </motion.li>
                    ))}
                  </ul>
                  {pack.note && <p className="max-w-2xl text-sm italic text-primary-foreground/85">“{pack.note}”</p>}
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <Button variant="secondary" size="lg" shape="pill" loading={previewing} onClick={onPreview} className="bg-surface text-fg shadow-sm hover:bg-surface-muted">
                    <Eye aria-hidden /> Preview
                  </Button>
                  <Button permission="reports.edit" variant="ghost" size="lg" shape="pill" onClick={() => onEdit(pack)} className="border border-primary-foreground/40 text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground">
                    <Pencil aria-hidden /> Edit contents
                  </Button>
                </div>
              </div>
              <dl className="grid grid-cols-2 border-t border-primary-foreground/15 bg-black/10 text-primary-foreground md:grid-cols-4">
                {facts.map((f, i) => (
                  <div key={f.label} className={cn("flex min-w-0 items-center gap-3 px-card py-3.5 sm:px-8", i % 2 === 1 && "border-l border-primary-foreground/15", i === 2 && "border-t border-primary-foreground/15 md:border-l md:border-t-0", i === 3 && "border-t border-primary-foreground/15 md:border-t-0")}>
                    <f.icon className="h-4 w-4 shrink-0 text-primary-foreground/70" aria-hidden />
                    <div className="min-w-0">
                      <dt className="text-2xs font-medium uppercase tracking-wider text-primary-foreground/65">{f.label}</dt>
                      <dd className="truncate text-sm font-semibold first-letter:uppercase" title={f.value}>
                        {f.value}
                      </dd>
                    </div>
                  </div>
                ))}
              </dl>
            </>
          );
        }}
      </AsyncContent>
    </Card>
  );
}

/** Name, cover note, which parts and in what order, and when it's sent. */
function EditPackDialog({ pack, onClose }: { pack: MonthlyPack; onClose: () => void }) {
  const save = useSavePack();
  const schedules = useSchedules();
  const toggle = useToggleSchedule();
  const saveSchedule = useSaveSchedule();
  const [title, setTitle] = useState(pack.title);
  const [note, setNote] = useState(pack.note);
  const [order, setOrder] = useState<PackSection[]>(pack.sections);
  const [chosen, setChosen] = useState(() => pack.sections.filter((s) => s.included).map((s) => s.id as string));
  const [scheduling, setScheduling] = useState(false);
  const entry = schedules.data?.find((s) => s.id === pack.scheduleId) ?? null;
  const move = (i: number, d: -1 | 1) =>
    setOrder((list) => {
      const next = [...list];
      [next[i], next[i + d]] = [next[i + d], next[i]];
      return next;
    });
  const submit = () =>
    save.mutate(
      { title, note, order: order.map((s) => s.id), included: chosen },
      {
        onSuccess: (p) => {
          if (!p) return;
          toast.success(`${p.title} updated.`);
          onClose();
        },
      },
    );

  return (
    <>
      <Dialog open={!scheduling} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-w-2xl gap-6">
          <DialogHeader>
            <DialogTitle>Edit contents</DialogTitle>
            <DialogDescription>A summary cover page comes first. Choose the parts after it, their order, and when the pack is sent.</DialogDescription>
          </DialogHeader>

          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
              <FormField label="Name" required error={!title.trim() ? "Give the pack a name." : undefined}>
                <Input inputSize="lg" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
              </FormField>
              <div className="flex items-end">
                <span className="inline-flex h-11 items-center gap-2 rounded-control bg-primary-soft px-4 text-sm font-medium text-primary">
                  <FileText className="h-4 w-4" aria-hidden /> About {pageEstimate(chosen.length)} pages
                </span>
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-baseline justify-between">
                <p className="text-sm font-medium text-fg">Parts</p>
                <span className="text-xs text-fg-muted">
                  {chosen.length} of {order.length} included
                </span>
              </div>
              <ul className="divide-y divide-border/60 overflow-hidden rounded-tile border border-border/70">
                <li className="flex items-center gap-3 bg-surface-muted/50 px-4 py-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-pill bg-primary text-2xs font-bold text-primary-foreground">1</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-fg">Summary cover</span>
                    <span className="block text-xs text-fg-muted">The month at a glance. Always included.</span>
                  </span>
                </li>
                {order.map((s, i) => {
                  const on = chosen.includes(s.id);
                  const position = on ? 2 + order.slice(0, i).filter((x) => chosen.includes(x.id)).length : null;
                  return (
                    <motion.li
                      layout
                      transition={{ type: "spring", stiffness: 500, damping: 40 }}
                      key={s.id}
                      className={cn("flex items-center gap-3 px-4 py-3 transition-colors duration-fast", on ? "bg-surface" : "bg-surface-muted/30")}
                    >
                      <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-pill text-2xs font-bold", on ? "bg-primary-soft text-primary" : "bg-surface-muted text-fg-muted")}>{position ?? "–"}</span>
                      <Checkbox checked={on} aria-label={`Include ${s.label}`} onCheckedChange={(v) => setChosen((c) => (v ? [...c, s.id] : c.filter((id) => id !== s.id)))} />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block text-sm font-medium", on ? "text-fg" : "text-fg-muted")}>{s.label}</span>
                        {s.description && <span className="block truncate text-xs text-fg-muted">{s.description}</span>}
                      </span>
                      <IconButton icon={ArrowUp} size="sm" label={`Move ${s.label} up`} disabled={i === 0} onClick={() => move(i, -1)} />
                      <IconButton icon={ArrowDown} size="sm" label={`Move ${s.label} down`} disabled={i === order.length - 1} onClick={() => move(i, 1)} />
                    </motion.li>
                  );
                })}
              </ul>
              {!chosen.length && <p className="mt-2 text-xs text-danger">Keep at least one part in the pack.</p>}
            </div>

            <FormField label="Note on the cover" hint={`${note.length}/400 · Optional, e.g. a message from the principal.`}>
              <Textarea value={note} maxLength={400} rows={3} onChange={(e) => setNote(e.target.value)} placeholder="Attendance improved this month; fee follow-up continues for Classes 8–10." />
            </FormField>

            <section className="rounded-tile border border-border/60 bg-surface-muted/40 p-4">
              <div className="flex flex-wrap items-center gap-3">
                <CalendarClock className="h-4 w-4 text-primary" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-fg">Sent automatically</p>
                  <p className="text-xs text-fg-muted first-letter:uppercase">
                    {entry ? `${entry.scheduleLabel} · to ${entry.recipients.join(", ")} · ${entry.formats.map((f) => FORMAT_LABEL[f]).join(", ")}` : "Not scheduled yet."}
                  </p>
                </div>
                {entry && (
                  <Switch
                    checked={entry.enabled}
                    aria-label="Send automatically"
                    onCheckedChange={() => toggle.mutate({ id: entry.id, enabled: !entry.enabled }, { onSuccess: () => toast.success(entry.enabled ? "Automatic sending paused." : "The pack will send automatically.") })}
                  />
                )}
                <Button variant="outline" size="sm" shape="pill" disabled={!entry} onClick={() => setScheduling(true)}>
                  Change schedule
                </Button>
              </div>
            </section>
          </div>

          <DialogFooter>
            <Button variant="outline" shape="pill" onClick={onClose}>
              Cancel
            </Button>
            <Button permission="reports.edit" shape="pill" loading={save.isPending} disabled={!title.trim() || !chosen.length} onClick={submit}>
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {scheduling && entry && (
        <ScheduleDialog
          reportId={entry.reportId}
          reportName={entry.name}
          filters={entry.filters}
          editing={entry}
          pending={saveSchedule.isPending}
          onClose={() => setScheduling(false)}
          onSave={(input) =>
            saveSchedule.mutate(input, {
              onSuccess: () => {
                toast.success("Schedule updated.");
                setScheduling(false);
              },
            })
          }
        />
      )}
    </>
  );
}

function PackPreview({ results, onClose, onPrint }: { results: ReportResult[]; onClose: () => void; onPrint: () => void }) {
  const profile = useSchoolDocumentProfile();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl">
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
        <DialogFooter>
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

/* ── Tables ───────────────────────────────────────────────────────────── */

function RowMenu({ name, items, onSelect }: { name: string; items: { value: string; label: string; icon: LucideIcon; tone?: "danger"; separated?: boolean }[]; onSelect: (v: string) => void }) {
  return <Dropdown items={items} onSelect={onSelect} trigger={<IconButton icon={MoreVertical} size="sm" label={`More actions for ${name}`} />} />;
}

function SavedTable({ q }: { q: string }) {
  const query = useSavedReports();
  const remove = useDeleteSaved();
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState<SavedReport | null>(null);
  const rows = useMemo(() => (query.data ?? []).filter((s) => matches(q, s.name)), [query.data, q]);
  const columns: DataTableColumn<SavedReport>[] = [
    {
      key: "name",
      header: "Report",
      card: "title",
      sortValue: (s) => s.name,
      render: (s) => (
        <div className="flex min-w-0 items-center gap-3">
          <IconTile icon={s.spec ? Pencil : FileText} tone={s.spec ? "violet" : undefined} size="sm" />
          <span className="truncate font-medium text-fg">{s.name}</span>
        </div>
      ),
    },
    { key: "type", header: "Type", showFrom: 620, render: (s) => <StatusChip tone={s.spec ? "violet" : "neutral"}>{s.spec ? "Built by you" : "Saved choices"}</StatusChip> },
    { key: "last", header: "Last run", showFrom: 480, sortValue: (s) => s.lastRunAt ?? "", render: (s) => <span className="text-fg-muted">{lastRun(s.lastRunAt).replace(/^Last run /, "")}</span> },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      card: "full",
      render: (s) => (
        <div className="flex items-center justify-end gap-1.5">
          <Button asChild variant="outline-primary" size="sm" shape="pill">
            <Link to={reportPath(s.reportId, s.filters)} aria-label={`Run ${s.name}`}>
              <Play aria-hidden /> Run
            </Link>
          </Button>
          <RowMenu
            name={s.name}
            items={[...(s.spec ? [{ value: "edit", label: "Edit report", icon: Pencil }] : []), { value: "remove", label: "Remove", icon: Trash2, tone: "danger" as const, separated: Boolean(s.spec) }]}
            onSelect={(v) => (v === "edit" ? navigate(`/reports/builder/${s.id}`) : setDeleting(s))}
          />
        </div>
      ),
    },
  ];
  return (
    <>
      <DataTable
        caption="Saved reports"
        columns={columns}
        rows={rows}
        rowKey={(s) => s.id}
        loading={query.isPending}
        density="compact"
        cardsOnPhone
        empty={q ? noMatch(q) : { title: "Nothing saved yet", description: "Choose “Save” on any report and it appears here.", icon: Bookmark }}
      />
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
    </>
  );
}

function ScheduleTable({ q }: { q: string }) {
  const query = useSchedules();
  const toggle = useToggleSchedule();
  const run = useRunSchedule();
  const remove = useDeleteSchedule();
  const save = useSaveSchedule();
  const navigate = useNavigate();
  const [editing, setEditing] = useState<ReportScheduleEntry | null>(null);
  const [deleting, setDeleting] = useState<ReportScheduleEntry | null>(null);
  const send = (s: ReportScheduleEntry) => run.mutate(s.id, { onSuccess: () => toast.success(`${s.name} sent to ${s.recipients.join(", ")}.`) });
  const rows = useMemo(() => (query.data ?? []).filter((s) => matches(q, s.name, ...s.recipients)), [query.data, q]);
  const columns: DataTableColumn<ReportScheduleEntry>[] = [
    {
      key: "name",
      header: "Report",
      card: "title",
      sortValue: (s) => s.name,
      render: (s) => (
        <div className={cn("flex min-w-0 items-center gap-3", !s.enabled && "opacity-60")}>
          <IconTile icon={SCHEDULE_ICON[s.icon] ?? FileText} tone={s.lastStatus === "failed" ? "danger" : undefined} size="sm" />
          <div className="min-w-0">
            <p id={`sch-${s.id}`} className="truncate font-medium text-fg">
              {s.name}
            </p>
            <p className="truncate text-xs text-fg-muted first-letter:uppercase">{s.scheduleLabel}</p>
          </div>
        </div>
      ),
    },
    {
      key: "to",
      header: "Sent to",
      showFrom: 720,
      render: (s) => (
        <div className="flex min-w-0 items-center gap-2" title={s.recipients.join(", ")}>
          <AvatarGroup items={s.recipients.map((r) => ({ id: r, name: r }))} maxVisible={2} size="xs" />
          <span className="truncate text-xs text-fg">{s.recipients.length > 2 ? `${s.recipients[0]} +${s.recipients.length - 1}` : s.recipients.join(", ")}</span>
        </div>
      ),
    },
    {
      key: "format",
      header: "Format",
      showFrom: 880,
      render: (s) => (
        <span className="flex gap-1">
          {s.formats.map((f) => (
            <StatusChip key={f} tone={f === "pdf" ? "danger" : "success"}>
              {FORMAT_LABEL[f]}
            </StatusChip>
          ))}
        </span>
      ),
    },
    {
      key: "status",
      header: "Last sent",
      showFrom: 520,
      sortValue: (s) => s.lastRunAt ?? "",
      render: (s) =>
        s.lastStatus === "failed" ? (
          <span className="flex items-center gap-1">
            <StatusChip tone="danger">Failed</StatusChip>
            <IconButton icon={RotateCcw} size="sm" label={`Retry ${s.name}`} disabled={run.isPending && run.variables === s.id} onClick={() => send(s)} />
          </span>
        ) : s.lastRunAt ? (
          <StatusChip tone="success">{sentLabel(s.lastRunAt)}</StatusChip>
        ) : (
          <span className="text-xs text-fg-muted">Not sent yet</span>
        ),
    },
    {
      key: "actions",
      header: <span className="sr-only">On and actions</span>,
      align: "right",
      card: "full",
      render: (s) => {
        // Communication's own summary is managed on its page.
        const external = s.module === "communication";
        return (
          <div className="flex items-center justify-end gap-2">
            <Switch
              checked={s.enabled}
              aria-labelledby={`sch-${s.id}`}
              onCheckedChange={() => toggle.mutate({ id: s.id, enabled: !s.enabled }, { onSuccess: () => toast.success(`${s.name} ${s.enabled ? "paused" : "will send automatically"}.`) })}
            />
            <RowMenu
              name={s.name}
              items={[
                { value: "run", label: "Send now", icon: Send },
                { value: "edit", label: "Edit schedule", icon: CalendarClock },
                ...(external ? [] : [{ value: "delete", label: "Delete", icon: Trash2, tone: "danger" as const, separated: true }]),
              ]}
              onSelect={(v) => (external ? navigate("/communication/automations") : v === "run" ? send(s) : v === "edit" ? setEditing(s) : setDeleting(s))}
            />
          </div>
        );
      },
    },
  ];
  return (
    <>
      <DataTable
        caption="Scheduled reports"
        columns={columns}
        rows={rows}
        rowKey={(s) => s.id}
        loading={query.isPending}
        density="compact"
        cardsOnPhone
        empty={q ? noMatch(q) : { title: "Nothing scheduled", description: "Choose “Schedule” on any report to have it sent for you.", icon: CalendarClock }}
      />
      {editing && (
        <ScheduleDialog
          reportId={editing.reportId}
          reportName={editing.name}
          filters={editing.filters}
          editing={editing}
          pending={save.isPending}
          onClose={() => setEditing(null)}
          onSave={(input) =>
            save.mutate(input, {
              onSuccess: () => {
                toast.success("Schedule updated.");
                setEditing(null);
              },
            })
          }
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
    </>
  );
}

function SharedTable({ q }: { q: string }) {
  const query = useShares();
  const rows = useMemo(() => (query.data ?? []).filter((s) => matches(q, s.name, s.sharedBy)), [query.data, q]);
  const columns: DataTableColumn<SharedReport>[] = [
    {
      key: "name",
      header: "Report",
      card: "title",
      sortValue: (s) => s.name,
      render: (s) => (
        <div className="flex min-w-0 items-center gap-3">
          <IconTile icon={FileText} tone="violet" size="sm" />
          <span className="truncate font-medium text-fg">{s.name}</span>
        </div>
      ),
    },
    {
      key: "by",
      header: "Shared by",
      showFrom: 560,
      render: (s) =>
        s.sharedBy === "You" ? (
          <span className="text-xs text-fg-muted">You → {s.sharedWith.join(", ")}</span>
        ) : (
          <div className="flex min-w-0 items-center gap-2">
            <PersonAvatar name={s.sharedBy} size="xs" />
            <div className="min-w-0">
              <p className="truncate text-sm text-fg">{s.sharedBy}</p>
              <p className="truncate text-xs text-fg-muted">{s.sharedByRole}</p>
            </div>
          </div>
        ),
    },
    { key: "on", header: "Shared", showFrom: 720, sortValue: (s) => s.sharedAt, render: (s) => <span className="text-fg-muted">{formatDay(s.sharedAt)}</span> },
    {
      key: "open",
      header: <span className="sr-only">Open</span>,
      align: "right",
      card: "full",
      render: (s) => (
        <Button asChild variant="outline-primary" size="sm" shape="pill">
          <Link to={reportPath(s.reportId, s.filters)} aria-label={`Open ${s.name}`}>
            Open
          </Link>
        </Button>
      ),
    },
  ];
  return (
    <DataTable
      caption="Shared reports"
      columns={columns}
      rows={rows}
      rowKey={(s) => s.id}
      loading={query.isPending}
      density="compact"
      cardsOnPhone
      empty={q ? noMatch(q) : { title: "Nothing shared yet", description: "Reports colleagues share with you show up here.", icon: Users }}
    />
  );
}

function FileBadge({ format }: { format: string }) {
  return (
    <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-control text-[10px] font-bold", format === "pdf" ? "bg-danger-soft text-danger" : "bg-success-soft text-success")}>
      {format === "pdf" ? "PDF" : "XLS"}
    </span>
  );
}

function DownloadTable({ q, onAgain, busyId }: { q: string; onAgain: (d: DownloadRecord) => void; busyId: string | null }) {
  const query = useDownloads();
  const rows = useMemo(() => (query.data ?? []).filter((d) => matches(q, d.fileName)), [query.data, q]);
  const columns: DataTableColumn<DownloadRecord>[] = [
    {
      key: "file",
      header: "File",
      card: "title",
      sortValue: (d) => d.fileName,
      render: (d) => (
        <div className="flex min-w-0 items-center gap-3">
          <FileBadge format={d.format} />
          <span className="truncate font-medium text-fg" title={d.fileName}>
            {d.fileName}
          </span>
        </div>
      ),
    },
    { key: "size", header: "Size", align: "right", showFrom: 560, sortValue: (d) => d.sizeBytes, render: (d) => <span className="tabular-nums text-fg-muted">{formatBytes(d.sizeBytes)}</span> },
    { key: "at", header: "Downloaded", showFrom: 680, sortValue: (d) => d.at, render: (d) => <span className="text-fg-muted">{formatStamp(d.at)}</span> },
    {
      key: "again",
      header: <span className="sr-only">Download again</span>,
      align: "right",
      card: "full",
      render: (d) => (
        <Button permission="reports.export" variant="outline-primary" size="sm" shape="pill" loading={busyId === d.id} onClick={() => onAgain(d)}>
          <Download aria-hidden /> Download
        </Button>
      ),
    },
  ];
  return (
    <DataTable
      caption="Downloads"
      columns={columns}
      rows={rows}
      rowKey={(d) => d.id}
      loading={query.isPending}
      density="compact"
      cardsOnPhone
      empty={q ? noMatch(q) : { title: "No downloads yet", description: "Files you download are kept here for 90 days.", icon: Download }}
    />
  );
}

/* ── Side cards ───────────────────────────────────────────────────────── */

function RecentDownloads({ onAgain, busyId, onAll }: { onAgain: (d: DownloadRecord) => void; busyId: string | null; onAll: () => void }) {
  const query = useDownloads();
  const canExport = useCan("reports.export");
  return (
    <Card
      title="Recent Downloads"
      actions={
        <Button variant="link" size="sm" onClick={onAll}>
          View all
        </Button>
      }
    >
      <AsyncContent query={query} compact skeleton={<ListSkeleton rows={3} />} empty={{ title: "No downloads yet", icon: Download }}>
        {(list) => (
          <ul className="-my-1 divide-y divide-border/60">
            {list.slice(0, 4).map((d) => (
              <li key={d.id} className="flex items-center gap-2.5 py-2">
                <FileBadge format={d.format} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-fg" title={d.fileName}>
                    {d.fileName}
                  </p>
                  <p className="truncate text-xs text-fg-muted">
                    {formatBytes(d.sizeBytes)} · {formatDay(d.at)}
                  </p>
                </div>
                {canExport && <IconButton icon={Download} size="sm" label={`Download ${d.fileName} again`} disabled={busyId === d.id} onClick={() => onAgain(d)} />}
              </li>
            ))}
          </ul>
        )}
      </AsyncContent>
      <p className="mt-2 text-xs text-fg-muted">Files are kept for 90 days.</p>
    </Card>
  );
}

function SharedPeek({ onAll }: { onAll: () => void }) {
  const query = useShares();
  const list = (query.data ?? []).filter((s) => s.sharedBy !== "You").slice(0, 3);
  if (!list.length) return null;
  return (
    <Card
      title="Shared with me"
      actions={
        <Button variant="link" size="sm" onClick={onAll}>
          View all
        </Button>
      }
    >
      <ul className="-my-1 divide-y divide-border/60">
        {list.map((s) => (
          <li key={s.id}>
            <Link to={reportPath(s.reportId, s.filters)} className="flex items-center gap-2.5 py-2 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
              <PersonAvatar name={s.sharedBy} size="sm" className="shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-fg">{s.name}</p>
                <p className="truncate text-xs text-fg-muted">
                  {s.sharedBy} · {formatDay(s.sharedAt)}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ── Page ─────────────────────────────────────────────────────────────── */

const TAB_META: Record<Tab, { label: string; icon: LucideIcon }> = {
  saved: { label: "Saved", icon: Bookmark },
  scheduled: { label: "Scheduled", icon: CalendarClock },
  shared: { label: "Shared with me", icon: Users },
  downloads: { label: "Downloads", icon: Download },
};

/** /reports/mine: saved reports, schedules, shares and downloads in one place. */
export function MyReportsPage() {
  const [url, setUrl] = useUrlState({ tab: "scheduled", q: "" });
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
  const show = (t: Tab) => setUrl({ tab: t, q: "" });
  const meta = TAB_META[tab];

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
      {admin && <PackBanner previewing={build.isPending} onPreview={() => build.mutate(undefined, { onSuccess: (r) => setPreview(r) })} onEdit={setEditing} />}
      <div className="scrollbar-none max-w-full overflow-x-auto pb-1">
        <SegmentedControl<Tab>
          ariaLabel="My reports"
          variant="pills"
          countStyle="badge"
          className="w-max flex-nowrap"
          value={tab}
          onChange={show}
          options={[
            { value: "saved", label: "Saved", icon: Bookmark, count: saved.data?.length },
            { value: "scheduled", label: "Scheduled", icon: CalendarClock, count: schedules.data?.length },
            { value: "shared", label: "Shared with me", icon: Users, count: shares.data?.filter((s) => s.sharedBy !== "You").length },
            { value: "downloads", label: "Downloads", icon: Download },
          ]}
        />
      </div>
      <div className="grid grid-cols-1 items-start gap-grid xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="min-w-0 p-card">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <IconTile icon={meta.icon} />
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-semibold text-fg">{meta.label}</h2>
              <p className="text-sm text-fg-muted">{HINT[tab]}</p>
            </div>
            <SearchField value={url.q} onChange={(q) => setUrl({ q })} placeholder={tab === "downloads" ? "Search files…" : "Search reports…"} className="w-full sm:w-64" />
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={tab} variants={fadeIn} initial="hidden" animate="show" exit="hidden">
              {tab === "saved" && <SavedTable q={url.q} />}
              {tab === "scheduled" && <ScheduleTable q={url.q} />}
              {tab === "shared" && <SharedTable q={url.q} />}
              {tab === "downloads" && <DownloadTable q={url.q} onAgain={again} busyId={busyId} />}
            </motion.div>
          </AnimatePresence>
        </Card>
        <aside className="min-w-0 space-y-grid">
          {tab !== "downloads" && <RecentDownloads onAgain={again} busyId={busyId} onAll={() => show("downloads")} />}
          {tab !== "shared" && <SharedPeek onAll={() => show("shared")} />}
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
