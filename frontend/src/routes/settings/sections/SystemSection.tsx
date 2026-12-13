import { useState, useSyncExternalStore } from "react";
import { Camera, Database, HardDrive, LifeBuoy, MessageSquare, RotateCcw, Sparkles, Wallet, Wrench } from "lucide-react";

import { useSession } from "@/components/access/useAccess";
import { DraftBar } from "@/components/settings/module/DraftBar";
import { SettingField } from "@/components/settings/module/fields";
import { SectionHeading } from "@/components/settings/module/SectionHeading";
import { SettingRow, SettingsCard } from "@/components/settings/module/SettingRow";
import { SystemAlertList } from "@/components/settings/module/SystemAlertList";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { InfoItem } from "@/components/ui/InfoItem";
import { KpiCard, KpiCardSkeleton } from "@/components/ui/KpiCard";
import { Timeline } from "@/components/ui/Timeline";
import { useDevices } from "@/hooks/attendance/useAttendance";
import { useCredits } from "@/hooks/communication/useCommunication";
import { useSetting, useSettingsDraft, useSettingsVersion } from "@/hooks/settings/useSettings";
import { useAIGloballyOn } from "@/hooks/useAI";
import { useFormat } from "@/hooks/useFormat";
import { platformSetting, subscribeEnforced } from "@/services/platform/enforcedRules";
import { formatBytes } from "@/lib/format";
import { backups } from "@/services/backupService";
import { resetDemoData } from "@/services/demoReset";
import { getSettingsState, settingsKey } from "@/services/settingsStore";
import { APP_VERSION, RELEASES } from "@/config/releases";

const KEYS = ["system.maintenance", "system.maintenanceMessage", "system.maintenanceUntil", "system.maintenanceRoles", "system.supportEmail", "system.supportPhone", "system.supportFullAccess", "system.aiFeatures"] as const;

/** The school's own AI switch; hidden while the platform doesn't let schools turn AI off. */
function SchoolAiCard({ draft, canEdit }: { draft: ReturnType<typeof useSettingsDraft<(typeof KEYS)[number]>>; canEdit: boolean }) {
  const mayTurnOff = useSyncExternalStore(subscribeEnforced, () => platformSetting("ai.schoolsCanTurnOff", true), () => true);
  const globalOn = useAIGloballyOn();
  return (
    <SettingsCard title="AI features" icon={Sparkles} subtitle={globalOn ? undefined : "AI is switched off for every school by the platform right now."}>
      {mayTurnOff ? <SettingField draft={draft} field="system.aiFeatures" disabled={!canEdit} /> : <p className="text-sm text-fg-muted">The platform keeps AI features on for every school.</p>}
    </SettingsCard>
  );
}

function Health() {
  const format = useFormat();
  useSettingsVersion();
  const credits = useCredits().data;
  const devices = useDevices().data;
  const gateways = [useSetting("integrations.esewa"), useSetting("integrations.khalti"), useSetting("integrations.fonepay"), useSetting("integrations.connectips")];
  const on = gateways.filter((g) => g.enabled);
  const healthy = on.filter((g) => g.status === "connected").length;
  const settings = Object.keys(getSettingsState().school).length;
  const saved = new Blob([typeof window === "undefined" ? "" : (window.localStorage.getItem(settingsKey()) ?? "")]).size;
  const stored = saved + backups().filter((b) => b.available).reduce((n, b) => n + b.sizeBytes, 0);
  const online = devices?.filter((d) => d.status === "online").length ?? 0;

  return (
    <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-3">
      <KpiCard iconStyle="tile" icon={Database} label="Data store" value="Healthy" valueSize="md" tone="success" footer={<span className="text-xs text-fg-muted">{format.number(settings)} school settings saved</span>} />
      {credits ? (
        <KpiCard iconStyle="tile" icon={MessageSquare} label="SMS credits" value={credits.balance} format={format.number} footer={<span className="text-xs text-fg-muted">About {format.number(credits.runwayDays)} school days left</span>} />
      ) : (
        <KpiCardSkeleton tile />
      )}
      <KpiCard iconStyle="tile" icon={Wallet} label="Payment gateways" value={`${format.number(healthy)} of ${format.number(on.length)}`} valueSize="md" footer={<span className="text-xs text-fg-muted">connected and tested</span>} />
      {devices ? (
        <KpiCard iconStyle="tile" icon={Camera} label="Attendance devices" value={`${format.number(online)} of ${format.number(devices.length)}`} valueSize="md" footer={<span className="text-xs text-fg-muted">online now</span>} />
      ) : (
        <KpiCardSkeleton tile />
      )}
      <KpiCard iconStyle="tile" icon={HardDrive} label="Storage used (estimate)" value={formatBytes(stored)} valueSize="md" footer={<span className="text-xs text-fg-muted">settings and this session's backups</span>} />
    </div>
  );
}

/** System › System & About. */
export function SystemSection() {
  const draft = useSettingsDraft("system", KEYS);
  const { user, roles } = useSession();
  const format = useFormat();
  const canEdit = user.roles.some((r) => roles.find((x) => x.id === r.roleId)?.permissions.includes("settings.system.edit"));
  const credits = useCredits().data?.balance;
  const [resetting, setResetting] = useState(false);
  const allowed = draft.values["system.maintenanceRoles"];

  return (
    <>
      <SectionHeading section="system" />
      <SystemAlertList smsCredits={credits} />
      <Health />

      <fieldset disabled={!canEdit} className="min-w-0 space-y-grid">
        <legend className="sr-only">Maintenance and support</legend>
        <SettingsCard title="Maintenance mode" icon={Wrench} subtitle={canEdit ? undefined : "Only a School Admin can change this"}>
          <SettingField draft={draft} field="system.maintenance" disabled={!canEdit} />
          <SettingField draft={draft} field="system.maintenanceMessage" as="textarea" disabled={!canEdit} />
          <SettingField draft={draft} field="system.maintenanceUntil" type="datetime-local" disabled={!canEdit} />
          <SettingRow settingKey="system.maintenanceRoles" stacked group edited={"system.maintenanceRoles" in draft.patch} error={draft.issueFor("system.maintenanceRoles")?.message}>
            <div className="grid gap-2 sm:grid-cols-3">
              {roles.map((role) => (
                <label key={role.id} className="flex items-center gap-2.5 text-sm text-fg">
                  <Checkbox checked={allowed.includes(role.id)} disabled={!canEdit || role.id === "school-admin"} onCheckedChange={(v) => draft.set("system.maintenanceRoles", v === true ? [...allowed, role.id] : allowed.filter((r) => r !== role.id))} />
                  {role.name}
                </label>
              ))}
            </div>
          </SettingRow>
        </SettingsCard>
        <SchoolAiCard draft={draft} canEdit={canEdit} />
        <SettingsCard title="Support contact" icon={LifeBuoy}>
          <SettingField draft={draft} field="system.supportEmail" type="email" disabled={!canEdit} />
          <SettingField draft={draft} field="system.supportPhone" type="tel" disabled={!canEdit} />
          <SettingField draft={draft} field="system.supportFullAccess" disabled={!canEdit} />
        </SettingsCard>
      </fieldset>

      <Card title="About" icon={Sparkles}>
        <div className="mb-card-body grid gap-4 sm:grid-cols-3">
          <InfoItem label="Version" value={APP_VERSION} />
          <InfoItem label="Released" value={format.date(RELEASES[0].date)} />
          <InfoItem label="Data" value={import.meta.env.VITE_USE_MOCKS === "false" ? "School server" : "Demo data in this browser"} wrap />
        </div>
        <h3 className="mb-2 text-sm font-semibold text-fg">Release notes</h3>
        <Timeline items={RELEASES.map((r) => ({ id: r.id, title: `${r.id} · ${r.title}`, description: r.detail, meta: format.date(r.date) }))} />
      </Card>

      {import.meta.env.DEV && (
        <Card title="Reset demo data" icon={RotateCcw} subtitle="Development only">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-xl text-sm text-fg-muted">Puts every module and every setting back to how the demo started, then reloads the app.</p>
            <Button variant="danger" shape="pill" onClick={() => setResetting(true)}>
              Reset demo data
            </Button>
          </div>
          <ConfirmDialog open={resetting} onOpenChange={setResetting} variant="danger" title="Reset all demo data?" description="Your changes in this browser are removed." confirmLabel="Reset and reload" onConfirm={resetDemoData} />
        </Card>
      )}

      <DraftBar draft={draft} permission="settings.system.edit" confirmTitle="Save system settings?" successMessage="System settings saved." />
    </>
  );
}
