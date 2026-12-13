import { useState } from "react";
import { Ban, Copy, KeyRound, Pencil, Plug, Plus, Send, Trash2, Webhook as WebhookIcon } from "lucide-react";
import { toast } from "sonner";

import { act, useOps } from "@/components/platform/settings/opsHooks";
import { ChoiceChips } from "@/components/platform/settings/PlatformField";
import { PlatformField } from "@/components/platform/settings/PlatformField";
import { PlatformSectionHeading } from "@/components/platform/settings/PlatformSectionHeading";
import { useCanEditPlatformSection, usePlatformField } from "@/components/platform/settings/usePlatformSettings";
import { useCodeGate } from "@/components/platform/useCodeGate";
import { SettingsCard } from "@/components/settings/module/SettingRow";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatDate, timeAgo } from "@/lib/format";
import { API_SCOPES, createApiKey, removeWebhook, revokeApiKey, saveWebhook, testWebhook, WEBHOOK_EVENTS } from "@/services/platform/platformOpsService";
import type { ApiKey, Webhook } from "@/services/platform/platformOpsStore";

const SCOPE_CHOICES = API_SCOPES.map((s) => ({ value: s, label: s }));
const EVENT_CHOICES = WEBHOOK_EVENTS.map((e) => ({ value: e, label: e }));
const EXPIRY = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "1 year" },
  { value: "never", label: "Never" },
] as const;

function NewKeyDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<string[]>(["schools:read"]);
  const [expiry, setExpiry] = useState<(typeof EXPIRY)[number]["value"]>("90");
  const [secret, setSecret] = useState<string | null>(null);
  const close = () => {
    setName("");
    setScopes(["schools:read"]);
    setExpiry("90");
    setSecret(null);
    onClose();
  };
  const create = () => {
    try {
      const made = createApiKey({ name, scopes, expiresInDays: expiry === "never" ? null : Number(expiry) });
      setSecret(made.secret);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const copy = () => {
    if (!secret) return;
    void navigator.clipboard?.writeText(secret).then(
      () => toast.success("Key copied."),
      () => toast.error("Couldn't copy. Select the key and copy it."),
    );
  };
  return (
    <Drawer
      open={open}
      onOpenChange={(o) => !o && close()}
      title={secret ? "Copy your key now" : "New API key"}
      description={secret ? "This is the only time the full key is shown." : "For a partner system that reads or changes platform data."}
      footer={
        <div className="flex justify-end gap-2 border-t border-border p-4">
          {secret ? (
            <Button onClick={close}>I've saved it</Button>
          ) : (
            <>
              <Button variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button onClick={create}>Create key</Button>
            </>
          )}
        </div>
      }
    >
      <div className="space-y-5 p-5">
        {secret ? (
          <>
            <div className="flex items-center gap-2 rounded-tile border border-border bg-surface-muted/60 p-3">
              <code className="min-w-0 flex-1 break-all font-mono text-sm text-fg" data-testid="api-key-secret">
                {secret}
              </code>
              <Button size="sm" variant="outline" onClick={copy}>
                <Copy aria-hidden />
                Copy
              </Button>
            </div>
            <Callout tone="warning" title="Store it somewhere safe">
              We keep only the first characters. If it's lost, revoke it and make a new one.
            </Callout>
          </>
        ) : (
          <>
            <FormField label="Name" hint="What uses it, e.g. “Accounting sync”.">
              <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            </FormField>
            <FormField label="What it can do">
              <ChoiceChips label="Scopes" options={SCOPE_CHOICES} value={scopes} onChange={setScopes} />
            </FormField>
            <FormField label="Expires">
              <SegmentedControl semantics="radio" ariaLabel="Expires" value={expiry} onChange={setExpiry} options={EXPIRY.map((e) => ({ value: e.value, label: e.label }))} size="sm" />
            </FormField>
          </>
        )}
      </div>
    </Drawer>
  );
}

function ApiKeysCard({ gate }: { gate: (title: string, run: () => void) => void }) {
  const { apiKeys } = useOps();
  const canEdit = useCanEditPlatformSection("integrations");
  const [creating, setCreating] = useState(false);
  const columns: DataTableColumn<ApiKey>[] = [
    {
      key: "name",
      header: "Key",
      card: "title",
      render: (k) => (
        <div className="min-w-0">
          <p className="font-medium text-fg">{k.name}</p>
          <p className="font-mono text-2xs text-fg-muted">{k.prefix}…</p>
        </div>
      ),
    },
    { key: "scopes", header: "Can do", render: (k) => <span className="text-xs text-fg-muted">{k.scopes.join(", ")}</span>, showFrom: 900 },
    { key: "expires", header: "Expires", render: (k) => <span className="whitespace-nowrap text-xs text-fg-muted">{k.expiresAt ? formatDate(k.expiresAt) : "Never"}</span>, showFrom: 720 },
    { key: "used", header: "Last used", render: (k) => <span className="whitespace-nowrap text-xs text-fg-muted">{k.lastUsedAt ? timeAgo(k.lastUsedAt) : "Not yet"}</span>, showFrom: 1000 },
    { key: "status", header: "Status", render: (k) => <StatusChip tone={k.status === "active" ? "success" : "neutral"} dot>{k.status === "active" ? "Active" : "Revoked"}</StatusChip> },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      render: (k) =>
        canEdit && k.status === "active" ? (
          <Button size="xs" variant="outline" onClick={() => gate(`Revoke the API key “${k.name}”`, () => act(() => revokeApiKey(k.id), "Key revoked. It stops working now."))}>
            <Ban aria-hidden />
            Revoke
          </Button>
        ) : null,
    },
  ];
  return (
    <Card
      title="API keys"
      icon={KeyRound}
      subtitle="Each key is shown once, when it's made."
      className="p-card"
      wrapHeader
      actions={
        canEdit && (
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus aria-hidden />
            New key
          </Button>
        )
      }
    >
      <DataTable caption="API keys" columns={columns} rows={apiKeys} rowKey={(k) => k.id} cardsOnPhone empty={{ title: "No API keys", description: "Make one for each system that connects." }} />
      <NewKeyDrawer open={creating} onClose={() => setCreating(false)} />
    </Card>
  );
}

type HookDraft = { id?: string; url: string; events: string[]; status: Webhook["status"]; secretSet: boolean };

function WebhookDrawer({ initial, onClose }: { initial: HookDraft | null; onClose: () => void }) {
  const [draft, setDraft] = useState(initial);
  if (!draft) return <Drawer open={false} onOpenChange={onClose} title="">{null}</Drawer>;
  const set = (patch: Partial<HookDraft>) => setDraft({ ...draft, ...patch });
  const save = () => act(() => saveWebhook(draft), draft.id ? "Webhook saved." : "Webhook added. Send a test event to check it.") && onClose();
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title={draft.id ? "Edit webhook" : "New webhook"}
      description="We send a POST to this address when an event happens."
      footer={
        <div className="flex justify-end gap-2 border-t border-border p-4">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>{draft.id ? "Save" : "Add webhook"}</Button>
        </div>
      }
    >
      <div className="space-y-5 p-5">
        <FormField label="Address">
          <Input value={draft.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://partner.example.com/hooks/schoolos" className="font-mono" />
        </FormField>
        <FormField label="Events">
          <ChoiceChips label="Events" options={EVENT_CHOICES} value={draft.events} onChange={(events) => set({ events })} />
        </FormField>
        <FormField label="Status">
          <SegmentedControl semantics="radio" ariaLabel="Status" value={draft.status} onChange={(status) => set({ status })} options={[{ value: "active", label: "Active" }, { value: "paused", label: "Paused" }]} size="sm" />
        </FormField>
        <label className="flex items-center gap-2 text-sm text-fg">
          <Checkbox checked={draft.secretSet} onCheckedChange={(on) => set({ secretSet: on === true })} />
          Sign each request with a secret (set on the server)
        </label>
      </div>
    </Drawer>
  );
}

function WebhooksCard() {
  const { webhooks, deliveries } = useOps();
  const canEdit = useCanEditPlatformSection("integrations");
  const [open, setOpen] = useState<HookDraft | null>(null);
  const [removing, setRemoving] = useState<Webhook | null>(null);
  const columns: DataTableColumn<Webhook>[] = [
    { key: "url", header: "Address", card: "title", render: (w) => <span className="break-all font-mono text-xs text-fg">{w.url}</span> },
    { key: "events", header: "Events", render: (w) => <span className="text-xs text-fg-muted">{w.events.join(", ")}</span>, showFrom: 900 },
    {
      key: "last",
      header: "Last delivery",
      showFrom: 640,
      render: (w) => {
        const d = deliveries.find((x) => x.webhookId === w.id);
        return d ? <StatusChip tone={d.status < 300 ? "success" : "danger"} dot>{`${d.status} · ${timeAgo(d.at)}`}</StatusChip> : <span className="text-xs text-fg-muted">None yet</span>;
      },
    },
    { key: "status", header: "Status", render: (w) => <StatusChip tone={w.status === "active" ? "success" : "neutral"} dot>{w.status === "active" ? "Active" : "Paused"}</StatusChip> },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      render: (w) =>
        canEdit ? (
          <div className="flex justify-end gap-1.5">
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                try {
                  const d = testWebhook(w.id);
                  if (d.status < 300) toast.success(`Test event delivered (${d.status}, ${d.ms} ms).`);
                  else toast.error(`The address answered ${d.status}. Check the partner system.`);
                } catch (e) {
                  toast.error((e as Error).message);
                }
              }}
            >
              <Send aria-hidden />
              Send test
            </Button>
            <Button size="xs" variant="ghost" onClick={() => setOpen({ ...w })} aria-label={`Edit ${w.url}`}>
              <Pencil aria-hidden />
            </Button>
            <Button size="xs" variant="ghost" onClick={() => setRemoving(w)} aria-label={`Remove ${w.url}`}>
              <Trash2 aria-hidden />
            </Button>
          </div>
        ) : null,
    },
  ];
  const recent = deliveries.slice(0, 8);
  return (
    <Card
      title="Webhooks"
      icon={WebhookIcon}
      subtitle="Tell partner systems when something happens."
      className="p-card"
      wrapHeader
      actions={
        canEdit && (
          <Button size="sm" variant="outline" onClick={() => setOpen({ url: "", events: [], status: "active", secretSet: true })}>
            <Plus aria-hidden />
            New webhook
          </Button>
        )
      }
    >
      <DataTable caption="Webhooks" columns={columns} rows={webhooks} rowKey={(w) => w.id} cardsOnPhone empty={{ title: "No webhooks", description: "Add an address to receive events." }} />
      {recent.length > 0 && (
        <div className="mt-5">
          <p className="mb-2 text-2xs font-semibold uppercase tracking-wide text-fg-muted">Recent deliveries</p>
          <ul className="divide-y divide-border rounded-tile border border-border" aria-label="Recent deliveries">
            {recent.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                <span className="font-mono text-fg">{d.event}</span>
                <span className="min-w-0 flex-1 truncate text-fg-muted">{webhooks.find((w) => w.id === d.webhookId)?.url}</span>
                <span className="tabular text-fg-muted">{d.ms} ms</span>
                <StatusChip tone={d.status < 300 ? "success" : "danger"}>{String(d.status)}</StatusChip>
                <span className="text-fg-muted">{timeAgo(d.at)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <WebhookDrawer key={open?.id ?? (open ? "new" : "none")} initial={open} onClose={() => setOpen(null)} />
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        icon={Trash2}
        title="Remove this webhook?"
        description={removing ? `${removing.url} stops getting events.` : undefined}
        confirmLabel="Remove"
        variant="danger"
        onConfirm={() => {
          if (removing) act(() => removeWebhook(removing.id), "Webhook removed.");
          setRemoving(null);
        }}
      />
    </Card>
  );
}

const SERVICES = [
  { name: "SMS gateway", detail: "Sparrow SMS · see SMS settings", ok: true },
  { name: "Email", detail: "SMTP · see Email settings", ok: true },
  { name: "Push", detail: "Firebase · see Push settings", ok: true },
  { name: "AI", detail: "See AI settings", ok: true },
  { name: "Payments", detail: "eSewa and Khalti · see Plans & Billing", ok: true },
  { name: "Maps", detail: "Key below", ok: false },
];

export function IntegrationsSection() {
  const gate = useCodeGate();
  const maps = !!usePlatformField("integrations.mapsKey").current;
  return (
    <>
      <PlatformSectionHeading section="integrations" />
      <Callout tone="info" icon={KeyRound} title="Secrets are placeholders">
        In this demo nothing secret is stored in the browser. The real keys live on the server.
      </Callout>
      <ApiKeysCard gate={gate.ask} />
      <WebhooksCard />
      <Card title="Connected services" icon={Plug} subtitle="What the platform talks to." className="p-card" wrapHeader>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map((svc) => ({ ...svc, ok: svc.name === "Maps" ? maps : svc.ok })).map((s) => (
            <div key={s.name} className="rounded-tile border border-border p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-fg">{s.name}</p>
                <StatusChip tone={s.ok ? "success" : "neutral"} dot>
                  {s.ok ? "Connected" : "Not set"}
                </StatusChip>
              </div>
              <p className="mt-1 text-xs text-fg-muted">{s.detail}</p>
            </div>
          ))}
        </div>
      </Card>
      <SettingsCard title="Other services" icon={Plug}>
        <PlatformField field="integrations.mapsKey" gate={gate.ask} />
        <PlatformField field="integrations.calendarSync" />
      </SettingsCard>
      {gate.dialog}
    </>
  );
}
