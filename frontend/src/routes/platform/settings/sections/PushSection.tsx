import { BellRing, KeyRound, Moon } from "lucide-react";

import { OutboxCard, TestSendCard } from "@/components/platform/settings/ChannelBits";
import { PlatformField } from "@/components/platform/settings/PlatformField";
import { PlatformSectionHeading } from "@/components/platform/settings/PlatformSectionHeading";
import { SettingsCard } from "@/components/settings/module/SettingRow";
import { Callout } from "@/components/ui/Callout";

export function PushSection() {
  return (
    <>
      <PlatformSectionHeading section="push" />
      <Callout tone="info" icon={BellRing} title="For the parent and teacher apps">
        Push notifications start when the mobile apps launch. Until then, people get in-app notifications, SMS and email.
      </Callout>
      <SettingsCard title="App notifications" icon={BellRing}>
        <PlatformField field="push.enabled" />
      </SettingsCard>
      <SettingsCard title="Push service keys" icon={KeyRound} subtitle="Stored on the server; these are placeholders.">
        <PlatformField field="push.androidKey" />
        <PlatformField field="push.iosKey" />
      </SettingsCard>
      <SettingsCard title="Default quiet hours" icon={Moon} subtitle="Schools can change their own in Settings › Messaging.">
        <PlatformField field="push.quietFrom" />
        <PlatformField field="push.quietTo" />
      </SettingsCard>
      <TestSendCard channel="push" label="Device" placeholder="Owner's phone (test device)" />
      <OutboxCard channels={["push"]} />
    </>
  );
}
