import { AtSign, BadgeCheck, Server } from "lucide-react";

import { OutboxCard, TemplatesCard, TestSendCard } from "@/components/platform/settings/ChannelBits";
import { PlatformField } from "@/components/platform/settings/PlatformField";
import { PlatformSectionHeading } from "@/components/platform/settings/PlatformSectionHeading";
import { usePlatformField } from "@/components/platform/settings/usePlatformSettings";
import { SettingsCard } from "@/components/settings/module/SettingRow";
import { Card } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/StatusChip";

/** Sender authentication (mock: the server checks DNS for real). */
function DomainHealth() {
  const from = usePlatformField("email.fromAddress").value as string;
  const domain = from.split("@")[1] || "—";
  const checks = [
    { name: "SPF", detail: `${domain} lets the mail server send for it.` },
    { name: "DKIM", detail: "Emails are signed, so they aren't marked as spam." },
    { name: "DMARC", detail: "Receivers know what to do with forged mail." },
  ];
  return (
    <Card title="Sender checks" icon={BadgeCheck} subtitle={`For ${domain}. Checked by the server; shown here as a sample.`} className="p-card" wrapHeader>
      <ul className="divide-y divide-border">
        {checks.map((c) => (
          <li key={c.name} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0">
              <p className="text-sm font-medium text-fg">{c.name}</p>
              <p className="text-xs text-fg-muted">{c.detail}</p>
            </div>
            <StatusChip tone="success" dot>
              Verified
            </StatusChip>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function EmailSection() {
  const provider = usePlatformField("email.provider").value;
  return (
    <>
      <PlatformSectionHeading section="email" />
      <SettingsCard title="Mail server" icon={Server} subtitle="Passwords and keys are stored on the server; these are placeholders.">
        <PlatformField field="email.provider" />
        {provider === "smtp" && (
          <>
            <PlatformField field="email.host" mono />
            <PlatformField field="email.port" />
            <PlatformField field="email.username" mono />
          </>
        )}
        <PlatformField field="email.password" label={provider === "smtp" ? "Password" : "API key"} />
      </SettingsCard>
      <SettingsCard title="Sender" icon={AtSign} subtitle="What people see on emails from the platform.">
        <PlatformField field="email.senderName" />
        <PlatformField field="email.fromAddress" placeholder="no-reply@schoolos.com.np" />
        <PlatformField field="email.replyTo" placeholder="support@schoolos.com.np" />
        <PlatformField field="email.schoolSenders" />
      </SettingsCard>
      <DomainHealth />
      <TestSendCard channel="email" label="Send to" placeholder="you@school.edu.np" />
      <TemplatesCard channel="email" />
      <OutboxCard channels={["email"]} />
    </>
  );
}
