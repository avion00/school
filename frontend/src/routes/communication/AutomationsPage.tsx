import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, CalendarCheck, Cake, ClipboardList, Clock, FileText, Globe, Moon, Pencil, Plus, Save, ScrollText, Send, Settings2, Trash2, Trophy, UserPlus, UserX, Wallet } from "lucide-react";
import { toast } from "sonner";

import { ChannelIcons, MessageStatusChip } from "@/components/communication/CommBits";
import { CommPage } from "@/components/communication/CommPage";
import { HighlightedTemplate, TemplateCard, TemplateDialog } from "@/components/communication/automations/TemplateParts";
import { CHANNEL, SOURCE, clock, fmtCount, inboxTime } from "@/components/communication/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { AutoChip } from "@/components/ui/AutoChip";
import { Button } from "@/components/ui/button";
import { Card, CardMenu } from "@/components/ui/card";
import { DataTable, TableSkeleton, type DataTableColumn } from "@/components/ui/DataTable";
import { Dropdown } from "@/components/ui/Dropdown";
import { SearchField } from "@/components/ui/FilterBar";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { ListSkeleton } from "@/components/ui/ListItem";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { TimeSelect } from "@/components/ui/TimeSelect";
import { useAutomations, useCommNow, useDeleteAutomation, useLogs, useSaveAutomation, useSendTest, useTemplates, useToggleAutomation } from "@/hooks/communication/useCommunication";
import { useUrlState } from "@/hooks/useUrlState";
import { KNOWN_VARIABLES, extractVariables, validateTemplate } from "@/lib/communication/templates";
import { cn } from "@/lib/utils";
import type { CampaignRow } from "@/services/messagingService";
import type { Automation, AutomationTrigger, Channel, LanguageMode, SourceModule, Template } from "@/types/communication";
import { useQuietHoursText } from "@/hooks/settings/useQuietHoursText";

const TRIGGER_ICON: Partial<Record<AutomationTrigger, typeof Clock>> = {
  "student-absent": UserX,
  "absent-days": UserX,
  "below-pct": UserX,
  "fee-due": Wallet,
  "results-published": Trophy,
  "routine-published": ClipboardList,
  "timetable-changed": CalendarCheck,
  "event-upcoming": CalendarCheck,
  "student-birthday": Cake,
  "app-unread": Send,
  "new-admission": UserPlus,
  "holiday-added": CalendarCheck,
};
const LANG_LABEL: Record<LanguageMode, string> = { "per-parent": "Per parent preference", en: "English", ne: "नेपाली" };

/** Communication › Automations: rules that send messages themselves, the templates they use, and the log of every send. */
export function AutomationsPage() {
  const [url, setUrl] = useUrlState({ tab: "automations", id: "", source: "all", q: "", status: "all" });
  const [template, setTemplate] = useState<Template | null | "new">(null);
  const tab = url.tab as "automations" | "templates" | "logs";
  return (
    <CommPage
      crumbs={[{ label: "Automations" }]}
      title="Templates & Automations"
      description="Messages that send themselves — you control the rules and the words."
      actions={
        <>
          <Button permission="communication.edit" variant="outline-primary" shape="pill" size="lg" onClick={() => setTemplate("new")}>
            <Plus aria-hidden />
            New Template
          </Button>
          <Button permission="communication.edit" shape="pill" size="lg" onClick={() => setUrl({ tab: "automations", id: "new" })}>
            <Plus aria-hidden />
            New Automation
          </Button>
        </>
      }
    >
      <div className="space-y-grid">
        <SegmentedControl
          ariaLabel="Section"
          variant="pills"
          size="md"
          value={tab}
          onChange={(v) => setUrl({ tab: v, id: "" })}
          options={[
            { value: "automations", label: "Automations", icon: Settings2 },
            { value: "templates", label: "Templates", icon: FileText },
            { value: "logs", label: "Logs", icon: Clock },
          ]}
        />
        <motion.div key={tab} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
          {tab === "automations" && <AutomationsTab id={url.id} onSelect={(id) => setUrl({ id })} onGo={(p) => setUrl(p)} onEditTemplate={setTemplate} />}
          {tab === "templates" && <TemplatesTab source={url.source} q={url.q} onFilter={(p) => setUrl(p)} onEdit={setTemplate} />}
          {tab === "logs" && <LogsTab source={url.source} status={url.status} q={url.q} automationId={url.id} onFilter={(p) => setUrl(p)} />}
        </motion.div>
      </div>
      <TemplateDialog template={template === "new" ? null : template} open={template !== null} onOpenChange={(o) => !o && setTemplate(null)} />
    </CommPage>
  );
}

/* ── Automations ──────────────────────────────────────────────────────── */

function AutomationsTab({ id, onSelect, onGo, onEditTemplate }: { id: string; onSelect: (id: string) => void; onGo: (p: { tab: string; id?: string }) => void; onEditTemplate: (t: Template) => void }) {
  const query = useAutomations({});
  const templates = useTemplates({});
  const toggle = useToggleAutomation();
  const remove = useDeleteAutomation();
  const test = useSendTest();
  const now = useCommNow();
  const selected = id === "new" ? null : (query.data?.find((a) => a.id === id) ?? query.data?.[0] ?? null);

  const columns: DataTableColumn<Automation>[] = [
    {
      key: "trigger",
      header: "Trigger",
      card: "title",
      render: (a) => {
        const Icon = TRIGGER_ICON[a.trigger] ?? Settings2;
        return (
          <span className="flex items-center gap-3">
            <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden />
            <span>
              <span className="block font-medium text-fg">{a.name}</span>
              <span className="block text-xs text-fg-muted">Source: {SOURCE[a.source].label}</span>
            </span>
          </span>
        );
      },
    },
    { key: "action", header: "Action", render: (a) => <span className="flex items-center gap-2"><ArrowRight className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden /><span>{a.actionLabel}</span></span> },
    { key: "channel", header: "Channel", render: (a) => <ChannelIcons channels={a.channels} /> },
    {
      key: "status",
      header: "Status",
      render: (a) => (
        <span onClick={(e) => e.stopPropagation()}>
          <Switch checked={a.enabled} onCheckedChange={(v) => toggle.mutate({ id: a.id, enabled: v }, { onSuccess: () => toast.success(`${a.name} ${v ? "on" : "off"}.`) })} aria-label={`${a.name} automation`} />
        </span>
      ),
    },
    { key: "sent", header: "Sent (This Month)", align: "right", sortValue: (a) => a.sentThisMonth ?? 0, render: (a) => <span className="tabular">{a.sentThisMonth ? fmtCount(a.sentThisMonth) : "—"}</span> },
    { key: "last", header: "Last Run", hideOnMobile: true, render: (a) => (a.lastRun ? <span className="text-sm">{inboxTime(a.lastRun, now)}{a.lastRun.slice(0, 10) === now.slice(0, 10) ? "" : `, ${clock(a.lastRun)}`}</span> : "—") },
  ];

  return (
    <div className="space-y-grid">
      <div className="grid gap-grid xl:grid-cols-dash-3-2">
        <Card title="Automations" icon={Settings2}>
          <AsyncContent query={query} compact skeleton={<TableSkeleton rows={8} columns={6} />}>
            {(rows) => (
              <DataTable
                empty={{ title: "No automations yet", description: "Switch one on to send messages by itself." }} caption="Automations"
                columns={columns}
                rows={rows}
                rowKey={(a) => a.id}
                density="compact"
                cardsOnPhone
                onRowClick={(a) => onSelect(a.id)}
                rowActions={(a) => (
                  <CardMenu
                    label={`Actions for ${a.name}`}
                    items={[
                      { label: "Edit", permission: "communication.edit" as const, icon: Pencil, onSelect: () => onSelect(a.id) },
                      { label: "Send test to me", permission: "communication.edit" as const, icon: Send, onSelect: () => test.mutate(a.id, { onSuccess: (to) => toast.success(`Test sent to ${to}.`) }) },
                      { label: "View log", icon: ScrollText, onSelect: () => onGo({ tab: "logs", id: a.id }) },
                      ...(a.builtIn ? [] : [{ label: "Delete", permission: "communication.delete" as const, icon: Trash2, tone: "danger" as const, onSelect: () => remove.mutate(a.id, { onSuccess: () => toast.success("Automation deleted.") }) }]),
                    ]}
                  />
                )}
              />
            )}
          </AsyncContent>
        </Card>
        <EditAutomation key={selected?.id ?? "new"} automation={selected} templates={templates.data ?? []} />
      </div>
      <Card
        title="Templates"
        icon={FileText}
        actions={
          <Button variant="link" size="sm" onClick={() => onGo({ tab: "templates", id: "" })}>
            View All <ArrowRight aria-hidden />
          </Button>
        }
      >
        <AsyncContent query={templates} compact skeleton={<ListSkeleton rows={2} />}>
          {(list) => (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {["tpl-absent", "tpl-fee", "tpl-event", "tpl-emergency"]
                .map((tid) => list.find((t) => t.id === tid))
                .filter((t): t is Template => !!t)
                .map((t) => (
                  <TemplateCard key={t.id} t={t} onEdit={() => onEditTemplate(t)} />
                ))}
            </div>
          )}
        </AsyncContent>
      </Card>
    </div>
  );
}

const NEW: Automation = {
  id: "",
  name: "",
  source: "communication",
  trigger: "event-upcoming",
  triggerDetail: "1 day before, 9:00 AM",
  threshold: 1,
  time: "09:00",
  schoolDaysOnly: true,
  action: "notify-audience",
  actionLabel: "Reminder to the audience",
  audienceLabel: "The event's audience",
  channels: ["app"],
  templateId: "tpl-event",
  language: "per-parent",
  quietHours: true,
  enabled: true,
  sentThisMonth: null,
  lastRun: null,
  builtIn: false,
};

function EditAutomation({ automation, templates }: { automation: Automation | null; templates: Template[] }) {
  const quiet = useQuietHoursText();
  const [a, setA] = useState<Automation>(automation ?? NEW);
  const save = useSaveAutomation();
  const test = useSendTest();
  useEffect(() => setA(automation ?? NEW), [automation]);
  const tpl = templates.find((t) => t.id === a.templateId) ?? null;
  const body = tpl?.body.en ?? "";
  const check = body ? validateTemplate(body, KNOWN_VARIABLES) : null;
  const set = (patch: Partial<Automation>) => setA((x) => ({ ...x, ...patch }));
  const toggleChannel = (c: Channel) => set({ channels: a.channels.includes(c) ? a.channels.filter((x) => x !== c) : [...a.channels, c] });

  return (
    <Card
      title={automation ? "Edit Automation" : "New Automation"}
      icon={Pencil}
      actions={
        <StatusChip tone="success" size="md">
          <Settings2 className="h-3.5 w-3.5" aria-hidden />
          Auto
        </StatusChip>
      }
    >
      <div className="space-y-3.5">
        <FormField label="Automation Name" required>
          <Input value={a.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Event reminder" />
        </FormField>
        <div>
          <p className="mb-1.5 text-sm font-medium text-fg">Trigger</p>
          <div className="flex flex-wrap items-center gap-3 text-sm text-fg">
            {a.time !== null && (
              <span className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-fg-muted" aria-hidden /> Time:
                <TimeSelect value={a.time} onChange={(time) => set({ time, triggerDetail: a.triggerDetail.replace(/\d{1,2}:\d{2} (AM|PM)/, clock(`0000-00-00T${time}`)) })} from="06:00" to="20:00" step={10} aria-label="Run time" className="w-36" />
              </span>
            )}
            {a.threshold !== null && (
              <span className="flex items-center gap-2">
                Threshold:
                <NumberStepper value={a.threshold} onChange={(threshold) => set({ threshold })} min={1} max={100} label="Threshold" />
              </span>
            )}
            <label className="flex items-center gap-2">
              <Switch checked={a.schoolDaysOnly} onCheckedChange={(v) => set({ schoolDaysOnly: v })} aria-label="Only on school days" />
              Only on school days
            </label>
          </div>
          <p className="mt-1 text-xs text-fg-muted">{a.triggerDetail}</p>
        </div>
        <FormField label="Audience">
          <Input value={a.audienceLabel} readOnly aria-readonly className="bg-surface-muted" />
        </FormField>
        <div>
          <p className="mb-1.5 text-sm font-medium text-fg">Channel(s)</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Channels">
            {(["app", "sms", "email"] as Channel[]).map((c) => (
              <button key={c} type="button" aria-pressed={a.channels.includes(c)} onClick={() => toggleChannel(c)} className="rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                <StatusChip tone={a.channels.includes(c) ? CHANNEL[c].tone : "neutral"} size="md" appearance={a.channels.includes(c) ? "soft" : "outline"}>
                  {a.channels.includes(c) ? "✓ " : ""}
                  {CHANNEL[c].label}
                </StatusChip>
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-fg">Template Preview</p>
            <Dropdown
              label="Template"
              value={a.templateId ?? ""}
              onSelect={(v) => set({ templateId: v || null })}
              items={[{ value: "", label: "No template (action text)" }, ...templates.map((t) => ({ value: t.id, label: t.name }))]}
              trigger={
                <Button variant="outline" size="sm" shape="pill">
                  {tpl?.name ?? "Pick a template"}
                </Button>
              }
            />
          </div>
          <div className="rounded-tile bg-success-soft/50 p-3 text-sm text-fg">{body ? <HighlightedTemplate body={body} /> : <p className="text-fg-muted">{a.actionLabel}</p>}</div>
          {check && (
            <p className={cn("mt-1 text-xs", check.ok ? "text-success" : "text-danger")} role="status">
              {check.ok ? `✓ ${extractVariables(body).length} variables, all filled automatically` : check.unknown.length ? `Unknown variable ${check.unknown.map((v) => `{${v}}`).join(", ")}` : "Check the { } in the template"}
            </p>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Language">
            <Dropdown
              label="Language"
              value={a.language}
              onSelect={(v) => set({ language: v as LanguageMode })}
              items={(Object.keys(LANG_LABEL) as LanguageMode[]).map((l) => ({ value: l, label: LANG_LABEL[l] }))}
              trigger={
                <Button variant="outline" className="w-full justify-between">
                  <Globe aria-hidden /> {LANG_LABEL[a.language]}
                </Button>
              }
            />
          </FormField>
          <FormField label="Quiet Hours">
            <label className="flex h-10 items-center gap-2 text-sm text-fg">
              <Switch checked={a.quietHours} onCheckedChange={(v) => set({ quietHours: v })} aria-label="Respect quiet hours" />
              <Moon className="h-4 w-4 text-fg-muted" aria-hidden /> {quiet?.range ?? "Off in Settings"}
            </label>
          </FormField>
        </div>
        {a.source === "attendance" && <AutoChip label="Also on" rule="Attendance › Alerts (same rule)" />}
        <div className="flex flex-wrap gap-2 pt-1">
          <Button permission="communication.edit" variant="outline-primary" shape="pill" disabled={!a.id} loading={test.isPending} onClick={() => test.mutate(a.id, { onSuccess: (to) => toast.success(`Test sent to ${to}.`) })}>
            <Send aria-hidden />
            Send test to me
          </Button>
          <Button permission="communication.edit"
            shape="pill"
            className="flex-1"
            loading={save.isPending}
            onClick={() => save.mutate({ ...a, source: a.source as SourceModule }, { onSuccess: () => toast.success("Automation saved.") })}
          >
            <Save aria-hidden />
            Save Changes
          </Button>
        </div>
      </div>
    </Card>
  );
}

/* ── Templates ────────────────────────────────────────────────────────── */

const SOURCES: (SourceModule | "all")[] = ["all", "communication", "attendance", "finance", "exams", "timetable", "calendar", "students", "admissions"];

function TemplatesTab({ source, q, onFilter, onEdit }: { source: string; q: string; onFilter: (p: { source?: string; q?: string }) => void; onEdit: (t: Template) => void }) {
  const query = useTemplates({ source: source as SourceModule | "all", search: q });
  return (
    <Card
      title="Templates"
      icon={FileText}
      wrapHeader
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Dropdown
            label="Module"
            value={source}
            onSelect={(v) => onFilter({ source: v })}
            items={SOURCES.map((s) => ({ value: s, label: s === "all" ? "All modules" : SOURCE[s].label }))}
            trigger={
              <Button variant="outline" size="sm" shape="pill">
                {source === "all" ? "All modules" : SOURCE[source as SourceModule].label}
              </Button>
            }
          />
          <SearchField value={q} onChange={(v) => onFilter({ q: v })} label="Search templates" className="w-full sm:w-56" />
        </div>
      }
    >
      <AsyncContent query={query} compact skeleton={<ListSkeleton rows={4} />} empty={{ title: "No templates", icon: FileText }}>
        {(list) => (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {list.map((t) => (
              <TemplateCard key={t.id} t={t} onEdit={() => onEdit(t)} />
            ))}
          </div>
        )}
      </AsyncContent>
    </Card>
  );
}

/* ── Logs ─────────────────────────────────────────────────────────────── */

function LogsTab({ source, status, q, automationId, onFilter }: { source: string; status: string; q: string; automationId: string; onFilter: (p: { source?: string; status?: string; q?: string; id?: string }) => void }) {
  const query = useLogs({ source: source as SourceModule | "all", status: status as "all", search: q, automationId: automationId || undefined });
  const columns: DataTableColumn<CampaignRow & { failed: number }>[] = [
    { key: "at", header: "Time", sortValue: (r) => r.at ?? "", render: (r) => (r.at ? <span className="tabular text-sm">{r.at.slice(5, 10).replace("-", "/")} · {clock(r.at)}</span> : "—") },
    { key: "source", header: "Source", render: (r) => <StatusChip tone={SOURCE[r.source].tone}>{SOURCE[r.source].label}</StatusChip> },
    { key: "trigger", header: "Trigger", hideOnMobile: true, render: (r) => <span className="text-sm text-fg-muted">{r.trigger}</span> },
    { key: "name", header: "Message", card: "title", render: (r) => <span className="font-medium">{r.name}</span> },
    { key: "recipients", header: "Recipients", align: "right", sortValue: (r) => r.recipients, render: (r) => <span className="tabular">{fmtCount(r.recipients)}</span> },
    { key: "channels", header: "Channels", render: (r) => <ChannelIcons channels={r.channels} /> },
    { key: "status", header: "Status", render: (r) => <MessageStatusChip status={r.status} progress={r.progress} /> },
    { key: "delivered", header: "Delivered", align: "right", render: (r) => (r.deliveredPct === null ? "—" : <span className="tabular">{r.deliveredPct}%</span>) },
    { key: "failed", header: "Failed", align: "right", render: (r) => (r.failed ? <span className="tabular text-danger">{fmtCount(r.failed)}</span> : <span className="text-fg-muted">0</span>) },
  ];
  return (
    <Card
      title="Logs"
      icon={ScrollText}
      wrapHeader
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl ariaLabel="Status" size="sm" value={status} onChange={(v) => onFilter({ status: v })} options={[{ value: "all", label: "All" }, { value: "sent", label: "Sent" }, { value: "scheduled", label: "Scheduled" }, { value: "failed", label: "With failures", tone: "danger" }]} />
          <Dropdown
            label="Module"
            value={source}
            onSelect={(v) => onFilter({ source: v })}
            items={SOURCES.map((s) => ({ value: s, label: s === "all" ? "All modules" : SOURCE[s].label }))}
            trigger={
              <Button variant="outline" size="sm" shape="pill">
                {source === "all" ? "All modules" : SOURCE[source as SourceModule].label}
              </Button>
            }
          />
          {automationId && (
            <Button variant="soft" size="sm" shape="pill" onClick={() => onFilter({ id: "" })}>
              One automation ×
            </Button>
          )}
          <SearchField value={q} onChange={(v) => onFilter({ q: v })} label="Search the log" className="w-full sm:w-56" />
        </div>
      }
    >
      <AsyncContent query={query} compact skeleton={<TableSkeleton rows={8} columns={8} />} empty={{ title: "Nothing in the log for these filters", icon: ScrollText }}>
        {(rows) => <DataTable empty={{ title: "Nothing sent yet", description: "Messages appear here once they go out." }} caption="Outbox log" columns={columns} rows={rows} rowKey={(r) => r.id} pageSize={15} density="compact" cardsOnPhone />}
      </AsyncContent>
    </Card>
  );
}
