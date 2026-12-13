import { Bell, MessageSquare, Moon, Send, Wand2, AlarmClock } from "lucide-react";

import { DraftBar } from "@/components/settings/module/DraftBar";
import { SettingField } from "@/components/settings/module/fields";
import { SectionHeading } from "@/components/settings/module/SectionHeading";
import { SenderIdRequest } from "@/components/settings/module/SenderIdRequest";
import { SettingRow, SettingsCard } from "@/components/settings/module/SettingRow";
import { Callout } from "@/components/ui/Callout";
import { Checkbox } from "@/components/ui/checkbox";
import { ModuleActionCard } from "@/components/ui/ModuleActionCard";
import { useSetting, useSettingsDraft } from "@/hooks/settings/useSettings";
import { useCredits } from "@/hooks/communication/useCommunication";
import { useFormat } from "@/hooks/useFormat";
import { NOTIFY_CHANNELS } from "@/lib/settings/notifications";
import { sectionKeys } from "@/lib/settings/schema";
import { USE_MOCKS } from "@/services/source";
import type { MessageType, NotifyChannel } from "@/types/settings";

const KEYS = sectionKeys("messaging");

const TYPES: { id: MessageType; label: string; help: string }[] = [
  { id: "alert", label: "Alerts", help: "Absence and urgent notices" },
  { id: "notice", label: "Notices", help: "Notice board posts" },
  { id: "message", label: "Messages", help: "Ordinary messages" },
  { id: "reminder", label: "Reminders", help: "Fees, events and tasks" },
];

/** Communication & Integrations › Notifications & Messaging. */
export function MessagingSection() {
  const draft = useSettingsDraft("messaging", KEYS);
  const format = useFormat();
  const credits = useCredits().data?.balance;
  const languages = useSetting("regional.languagesEnabled");
  const channels = draft.values["messaging.channels"];
  const quiet = draft.values["messaging.quietEnabled"];
  const toggle = (type: MessageType, channel: NotifyChannel, on: boolean) =>
    draft.set("messaging.channels", { ...channels, [type]: NOTIFY_CHANNELS.map((c) => c.id).filter((c) => (c === channel ? on : channels[type].includes(c))) });
  const low = credits !== undefined && credits < draft.values["messaging.lowCreditThreshold"];

  return (
    <>
      <SectionHeading section="messaging" />
      {low && (
        <Callout tone="warning" title="SMS credits are running low">
          {format.number(credits!)} credits left, below the alert level.
        </Callout>
      )}
      <SettingsCard title="Sender" icon={Send}>
        <SettingField draft={draft} field="messaging.senderName" />
        <SettingField draft={draft} field="messaging.smsSenderId" />
        {USE_MOCKS && <SenderIdRequest />}
        <SettingField draft={draft} field="messaging.replyTo" type="email" />
        <SettingField draft={draft} field="messaging.language" options={[{ value: "en", label: "English" }, { value: "ne", label: "नेपाली" }].filter((o) => languages.includes(o.value as "en" | "ne"))} />
      </SettingsCard>

      <SettingsCard title="Channels" icon={MessageSquare}>
        <SettingRow settingKey="messaging.channels" stacked group edited={"messaging.channels" in draft.patch} error={draft.issueFor("messaging.channels")?.message}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Default channels for each kind of message</caption>
              <thead>
                <tr className="border-b border-border text-fg-muted">
                  <th scope="col" className="py-2 pr-3 text-left font-medium">Kind of message</th>
                  {NOTIFY_CHANNELS.map((c) => (
                    <th key={c.id} scope="col" className="w-20 px-2 py-2 text-center font-medium">{c.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {TYPES.map((type) => (
                  <tr key={type.id} className="border-b border-border/60 last:border-0">
                    <th scope="row" className="py-2 pr-3 text-left font-normal">
                      <span className="block text-fg">{type.label}</span>
                      <span className="block text-xs text-fg-muted">{type.help}</span>
                    </th>
                    {NOTIFY_CHANNELS.map((c) => (
                      <td key={c.id} className="px-2 py-2 text-center">
                        <Checkbox aria-label={`${type.label} by ${c.label}`} checked={channels[type.id].includes(c.id)} onCheckedChange={(on) => toggle(type.id, c.id, on === true)} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SettingRow>
        <SettingField draft={draft} field="messaging.fallbackHours" min={0} max={48} suffix="hrs" />
      </SettingsCard>

      <SettingsCard title="Quiet hours" icon={Moon}>
        <SettingField draft={draft} field="messaging.quietEnabled" />
        {quiet && (
          <>
            <SettingField draft={draft} field="messaging.quietFrom" />
            <SettingField draft={draft} field="messaging.quietTo" />
            <SettingField draft={draft} field="messaging.emergencyOverride" />
          </>
        )}
      </SettingsCard>

      <SettingsCard title="Alerts" icon={Bell}>
        <SettingField draft={draft} field="messaging.lowCreditThreshold" max={1_000_000} />
        <p className="pt-4 text-xs text-fg-muted">{credits === undefined ? "Checking SMS credits…" : `${format.number(credits)} SMS credits available now.`}</p>
      </SettingsCard>

      <SettingsCard title="Escalation" icon={AlarmClock}>
        <SettingField draft={draft} field="messaging.escalateMinutes" min={5} max={240} suffix="minutes" />
        <SettingField draft={draft} field="messaging.approvalReminderHours" min={1} max={168} suffix="hours" />
        <SettingField draft={draft} field="messaging.backupApprover" />
      </SettingsCard>

      <div className="grid grid-cols-1 gap-grid md:grid-cols-2">
        <ModuleActionCard to="/communication/automations" icon={Wand2} title="Automations" description="Which messages send themselves, and when." />
        <ModuleActionCard to="/communication/compose" icon={MessageSquare} title="Templates" description="The wording of notices and SMS." />
      </div>

      <DraftBar draft={draft} permission="settings.messaging.edit" successMessage="Messaging settings saved." />
    </>
  );
}
