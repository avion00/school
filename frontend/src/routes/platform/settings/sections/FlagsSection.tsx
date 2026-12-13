import { useMemo, useState } from "react";
import { Archive, ArchiveRestore, FlaskConical, Flag, Pencil, Plus, Users } from "lucide-react";

import { act, useOps, usePlanChoices, useSchoolChoices } from "@/components/platform/settings/opsHooks";
import { ChoiceChips } from "@/components/platform/settings/PlatformField";
import { PlatformSectionHeading } from "@/components/platform/settings/PlatformSectionHeading";
import { useCanEditPlatformSection } from "@/components/platform/settings/usePlatformSettings";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ThresholdSlider } from "@/components/ui/ThresholdSlider";
import { formatDate, timeAgo } from "@/lib/format";
import { flagReach, type FlagSchool, type FlagStatus, type FlagType, type PlatformFlag } from "@/lib/settings/platform/ops";
import { platformNow } from "@/services/platform/enforcedRules";
import { archiveFlag, saveFlag, setBeta } from "@/services/platform/platformOpsService";
import { platformState } from "@/services/platform/platformStore";

const TYPE_LABEL: Record<FlagType, string> = { release: "Release", experiment: "Experiment", "kill-switch": "Kill switch", ops: "Ops" };
const STATUS_LABEL: Record<FlagStatus, string> = { off: "Off", all: "Everyone", plans: "Some plans", schools: "Some schools", percent: "Percent" };

/** Schools a flag can reach, with their plan and beta membership. */
function useFlagSchools(beta: string[]): FlagSchool[] {
  const schools = useSchoolChoices();
  return useMemo(() => {
    const all = platformState().schools;
    return schools.map((s) => ({ id: s.value, planId: all.find((x) => x.id === s.value)?.planId ?? null, beta: beta.includes(s.value) }));
  }, [schools, beta]);
}

/** "2026-12-13T02:00" local ↔ ISO, for datetime inputs. */
const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const toIso = (local: string) => (local ? new Date(local).toISOString() : null);

function reachText(flag: PlatformFlag, n: number, total: number) {
  if (flag.status === "off" || flag.archived) return "Off for every school";
  const verb = flag.type === "kill-switch" ? "Turns the feature off for" : "On for";
  return `${verb} ${n === total ? "every school" : `${n} of ${total} schools`}`;
}

const BLANK: PlatformFlag = { key: "", name: "", description: "", type: "release", status: "off", plans: [], schools: [], percent: 10, includeBeta: true, startsAt: null, endsAt: null, notes: "", owner: "", createdAt: "", changedAt: "", archived: false };

function FlagDrawer({ flag, isNew, onClose }: { flag: PlatformFlag | null; isNew: boolean; onClose: () => void }) {
  const [draft, setDraft] = useState<PlatformFlag | null>(null);
  const { beta } = useOps();
  const schools = useFlagSchools(beta);
  const planChoices = usePlanChoices();
  const schoolChoices = useSchoolChoices();
  const canEdit = useCanEditPlatformSection("flags");
  const value = draft ?? flag;
  const close = () => {
    setDraft(null);
    onClose();
  };
  if (!value) return <Drawer open={false} onOpenChange={close} title="">{null}</Drawer>;
  const set = (patch: Partial<PlatformFlag>) => setDraft({ ...value, ...patch });
  const before = flag ? flagReach(flag, schools, platformNow()).length : 0;
  const after = flagReach(value, schools, platformNow()).length;
  const save = () => act(() => saveFlag(value, isNew), isNew ? `Flag “${value.key}” created.` : `Flag “${value.key}” saved.`) && close();
  const changed = isNew ? after : after - before;
  const impact = flag && !isNew && after === before ? "No change to which schools have it." : value.type === "kill-switch" ? `Will turn the feature off for ${after} ${after === 1 ? "school" : "schools"}.` : `Will turn on for ${after} ${after === 1 ? "school" : "schools"}${!isNew && changed ? ` (${changed > 0 ? "+" : ""}${changed})` : ""}.`;
  return (
    <Drawer
      open
      onOpenChange={(open) => !open && close()}
      title={isNew ? "New feature flag" : value.name}
      description={isNew ? "Release flags hide new work until it's ready. Kill switches turn a feature off fast." : <span className="font-mono">{value.key}</span>}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4">
          <p className="text-xs font-medium text-fg" role="status" aria-live="polite">
            {impact}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button onClick={save} disabled={!canEdit || (!draft && !isNew)}>
              {isNew ? "Create flag" : "Save flag"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5 p-5">
        {isNew && (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Key" hint="Used in code. Can't change later.">
              <Input value={value.key} onChange={(e) => set({ key: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })} placeholder="new-report-builder" className="font-mono" />
            </FormField>
            <FormField label="Name">
              <Input value={value.name} onChange={(e) => set({ name: e.target.value })} placeholder="New report builder" />
            </FormField>
          </div>
        )}
        <FormField label="What it does">
          <Input value={value.description} onChange={(e) => set({ description: e.target.value })} disabled={!canEdit} />
        </FormField>
        <FormField label="Kind">
          <SegmentedControl semantics="radio" ariaLabel="Kind" value={value.type} onChange={(type) => set({ type })} options={(Object.keys(TYPE_LABEL) as FlagType[]).map((t) => ({ value: t, label: TYPE_LABEL[t] }))} size="sm" disabled={!canEdit} />
        </FormField>
        <FormField label={value.type === "kill-switch" ? "Switch the feature off for" : "Turn on for"}>
          <SegmentedControl semantics="radio" ariaLabel="Who" value={value.status} onChange={(status) => set({ status })} options={(Object.keys(STATUS_LABEL) as FlagStatus[]).map((s) => ({ value: s, label: STATUS_LABEL[s] }))} size="sm" disabled={!canEdit} />
        </FormField>
        {value.status === "plans" && <ChoiceChips label="Plans" options={planChoices} value={value.plans} onChange={(plans) => set({ plans })} disabled={!canEdit} />}
        {value.status === "schools" && <ChoiceChips label="Schools" options={schoolChoices} value={value.schools} onChange={(next) => set({ schools: next })} disabled={!canEdit} />}
        {value.status === "percent" && (
          <div className="space-y-2">
            {canEdit ? <ThresholdSlider label="Share of schools" value={value.percent} onChange={(percent) => set({ percent })} min={0} max={100} step={5} format={(v) => `${v}%`} /> : <p className="text-sm text-fg">{value.percent}% of schools</p>}
            <p className="text-xs text-fg-muted">Each school gets a fixed number from its ID, so the same schools stay in as you raise the percent.</p>
          </div>
        )}
        {value.type === "release" && (
          <label className="flex items-center gap-2 text-sm text-fg">
            <Checkbox checked={value.includeBeta} onCheckedChange={(on) => set({ includeBeta: on === true })} disabled={!canEdit} />
            Beta schools get it as soon as it's on for anyone
          </label>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Starts" hint="Empty = now.">
            <Input type="datetime-local" value={toLocal(value.startsAt)} onChange={(e) => set({ startsAt: toIso(e.target.value) })} disabled={!canEdit} />
          </FormField>
          <FormField label="Ends" hint="Empty = no end.">
            <Input type="datetime-local" value={toLocal(value.endsAt)} onChange={(e) => set({ endsAt: toIso(e.target.value) })} disabled={!canEdit} />
          </FormField>
        </div>
        <FormField label="Notes" hint="Why it exists and when to remove it.">
          <Textarea rows={3} value={value.notes} onChange={(e) => set({ notes: e.target.value })} disabled={!canEdit} />
        </FormField>
      </div>
    </Drawer>
  );
}

function FlagsCard() {
  const { flags, beta } = useOps();
  const schools = useFlagSchools(beta);
  const canEdit = useCanEditPlatformSection("flags");
  const [showArchived, setShowArchived] = useState(false);
  const [open, setOpen] = useState<{ flag: PlatformFlag; isNew: boolean } | null>(null);
  const rows = flags.filter((f) => showArchived || !f.archived);
  const now = platformNow();
  const columns: DataTableColumn<PlatformFlag>[] = [
    {
      key: "flag",
      header: "Flag",
      card: "title",
      sortValue: (f) => f.key,
      render: (f) => (
        <div className="min-w-0">
          <p className="font-medium text-fg">{f.name}</p>
          <p className="font-mono text-2xs text-fg-muted">{f.key}</p>
          <p className="mt-0.5 line-clamp-1 text-xs text-fg-muted">{f.description}</p>
        </div>
      ),
    },
    { key: "type", header: "Kind", render: (f) => <StatusChip tone={f.type === "kill-switch" ? "danger" : f.type === "experiment" ? "info" : "neutral"}>{TYPE_LABEL[f.type]}</StatusChip>, showFrom: 720 },
    {
      key: "status",
      header: "Status",
      render: (f) => (
        <div className="space-y-0.5">
          <StatusChip tone={f.archived ? "neutral" : f.status === "off" ? "neutral" : "success"} dot>
            {f.archived ? "Archived" : f.status === "percent" ? `${f.percent}%` : STATUS_LABEL[f.status]}
          </StatusChip>
          <p className="text-2xs text-fg-muted">{reachText(f, flagReach(f, schools, now).length, schools.length)}</p>
        </div>
      ),
    },
    { key: "owner", header: "Owner", render: (f) => <span className="text-xs text-fg-muted">{f.owner}</span>, showFrom: 1000 },
    { key: "created", header: "Created", render: (f) => <span className="whitespace-nowrap text-xs text-fg-muted">{formatDate(f.createdAt)}</span>, sortValue: (f) => f.createdAt, showFrom: 1100 },
    { key: "changed", header: "Changed", render: (f) => <span className="whitespace-nowrap text-xs text-fg-muted">{timeAgo(f.changedAt)}</span>, sortValue: (f) => f.changedAt, showFrom: 860 },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      render: (f) => (
        <div className="flex justify-end gap-1.5">
          <Button size="xs" variant="outline" onClick={() => setOpen({ flag: f, isNew: false })} aria-label={`Edit ${f.name}`}>
            <Pencil aria-hidden />
            {canEdit ? "Edit" : "View"}
          </Button>
          {canEdit && (
            <Button size="xs" variant="ghost" onClick={() => act(() => archiveFlag(f.key, !f.archived), f.archived ? "Flag restored." : "Flag archived. It is off for everyone.")} aria-label={`${f.archived ? "Restore" : "Archive"} ${f.name}`}>
              {f.archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
            </Button>
          )}
        </div>
      ),
    },
  ];
  return (
    <Card
      title="Flags"
      icon={Flag}
      subtitle="Changes apply straight away and are written to the audit log."
      className="p-card"
      wrapHeader
      actions={
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-fg-muted">
            <Switch checked={showArchived} onCheckedChange={setShowArchived} size="sm" />
            Show archived
          </label>
          {canEdit && (
            <Button size="sm" onClick={() => setOpen({ flag: BLANK, isNew: true })}>
              <Plus aria-hidden />
              New flag
            </Button>
          )}
        </div>
      }
    >
      <DataTable caption="Feature flags" columns={columns} rows={rows} rowKey={(f) => f.key} cardsOnPhone empty={{ title: "No flags", description: "Create one to release work gradually." }} />
      <FlagDrawer key={open ? `${open.flag.key}:${open.isNew}` : "none"} flag={open?.flag ?? null} isNew={!!open?.isNew} onClose={() => setOpen(null)} />
    </Card>
  );
}

function BetaCard() {
  const { beta } = useOps();
  const schools = useSchoolChoices();
  const canEdit = useCanEditPlatformSection("flags");
  const [adding, setAdding] = useState("");
  const others = schools.filter((s) => !beta.includes(s.value));
  return (
    <Card title="Beta programme" icon={FlaskConical} subtitle="These schools see release flags early, as soon as a flag is on for anyone." className="p-card" wrapHeader>
      <ul className="divide-y divide-border">
        {beta.map((id) => (
          <li key={id} className="flex items-center justify-between gap-3 py-2.5">
            <span className="flex items-center gap-2 text-sm text-fg">
              <Users aria-hidden className="h-4 w-4 text-fg-muted" />
              {schools.find((s) => s.value === id)?.label ?? id}
            </span>
            {canEdit && (
              <Button size="xs" variant="ghost" onClick={() => act(() => setBeta(id, false), "Removed from beta.")}>
                Remove
              </Button>
            )}
          </li>
        ))}
        {!beta.length && <li className="py-3 text-sm text-fg-muted">No beta schools yet.</li>}
      </ul>
      {canEdit && others.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <PremiumSelect aria-label="School to add" value={adding} onChange={setAdding} options={others} placeholder="Choose a school" className="min-w-56" />
          <Button size="sm" variant="outline" disabled={!adding} onClick={() => act(() => setBeta(adding, true), "Added to beta.") && setAdding("")}>
            Add to beta
          </Button>
        </div>
      )}
    </Card>
  );
}

export function FlagsSection() {
  return (
    <>
      <PlatformSectionHeading section="flags" />
      <FlagsCard />
      <BetaCard />
    </>
  );
}
