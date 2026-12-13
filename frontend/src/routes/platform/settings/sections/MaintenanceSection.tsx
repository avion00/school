import { useState } from "react";
import { Activity, Construction, Megaphone, Pencil, Plus, Rocket, Square } from "lucide-react";

import { act, useOps, usePlanChoices, useSchoolChoices } from "@/components/platform/settings/opsHooks";
import { ChoiceChips, ImpactNote } from "@/components/platform/settings/PlatformField";
import { PlatformSectionHeading } from "@/components/platform/settings/PlatformSectionHeading";
import { useCanEditPlatformSection, usePlatformField } from "@/components/platform/settings/usePlatformSettings";
import { SettingRow, SettingsCard } from "@/components/settings/module/SettingRow";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { BUILT_IN_ROLE_IDS } from "@/lib/access/roles";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { announcementStatus, maintenanceState, type Announcement, type AnnouncementType, type MaintenanceWindow } from "@/lib/settings/platform/ops";
import { validatePlatform } from "@/lib/settings/platform/schema";
import { platformLocalMinute, platformNow } from "@/services/platform/enforcedRules";
import { backupRuns, endAnnouncement, saveAnnouncement, saveRelease } from "@/services/platform/platformOpsService";
import type { ReleaseNote } from "@/services/platform/platformOpsStore";
import { setDraft } from "@/services/platform/platformSettingsService";
import { platformFlagAllows } from "@/services/platformFlags";

const ROLE_LABEL: Record<string, string> = { "school-admin": "School Admin", principal: "Principal", accountant: "Accountant", "exam-coordinator": "Exam Coordinator", "class-teacher": "Class Teacher", teacher: "Teacher", staff: "Staff", student: "Student", parent: "Parent" };
const ROLE_CHOICES = BUILT_IN_ROLE_IDS.map((id) => ({ value: id, label: ROLE_LABEL[id] ?? id }));
const STATE_CHIP = { off: ["neutral", "Off"], upcoming: ["info", "Scheduled"], live: ["warning", "Live now"], ended: ["neutral", "Ended"] } as const;

const localText = (local: string) => (local ? formatDateTime(new Date(local).toISOString()) : "");

function BannerPreview({ w }: { w: MaintenanceWindow }) {
  return (
    <div className="mt-3 overflow-hidden rounded-tile border border-border">
      <p className="border-b border-border bg-surface-muted/60 px-3 py-1.5 text-2xs font-semibold uppercase tracking-wide text-fg-muted">What people see</p>
      <div className="flex items-start gap-3 bg-warning-soft px-4 py-3">
        <Construction aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
        <div className="text-sm">
          <p className="font-semibold text-fg">Down for maintenance</p>
          <p className="text-fg-muted">{w.message || "—"}</p>
          {w.until && <p className="mt-1 text-xs text-fg-muted">Expected back by {localText(w.until)}.</p>}
        </div>
      </div>
    </div>
  );
}

function WindowCard() {
  const field = usePlatformField("maintenance.window");
  const w = field.value as MaintenanceWindow;
  const canEdit = useCanEditPlatformSection("maintenance");
  const schools = useSchoolChoices();
  const set = (patch: Partial<MaintenanceWindow>) => setDraft("maintenance.window", { ...w, ...patch });
  const problem = field.edited ? validatePlatform("maintenance.window", w) : null;
  const live = field.current as MaintenanceWindow;
  const state = maintenanceState(live, live.scope === "selected" ? (live.schoolIds[0] ?? null) : null, platformLocalMinute());
  return (
    <SettingsCard title="Maintenance window" icon={Construction} subtitle="Applies after Review Changes. Overrides any school's own maintenance switch.">
      <SettingRow
        settingKey="maintenance.window"
        label="Close the app for maintenance"
        help="People see a maintenance page. The platform team can always get in."
        inline
        edited={field.edited}
        error={problem ?? undefined}
        aside={<StatusChip tone={STATE_CHIP[state][0]} dot>{STATE_CHIP[state][1]}</StatusChip>}
        onReset={field.edited ? () => setDraft("maintenance.window", field.current) : undefined}
        resetLabel="Undo this change"
      >
        <Switch checked={w.enabled} onCheckedChange={(enabled) => set({ enabled })} disabled={!canEdit} size="md" />
      </SettingRow>
      {w.enabled && (
        <div className="space-y-5 py-4">
          <FormField label="Which schools">
            <SegmentedControl semantics="radio" ariaLabel="Which schools" value={w.scope} onChange={(scope) => set({ scope })} options={[{ value: "all", label: "Every school" }, { value: "selected", label: "Chosen schools" }]} size="sm" disabled={!canEdit} />
          </FormField>
          {w.scope === "selected" && <ChoiceChips label="Schools in maintenance" options={schools} value={w.schoolIds} onChange={(schoolIds) => set({ schoolIds })} disabled={!canEdit} />}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Starts" hint="Empty = as soon as it's applied.">
              <Input type="datetime-local" value={w.from} onChange={(e) => set({ from: e.target.value })} disabled={!canEdit} />
            </FormField>
            <FormField label="Expected end" hint="Empty = until you turn it off.">
              <Input type="datetime-local" value={w.until} onChange={(e) => set({ until: e.target.value })} disabled={!canEdit} />
            </FormField>
          </div>
          <FormField label="Message">
            <Textarea rows={2} value={w.message} onChange={(e) => set({ message: e.target.value })} disabled={!canEdit} />
          </FormField>
          <FormField label="These school roles can still work" hint="Leave empty to close the app for everyone in the school.">
            <ChoiceChips label="Roles that can still work" options={ROLE_CHOICES} value={w.roles} onChange={(roles) => set({ roles })} disabled={!canEdit} />
          </FormField>
          <label className="flex items-center gap-2 text-sm text-fg">
            <Checkbox checked={w.notifyBefore} onCheckedChange={(on) => set({ notifyBefore: on === true })} disabled={!canEdit} />
            Tell School Admins when it's scheduled (and 24 hours before)
          </label>
          <BannerPreview w={w} />
        </div>
      )}
      {field.edited && !problem && <ImpactNote field="maintenance.window" before={field.current} after={w} />}
    </SettingsCard>
  );
}

const ANN_STATUS = { scheduled: ["info", "Scheduled"], live: ["success", "Live"], ended: ["neutral", "Ended"] } as const;
const ANN_TYPE: Record<AnnouncementType, string> = { info: "Info", warning: "Warning", release: "New feature" };

type AnnDraft = Omit<Announcement, "id" | "views" | "createdAt" | "createdBy"> & { id?: string };
const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function AnnouncementDrawer({ initial, onClose }: { initial: AnnDraft | null; onClose: () => void }) {
  const [draft, setDraftState] = useState<AnnDraft | null>(initial);
  const plans = usePlanChoices();
  const schools = useSchoolChoices();
  const canEdit = useCanEditPlatformSection("maintenance");
  if (!draft) return <Drawer open={false} onOpenChange={onClose} title="">{null}</Drawer>;
  const set = (patch: Partial<AnnDraft>) => setDraftState({ ...draft, ...patch });
  const save = () => act(() => saveAnnouncement(draft), draft.id ? "Announcement saved." : "Announcement created.") && onClose();
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title={draft.id ? "Edit announcement" : "New announcement"}
      description="Shows as a bar at the top of the school app."
      footer={
        <div className="flex justify-end gap-2 border-t border-border p-4">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!canEdit}>
            {draft.id ? "Save" : "Create"}
          </Button>
        </div>
      }
    >
      <div className="space-y-5 p-5">
        <FormField label="Title">
          <Input value={draft.title} onChange={(e) => set({ title: e.target.value })} placeholder="New: report cards in Nepali" />
        </FormField>
        <FormField label="Message">
          <Textarea rows={3} value={draft.message} onChange={(e) => set({ message: e.target.value })} />
        </FormField>
        <FormField label="Kind">
          <SegmentedControl semantics="radio" ariaLabel="Kind" value={draft.type} onChange={(type) => set({ type })} options={(Object.keys(ANN_TYPE) as AnnouncementType[]).map((t) => ({ value: t, label: ANN_TYPE[t] }))} size="sm" />
        </FormField>
        <FormField label="Who sees it">
          <SegmentedControl semantics="radio" ariaLabel="Audience" value={draft.audience} onChange={(audience) => set({ audience })} options={[{ value: "all", label: "Every school" }, { value: "plans", label: "Some plans" }, { value: "schools", label: "Some schools" }]} size="sm" />
        </FormField>
        {draft.audience === "plans" && <ChoiceChips label="Plans" options={plans} value={draft.plans} onChange={(p) => set({ plans: p })} />}
        {draft.audience === "schools" && <ChoiceChips label="Schools" options={schools} value={draft.schoolIds} onChange={(schoolIds) => set({ schoolIds })} />}
        <FormField label="Roles" hint="Empty = School Admins only.">
          <ChoiceChips label="Roles" options={ROLE_CHOICES} value={draft.roles} onChange={(roles) => set({ roles })} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Starts">
            <Input type="datetime-local" value={toLocal(draft.startsAt)} onChange={(e) => set({ startsAt: e.target.value ? new Date(e.target.value).toISOString() : platformNow() })} />
          </FormField>
          <FormField label="Ends" hint="Empty = until you end it.">
            <Input type="datetime-local" value={toLocal(draft.endsAt)} onChange={(e) => set({ endsAt: e.target.value ? new Date(e.target.value).toISOString() : null })} />
          </FormField>
        </div>
        <FormField label="Link" hint="Optional. A help article or page.">
          <Input value={draft.link} onChange={(e) => set({ link: e.target.value })} placeholder="https://help.schoolos.com.np/…" />
        </FormField>
        <label className="flex items-center gap-2 text-sm text-fg">
          <Checkbox checked={draft.dismissible} onCheckedChange={(on) => set({ dismissible: on === true })} />
          People can close it
        </label>
      </div>
    </Drawer>
  );
}

function AnnouncementsCard() {
  const { announcements } = useOps();
  const canEdit = useCanEditPlatformSection("maintenance");
  const [open, setOpen] = useState<AnnDraft | null>(null);
  const now = platformNow();
  const blank = (): AnnDraft => ({ title: "", message: "", type: "info", audience: "all", plans: [], schoolIds: [], roles: [], startsAt: platformNow(), endsAt: null, dismissible: true, link: "" });
  const columns: DataTableColumn<Announcement>[] = [
    {
      key: "title",
      header: "Announcement",
      card: "title",
      render: (a) => (
        <div className="min-w-0">
          <p className="font-medium text-fg">{a.title}</p>
          <p className="line-clamp-1 text-xs text-fg-muted">{a.message}</p>
        </div>
      ),
    },
    { key: "type", header: "Kind", render: (a) => <StatusChip tone={a.type === "warning" ? "warning" : a.type === "release" ? "info" : "neutral"}>{ANN_TYPE[a.type]}</StatusChip>, showFrom: 760 },
    { key: "when", header: "Dates", render: (a) => <span className="whitespace-nowrap text-xs text-fg-muted">{formatDate(a.startsAt)}{a.endsAt ? ` – ${formatDate(a.endsAt)}` : " onward"}</span>, sortValue: (a) => a.startsAt, showFrom: 900 },
    { key: "status", header: "Status", render: (a) => { const s = announcementStatus(a, now); return <StatusChip tone={ANN_STATUS[s][0]} dot>{ANN_STATUS[s][1]}</StatusChip>; } },
    { key: "views", header: "Seen by", render: (a) => <span className="tabular text-xs text-fg-muted">{formatNumber(a.views)}</span>, sortValue: (a) => a.views, align: "right", showFrom: 640 },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      render: (a) =>
        canEdit ? (
          <div className="flex justify-end gap-1.5">
            <Button size="xs" variant="outline" onClick={() => setOpen({ ...a })} aria-label={`Edit ${a.title}`}>
              <Pencil aria-hidden />
              Edit
            </Button>
            {announcementStatus(a, now) !== "ended" && (
              <Button size="xs" variant="ghost" onClick={() => act(() => endAnnouncement(a.id), "Announcement ended.")} aria-label={`End ${a.title}`}>
                <Square aria-hidden />
                End
              </Button>
            )}
          </div>
        ) : null,
    },
  ];
  return (
    <Card
      title="Announcements"
      icon={Megaphone}
      subtitle="Bars at the top of the school app. They apply straight away."
      className="p-card"
      wrapHeader
      actions={
        canEdit && (
          <Button size="sm" onClick={() => setOpen(blank())}>
            <Plus aria-hidden />
            New announcement
          </Button>
        )
      }
    >
      <DataTable caption="Announcements" columns={columns} rows={announcements} rowKey={(a) => a.id} cardsOnPhone empty={{ title: "No announcements", description: "Tell schools about new features or planned work." }} />
      <AnnouncementDrawer key={open?.id ?? (open ? "new" : "none")} initial={open} onClose={() => setOpen(null)} />
    </Card>
  );
}

function ReleaseDrawer({ initial, onClose }: { initial: (Omit<ReleaseNote, "id"> & { id?: string }) | null; onClose: () => void }) {
  const [draft, setDraftState] = useState(initial);
  const canEdit = useCanEditPlatformSection("maintenance");
  if (!draft) return <Drawer open={false} onOpenChange={onClose} title="">{null}</Drawer>;
  const set = (patch: Partial<ReleaseNote>) => setDraftState({ ...draft, ...patch });
  const save = (published: boolean) => act(() => saveRelease({ ...draft, published }), published ? `What's new ${draft.version} is live.` : "Saved as a draft.") && onClose();
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title={draft.id ? `Release ${draft.version}` : "New release note"}
      description="Published notes appear in “What's new” in the school app."
      footer={
        <div className="flex justify-end gap-2 border-t border-border p-4">
          <Button variant="outline" onClick={() => save(false)} disabled={!canEdit}>
            Save draft
          </Button>
          <Button onClick={() => save(true)} disabled={!canEdit}>
            <Rocket aria-hidden />
            Publish
          </Button>
        </div>
      }
    >
      <div className="space-y-5 p-5">
        <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
          <FormField label="Version">
            <Input value={draft.version} onChange={(e) => set({ version: e.target.value })} placeholder="1.3.0" className="font-mono" />
          </FormField>
          <FormField label="Title">
            <Input value={draft.title} onChange={(e) => set({ title: e.target.value })} />
          </FormField>
        </div>
        <FormField label="What changed" hint="One change per line. Plain words for school staff.">
          <Textarea rows={8} value={draft.detail} onChange={(e) => set({ detail: e.target.value })} />
        </FormField>
      </div>
    </Drawer>
  );
}

function ReleasesCard() {
  const { releases } = useOps();
  const canEdit = useCanEditPlatformSection("maintenance");
  const [open, setOpen] = useState<(Omit<ReleaseNote, "id"> & { id?: string }) | null>(null);
  const sorted = [...releases].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <Card
      title="Release notes"
      icon={Rocket}
      subtitle="Feeds “What's new” in every school."
      className="p-card"
      wrapHeader
      actions={
        canEdit && (
          <Button size="sm" variant="outline" onClick={() => setOpen({ version: "", title: "", detail: "", date: platformNow().slice(0, 10), published: false })}>
            <Plus aria-hidden />
            New release
          </Button>
        )
      }
    >
      <ul className="divide-y divide-border">
        {sorted.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-fg">
                <span className="font-mono text-fg-muted">{r.version}</span> · {r.title}
              </p>
              <p className="text-xs text-fg-muted">{formatDate(r.date)}</p>
            </div>
            <div className="flex items-center gap-2">
              <StatusChip tone={r.published ? "success" : "neutral"} dot>
                {r.published ? "Published" : "Draft"}
              </StatusChip>
              {canEdit && (
                <Button size="xs" variant="ghost" onClick={() => setOpen({ ...r })} aria-label={`Edit release ${r.version}`}>
                  <Pencil aria-hidden />
                </Button>
              )}
            </div>
          </li>
        ))}
        {!sorted.length && <li className="py-3 text-sm text-fg-muted">No release notes yet.</li>}
      </ul>
      <ReleaseDrawer key={open?.id ?? (open ? "new" : "none")} initial={open} onClose={() => setOpen(null)} />
    </Card>
  );
}

function StatusCard() {
  useOps();
  const failed = backupRuns().filter((r) => r.status === "failed").length;
  const smsOff = platformFlagAllows("sms-gateway-off") === false;
  const items: { name: string; ok: boolean; detail: string }[] = [
    { name: "School app", ok: true, detail: "Responding · 120 ms" },
    { name: "API", ok: true, detail: "99.98% this month" },
    { name: "Database", ok: true, detail: "Healthy" },
    { name: "SMS gateway", ok: !smsOff, detail: smsOff ? "Switched off by a kill switch" : "Delivering" },
    { name: "Email", ok: true, detail: "Delivering" },
    { name: "Backups", ok: !failed, detail: failed ? `${failed} failed last night` : "All done last night" },
  ];
  return (
    <Card title="System status" icon={Activity} subtitle="Sample health checks. The real ones come from monitoring." className="p-card" wrapHeader>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((i) => (
          <div key={i.name} className="rounded-tile border border-border bg-surface p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-fg">{i.name}</p>
              <StatusChip tone={i.ok ? "success" : "warning"} dot>
                {i.ok ? "OK" : "Check"}
              </StatusChip>
            </div>
            <p className="mt-1 text-xs text-fg-muted">{i.detail}</p>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function MaintenanceSection() {
  return (
    <>
      <PlatformSectionHeading section="maintenance" />
      <WindowCard />
      <AnnouncementsCard />
      <ReleasesCard />
      <StatusCard />
    </>
  );
}
