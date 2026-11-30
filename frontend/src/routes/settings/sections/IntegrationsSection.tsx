import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CalendarClock, Copy, HardDrive, Mail, MessageSquare, Radio, RefreshCw, Settings2, Wallet, Zap, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { usePermissions } from "@/components/access/useAccess";
import { withTwoStep } from "@/components/access/twoStep";
import { ConnectionStatus } from "@/components/settings/module/ConnectionStatus";
import { LeaveGuard } from "@/components/settings/module/DraftBar";
import { SecretField } from "@/components/settings/module/SecretField";
import { SectionHeading } from "@/components/settings/module/SectionHeading";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";
import { IconTile } from "@/components/ui/IconTile";
import { Input } from "@/components/ui/input";
import { ModuleActionCard } from "@/components/ui/ModuleActionCard";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { useSchoolSetting } from "@/hooks/settings/useSettings";
import { sameValue } from "@/lib/settings/diff";
import { INTEGRATIONS, type IntegrationInfo } from "@/lib/settings/integrations";
import { schoolSlug, emailDomain } from "@/services/branding";
import { integrationService, type IntegrationSave } from "@/services/integrationService";
import { canEditKey } from "@/services/settingsService";
import type { Permission } from "@/lib/access/permissions";

const GROUPS: { id: IntegrationInfo["group"]; label: string; icon: LucideIcon }[] = [
  { id: "payments", label: "Payments", icon: Wallet },
  { id: "sms", label: "SMS gateway", icon: MessageSquare },
  { id: "email", label: "Email", icon: Mail },
  { id: "calendar", label: "Calendar sync", icon: CalendarClock },
  { id: "backup", label: "Backup storage", icon: HardDrive },
];

const fail = (e: Error) => toast.error(e.message);

function ConfigureDrawer({ info, permission, onClose }: { info: IntegrationInfo; permission: Permission; onClose: () => void }) {
  const saved = useSchoolSetting(info.key);
  const initial = (): IntegrationSave => ({ enabled: saved.enabled, mode: saved.mode, fields: Object.fromEntries(info.fields.map((f) => [f.id, saved.fields[f.id] ?? ""])), secrets: {} });
  const [form, setForm] = useState(initial);
  const [discard, setDiscard] = useState(false);
  // An emptied key box is not a change.
  const typed = Object.fromEntries(Object.entries(form.secrets).filter(([, v]) => v));
  const dirty = !sameValue({ ...form, secrets: typed }, initial());
  const save = useMutation({
    mutationFn: () => integrationService.save(info.id, form),
    onSuccess: () => {
      toast.success(`${info.name} saved.`);
      onClose();
    },
    onError: fail,
  });
  const close = () => (dirty ? setDiscard(true) : onClose());

  return (
    <Drawer
      open
      onOpenChange={(open) => !open && close()}
      title={info.name}
      description={info.description}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" shape="pill" onClick={close}>
            Cancel
          </Button>
          <Button shape="pill" disabled={!dirty} loading={save.isPending} onClick={() => withTwoStep(permission, () => save.mutate())}>
            Save
          </Button>
        </div>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (dirty) withTwoStep(permission, () => save.mutate());
        }}
      >
        <label className="flex items-center justify-between gap-3 text-sm font-medium text-fg">
          Switched on
          <Switch checked={form.enabled} onCheckedChange={(enabled) => setForm((f) => ({ ...f, enabled }))} aria-label={`${info.name} switched on`} size="md" />
        </label>
        {info.modes && (
          <div>
            <p className="mb-1.5 text-sm font-medium text-fg">Mode</p>
            <SegmentedControl semantics="radio" ariaLabel={`${info.name} mode`} value={form.mode} onChange={(mode) => setForm((f) => ({ ...f, mode }))} options={[{ value: "test", label: "Test" }, { value: "live", label: "Live" }]} />
            {form.mode === "live" && <p className="mt-1.5 text-xs text-warning">Live mode moves real money.</p>}
          </div>
        )}
        {info.fields.map((field) => (
          <FormField key={field.id} label={field.label} required={field.required}>
            <Input value={form.fields[field.id] ?? ""} placeholder={field.placeholder} autoComplete="off" onChange={(e) => setForm((f) => ({ ...f, fields: { ...f.fields, [field.id]: e.target.value } }))} />
          </FormField>
        ))}
        {info.secrets.map((secret) => (
          <div key={secret.id}>
            <p className="mb-1.5 text-sm font-medium text-fg">{secret.label}</p>
            <SecretField
              label={`${info.name} ${secret.label.toLowerCase()}`}
              isSet={!!saved.secrets[secret.id]?.set}
              masked={integrationService.masked(info.id, secret.id)}
              value={form.secrets[secret.id] ?? ""}
              onChange={(value) => setForm((f) => ({ ...f, secrets: { ...f.secrets, [secret.id]: value } }))}
              onReveal={() => integrationService.reveal(info.id, secret.id)}
              permission={permission}
            />
          </div>
        ))}
        {info.secrets.length > 0 && (
          <Callout tone="info" title="Keys stay on the server">
            In this demo the keys are placeholders held in memory. With a server, they are stored and used only there.
          </Callout>
        )}
        <button type="submit" hidden />
      </form>
      <ConfirmDialog open={discard} onOpenChange={setDiscard} variant="danger" title="Discard your changes?" confirmLabel="Discard" cancelLabel="Keep editing" onConfirm={onClose} />
      <LeaveGuard dirty={dirty} />
    </Drawer>
  );
}

function CalendarFeed({ token, permission }: { token: string; permission: Permission }) {
  const url = `webcal://${emailDomain()}/calendar/${schoolSlug()}.ics?token=${token}`;
  const [asking, setAsking] = useState(false);
  const renew = useMutation({ mutationFn: integrationService.regenerateCalendarToken, onSuccess: () => toast.success("New feed link created."), onError: fail });
  return (
    <div className="space-y-2">
      <label className="block text-xs font-medium text-fg-muted">
        iCal feed address
        <Input readOnly value={url} className="mt-1 font-mono text-xs" onFocus={(e) => e.target.select()} />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button
          size="xs"
          variant="outline"
          shape="pill"
          onClick={() =>
            void navigator.clipboard.writeText(url).then(
              () => toast.success("Feed address copied."),
              () => toast.error("Copy it from the box above."),
            )
          }
        >
          <Copy aria-hidden />
          Copy
        </Button>
        <Button size="xs" variant="ghost" shape="pill" onClick={() => setAsking(true)}>
          <RefreshCw aria-hidden />
          Regenerate token
        </Button>
      </div>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Create a new feed link?"
        description="Calendars subscribed to the old link stop updating."
        confirmLabel="Regenerate"
        loading={renew.isPending}
        onConfirm={() => {
          setAsking(false);
          withTwoStep(permission, () => renew.mutate());
        }}
      />
    </div>
  );
}

function Tile({ info, icon, permission, onConfigure }: { info: IntegrationInfo; icon: LucideIcon; permission: Permission; onConfigure: () => void }) {
  const setting = useSchoolSetting(info.key);
  const test = useMutation({
    mutationFn: () => integrationService.test(info.id),
    onSuccess: (r) => (r.ok ? toast.success(r.message) : toast.error(r.message)),
    onError: fail,
  });
  const toggle = useMutation({
    mutationFn: (enabled: boolean) => integrationService.save(info.id, { enabled, mode: setting.mode, fields: setting.fields, secrets: {} }),
    onSuccess: (s) => toast.success(`${info.name} switched ${s.enabled ? "on" : "off"}.`),
    onError: fail,
  });
  return (
    <div data-setting={info.key} className="setting-row relative h-full">
      <Card className="flex h-full flex-col gap-3 p-card">
        <div className="flex items-start gap-3">
          <IconTile icon={icon} tone={setting.enabled ? "brand" : "neutral"} />
          <div className="min-w-0 flex-1">
            <h3 className="flex flex-wrap items-center gap-2 text-title font-semibold text-fg">
              {info.name}
              {info.modes && setting.enabled && <StatusChip tone={setting.mode === "live" ? "success" : "info"}>{setting.mode === "live" ? "Live" : "Test mode"}</StatusChip>}
            </h3>
            <p className="text-xs text-fg-muted">{info.description}</p>
          </div>
          <Switch checked={setting.enabled} disabled={toggle.isPending} onCheckedChange={(on) => withTwoStep(permission, () => toggle.mutate(on))} aria-label={`${info.name} switched on`} />
        </div>
        <ConnectionStatus status={setting.enabled ? setting.status : "off"} message={setting.message} lastUsedAt={setting.lastUsedAt} lastTestedAt={setting.lastTestedAt} testing={test.isPending} />
        {info.id === "calendar" && setting.enabled && <CalendarFeed token={setting.fields.token ?? ""} permission={permission} />}
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          <Button size="sm" variant="outline-primary" shape="pill" loading={test.isPending} onClick={() => test.mutate()}>
            <Zap aria-hidden />
            Test connection
          </Button>
          {info.id !== "calendar" && (
            <Button size="sm" variant="ghost" shape="pill" onClick={onConfigure}>
              <Settings2 aria-hidden />
              Configure<span className="sr-only"> {info.name}</span>
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}

/** Communication & Integrations › Integrations. */
export function IntegrationsSection() {
  const [open, setOpen] = useState<IntegrationInfo | null>(null);
  const { check } = usePermissions();
  const permission: Permission = check("settings.integrations.edit") ? "settings.integrations.edit" : "settings.integrations.payments";
  const mine = INTEGRATIONS.filter((i) => canEditKey(i.key));
  const paymentsOnly = permission === "settings.integrations.payments";

  return (
    <>
      <SectionHeading section="integrations" description={paymentsOnly ? "Your payment gateways." : undefined} />
      {GROUPS.map((group) => {
        const items = mine.filter((i) => i.group === group.id);
        if (!items.length) return null;
        return (
          <section key={group.id} aria-labelledby={`integrations-${group.id}`} className="space-y-3">
            <h2 id={`integrations-${group.id}`} className="text-2xs font-semibold uppercase tracking-wider text-fg-muted">
              {group.label}
            </h2>
            <Stagger className="grid gap-grid md:grid-cols-2">
              {items.map((info) => (
                <StaggerItem key={info.id}>
                  <Tile info={info} icon={group.icon} permission={permission} onConfigure={() => setOpen(info)} />
                </StaggerItem>
              ))}
            </Stagger>
          </section>
        );
      })}
      {!paymentsOnly && (
        <section aria-labelledby="integrations-devices" className="space-y-3">
          <h2 id="integrations-devices" className="text-2xs font-semibold uppercase tracking-wider text-fg-muted">
            Attendance devices
          </h2>
          <div data-setting="integrations.devices" className="setting-row relative">
            <ModuleActionCard to="/attendance/live" icon={Radio} title="Cameras and readers" description="Status and restarts are managed in Live Monitor." />
          </div>
        </section>
      )}
      {paymentsOnly && (
        <p className="text-sm text-fg-muted">
          Which methods are accepted at the counter is set in{" "}
          <Link to="/finance/settings?section=methods" className="font-medium text-primary hover:underline">
            Finance Settings
          </Link>
          .
        </p>
      )}
      {open && <ConfigureDrawer key={open.id} info={open} permission={permission} onClose={() => setOpen(null)} />}
    </>
  );
}
