import { AlertTriangle, Clock, KeyRound, Lock, MonitorCheck, Network, Plus, ShieldCheck, Smartphone } from "lucide-react";

import { AppliesToBadge, PlatformField } from "@/components/platform/settings/PlatformField";
import { PlatformSectionHeading } from "@/components/platform/settings/PlatformSectionHeading";
import { useCanEditPlatformSection, usePlatformField } from "@/components/platform/settings/usePlatformSettings";
import { SettingRow, SettingsCard } from "@/components/settings/module/SettingRow";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Switch } from "@/components/ui/switch";
import { TimeSelect } from "@/components/ui/TimeSelect";
import { platformDef, validatePlatform } from "@/lib/settings/platform/schema";
import { setDraft } from "@/services/platform/platformSettingsService";

/** Mock: the server would tell us the address this request came from. */
const MY_IP = "203.0.113.42";

function ConsoleHours() {
  const { value, current, edited } = usePlatformField("security.consoleHours");
  const canEdit = useCanEditPlatformSection("security");
  const hours = value as { enabled: boolean; from: string; to: string };
  const set = (patch: Partial<typeof hours>) => setDraft("security.consoleHours", { ...hours, ...patch });
  const def = platformDef("security.consoleHours");
  return (
    <SettingRow
      settingKey="security.consoleHours"
      edited={edited}
      group
      aside={<AppliesToBadge def={def} />}
      onReset={edited ? () => setDraft("security.consoleHours", current) : undefined}
      resetLabel="Undo this change"
      error={edited ? (validatePlatform("security.consoleHours", value) ?? undefined) : undefined}
    >
      <div className="flex flex-wrap items-center gap-3">
        <Switch checked={hours.enabled} onCheckedChange={(enabled) => set({ enabled })} disabled={!canEdit} aria-label="Limit console sign-in hours" />
        {hours.enabled && (
          <>
            <TimeSelect aria-label="From" value={hours.from} onChange={(from) => set({ from })} from="00:00" to="23:30" step={30} />
            <span className="text-sm text-fg-muted">to</span>
            <TimeSelect aria-label="To" value={hours.to} onChange={(to) => set({ to })} from="00:00" to="23:30" step={30} />
          </>
        )}
      </div>
    </SettingRow>
  );
}

function IpAllowlist() {
  const { value } = usePlatformField("security.ipAllowlist");
  const canEdit = useCanEditPlatformSection("security");
  const list = value as string[];
  const missingMe = list.length > 0 && !list.some((entry) => entry === MY_IP || entry.startsWith(`${MY_IP}/`) || (entry.includes("/") && entry.startsWith(MY_IP.split(".").slice(0, 3).join("."))));
  return (
    <PlatformField field="security.ipAllowlist" mono placeholder="203.0.113.0/24">
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {canEdit && !list.includes(MY_IP) && (
          <Button size="xs" variant="outline" onClick={() => setDraft("security.ipAllowlist", [...list, MY_IP])}>
            <Plus aria-hidden />
            Add my current IP ({MY_IP})
          </Button>
        )}
      </div>
      {missingMe && (
        <Callout tone="warning" icon={AlertTriangle} className="mt-3">
          Your current address ({MY_IP}) isn't on the list. Once this applies you'd be locked out of the console. Add it first.
        </Callout>
      )}
    </PlatformField>
  );
}

export function SecuritySection() {
  return (
    <>
      <PlatformSectionHeading section="security" />
      <Callout tone="info" icon={ShieldCheck}>
        Rules marked “can be stricter” are minimums for every school: a school may ask for more, never less. Raising one shows which schools change before you apply it.
      </Callout>
      <SettingsCard title="Passwords" icon={KeyRound}>
        <PlatformField field="security.passwordMinLength" />
        <PlatformField field="security.requireUppercase" />
        <PlatformField field="security.requireNumber" />
        <PlatformField field="security.requireSymbol" />
        <PlatformField field="security.passwordExpiryDays" />
        <PlatformField field="security.reuseCount" />
      </SettingsCard>
      <SettingsCard title="Lockout" icon={Lock}>
        <PlatformField field="security.lockoutAttempts" />
        <PlatformField field="security.lockoutMinutes" />
      </SettingsCard>
      <SettingsCard title="Sign-out after inactivity" icon={Clock}>
        <PlatformField field="security.consoleTimeout" />
        <PlatformField field="security.schoolTimeout" />
      </SettingsCard>
      <SettingsCard title="2-step sign-in" icon={Smartphone}>
        <PlatformField field="security.twoStepPlatform" />
        <PlatformField field="security.twoStepSchoolAdmins" />
        <PlatformField field="security.twoStepPrincipals" />
        <PlatformField field="security.twoStepAccountants" />
        <PlatformField field="security.otpExpiryMinutes" />
        <PlatformField field="security.otpAttempts" />
      </SettingsCard>
      <SettingsCard title="Console access" icon={Network}>
        <ConsoleHours />
        <IpAllowlist />
      </SettingsCard>
      <SettingsCard title="Alerts" icon={MonitorCheck}>
        <PlatformField field="security.newDeviceAlerts" />
      </SettingsCard>
    </>
  );
}
