/** Shared by Email, SMS and Push: a test send, the platform outbox and the system template editor. */
import { useState } from "react";
import { FileText, Inbox, Pencil, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { countSms } from "@/lib/communication/sms";
import { formatDateTime, timeAgo } from "@/lib/format";
import { saveTemplate, sendTest } from "@/services/platform/platformOpsService";
import type { OutboxEntry, SystemTemplate, TemplateChannel } from "@/services/platform/platformOpsStore";

import { act, useOps } from "./opsHooks";
import { useCanEditPlatformSection } from "./usePlatformSettings";

const CHANNEL_LABEL = { email: "Email", sms: "SMS", push: "Push", webhook: "Webhook" } as const;

export function TestSendCard({ channel, placeholder, label }: { channel: "email" | "sms" | "push"; placeholder: string; label: string }) {
  const [to, setTo] = useState("");
  const canEdit = useCanEditPlatformSection(channel);
  const send = () => act(() => sendTest(channel, to), `Test ${CHANNEL_LABEL[channel].toLowerCase()} sent to ${to.trim()}. It's in the outbox below.`) && setTo("");
  return (
    <Card title={`Send a test ${channel === "push" ? "notification" : CHANNEL_LABEL[channel].toLowerCase()}`} icon={Send} subtitle="Checks the settings above. In mock mode it is logged, not delivered." className="p-card" wrapHeader>
      <div className="flex flex-wrap items-end gap-3">
        <FormField label={label} className="min-w-[14rem] flex-1">
          <Input value={to} onChange={(e) => setTo(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder={placeholder} disabled={!canEdit} />
        </FormField>
        <Button onClick={send} disabled={!canEdit || !to.trim()}>
          <Send aria-hidden />
          Send test
        </Button>
      </div>
    </Card>
  );
}

export function OutboxCard({ channels }: { channels: OutboxEntry["channel"][] }) {
  const { outbox } = useOps();
  const rows = outbox.filter((o) => channels.includes(o.channel));
  const columns: DataTableColumn<OutboxEntry>[] = [
    { key: "at", header: "When", render: (o) => <span className="whitespace-nowrap text-xs text-fg-muted">{timeAgo(o.at)}</span>, sortValue: (o) => o.at },
    { key: "channel", header: "Channel", render: (o) => <StatusChip tone="neutral">{CHANNEL_LABEL[o.channel]}</StatusChip>, showFrom: 640 },
    { key: "to", header: "To", card: "title", render: (o) => <span className="break-all text-sm text-fg">{o.to}</span> },
    { key: "subject", header: "What", render: (o) => <span className="text-sm text-fg-muted">{o.subject}</span>, showFrom: 760 },
    { key: "status", header: "Status", render: (o) => <StatusChip tone={o.status === "failed" ? "danger" : "success"} dot>{o.status === "failed" ? "Failed" : o.status === "delivered" ? "Delivered" : "Sent"}</StatusChip> },
  ];
  return (
    <Card title="Platform outbox" icon={Inbox} subtitle="Test messages from these settings." className="p-card">
      <DataTable caption="Platform outbox" columns={columns} rows={rows} rowKey={(o) => o.id} pageSize={5} cardsOnPhone empty={{ title: "Nothing sent yet", description: "Test messages appear here." }} />
    </Card>
  );
}

function TemplateDrawer({ template, onClose }: { template: SystemTemplate | null; onClose: () => void }) {
  const [lang, setLang] = useState<"en" | "ne">("en");
  const [draft, setDraft] = useState<Pick<SystemTemplate, "subject" | "body"> | null>(null);
  const canEdit = useCanEditPlatformSection(template?.channel ?? "email");
  const value = draft ?? (template ? { subject: template.subject, body: template.body } : null);
  const close = () => {
    setDraft(null);
    setLang("en");
    onClose();
  };
  if (!template || !value) return <Drawer open={false} onOpenChange={close} title="">{null}</Drawer>;
  const set = (part: "subject" | "body", text: string) => setDraft({ ...value, [part]: { ...value[part], [lang]: text } });
  const sms = countSms(value.body[lang]);
  const fill = (text: string) => text.replace(/\{\{(\w+)\}\}/g, (_, v: string) => SAMPLE[v] ?? `[${v}]`);
  const save = () => act(() => saveTemplate(template.id, value), `“${template.name}” saved.`) && close();
  return (
    <Drawer
      open
      onOpenChange={(open) => !open && close()}
      title={`${template.channel === "email" ? "Email" : "SMS"}: ${template.name}`}
      description={`Variables: ${template.variables.map((v) => `{{${v}}}`).join(" ")}`}
      footer={
        <div className="flex justify-end gap-2 border-t border-border p-4">
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!canEdit || !draft}>
            Save template
          </Button>
        </div>
      }
    >
      <div className="space-y-4 p-5">
        <SegmentedControl semantics="radio" ariaLabel="Language" value={lang} onChange={setLang} options={[{ value: "en", label: "English" }, { value: "ne", label: "नेपाली" }]} size="sm" />
        {template.channel === "email" && (
          <FormField label="Subject">
            <Input value={value.subject[lang]} onChange={(e) => set("subject", e.target.value)} disabled={!canEdit} />
          </FormField>
        )}
        <FormField label="Message" hint={template.channel === "sms" ? `${sms.length} characters · ${sms.segments} SMS${sms.encoding === "unicode" ? " · Nepali text: 70 characters per SMS" : ""}` : undefined}>
          <Textarea value={value.body[lang]} onChange={(e) => set("body", e.target.value)} rows={template.channel === "sms" ? 4 : 9} disabled={!canEdit} />
        </FormField>
        <div className="rounded-tile border border-border bg-surface-muted/50 p-4">
          <p className="text-2xs font-semibold uppercase tracking-wide text-fg-muted">Preview</p>
          {template.channel === "email" && <p className="mt-2 text-sm font-semibold text-fg">{fill(value.subject[lang])}</p>}
          <p className="mt-2 whitespace-pre-line text-sm text-fg">{fill(value.body[lang])}</p>
        </div>
      </div>
    </Drawer>
  );
}

const SAMPLE: Record<string, string> = {
  name: "Anita Shrestha",
  school: "Sunrise Academy",
  product: "SchoolOS",
  username: "anita.shrestha",
  password: "Kx7#mP2q",
  link: "https://sunrise.schoolos.com.np",
  minutes: "5",
  code: "482913",
  company: "SchoolOS Pvt. Ltd.",
  number: "INV-2082-0142",
  amount: "Rs 48,000",
  due: "15 Poush 2082",
  date: "12 Dec 2026",
  plan: "Standard",
  days: "7",
  reason: "Unpaid invoice",
  agent: "Support Agent",
  mode: "read-only",
  time: "10:30 AM",
  text: "Fees are due on Friday.",
};

export function TemplatesCard({ channel }: { channel: TemplateChannel }) {
  const { templates } = useOps();
  const [open, setOpen] = useState<SystemTemplate | null>(null);
  const rows = templates.filter((t) => t.channel === channel);
  const columns: DataTableColumn<SystemTemplate>[] = [
    { key: "name", header: "Template", card: "title", render: (t) => <span className="font-medium text-fg">{t.name}</span> },
    { key: "preview", header: channel === "email" ? "Subject" : "Message", render: (t) => <span className="line-clamp-1 text-sm text-fg-muted">{channel === "email" ? t.subject.en : t.body.en}</span>, showFrom: 640 },
    { key: "ne", header: "Nepali", render: (t) => <StatusChip tone={t.body.ne.trim() ? "success" : "warning"}>{t.body.ne.trim() ? "Ready" : "Missing"}</StatusChip>, showFrom: 760 },
    { key: "changed", header: "Changed", render: (t) => <span className="whitespace-nowrap text-xs text-fg-muted" title={formatDateTime(t.updatedAt)}>{timeAgo(t.updatedAt)}</span>, showFrom: 900 },
    {
      key: "edit",
      header: <span className="sr-only">Edit</span>,
      align: "right",
      render: (t) => (
        <Button size="xs" variant="outline" onClick={() => setOpen(t)}>
          <Pencil aria-hidden />
          Edit
        </Button>
      ),
    },
  ];
  return (
    <Card title={channel === "email" ? "System emails" : "System SMS"} icon={FileText} subtitle={channel === "email" ? "What the platform sends schools and their people. English and Nepali." : "Codes, login details and reminders. English and Nepali."} className="p-card">
      <DataTable caption={channel === "email" ? "System email templates" : "System SMS templates"} columns={columns} rows={rows} rowKey={(t) => t.id} cardsOnPhone />
      <TemplateDrawer template={open} onClose={() => setOpen(null)} />
    </Card>
  );
}
