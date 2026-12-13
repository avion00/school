import { Link } from "react-router-dom";
import { ArrowUpRight, Download, Gauge, HardDrive, MessageSquare, Upload, Users } from "lucide-react";

import { PlatformField } from "@/components/platform/settings/PlatformField";
import { PlatformSectionHeading } from "@/components/platform/settings/PlatformSectionHeading";
import { usePlatformField } from "@/components/platform/settings/usePlatformSettings";
import { SettingsCard } from "@/components/settings/module/SettingRow";

function BillingLink({ children }: { children: string }) {
  return (
    <Link to="/platform/billing/plans" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
      {children}
      <ArrowUpRight aria-hidden className="h-3.5 w-3.5" />
    </Link>
  );
}

export function LimitsSection() {
  const full = usePlatformField("limits.storageFull").value;
  return (
    <>
      <PlatformSectionHeading section="limits" />
      <SettingsCard title="Uploads" icon={Upload} subtitle="Every upload box in every school checks these.">
        <PlatformField field="limits.imageMb" suffix="MB" />
        <PlatformField field="limits.documentMb" suffix="MB" />
        <PlatformField field="limits.importMb" suffix="MB" />
        <PlatformField field="limits.allowedTypes" stacked mono />
      </SettingsCard>
      <SettingsCard title="Storage" icon={HardDrive} subtitle="Each plan sets how much storage a school gets.">
        <PlatformField field="limits.storageWarnPercent" suffix="%" />
        <PlatformField field="limits.storageFull">{full === "overage" && <p className="mt-2 text-xs text-fg-muted">Extra storage is billed from the plan's add-ons. <BillingLink>Plans & Billing</BillingLink></p>}</PlatformField>
      </SettingsCard>
      <SettingsCard title="Rate limits" icon={Gauge} subtitle="The server enforces these. Shown here so support can explain them.">
        <PlatformField field="limits.signinPerMinute" />
        <PlatformField field="limits.apiPerMinute" />
      </SettingsCard>
      <SettingsCard title="Exports" icon={Download}>
        <PlatformField field="limits.exportRows" />
        <PlatformField field="limits.exportsPerDay" />
      </SettingsCard>
      <SettingsCard title="Messages" icon={MessageSquare} subtitle="Safety caps. A send over a cap is stopped with a clear message.">
        <PlatformField field="limits.smsDailyCap" />
        <PlatformField field="limits.bulkMaxRecipients" />
      </SettingsCard>
      <SettingsCard title="Students, staff and users" icon={Users}>
        <div className="flex flex-wrap items-center justify-between gap-3 py-1">
          <div>
            <p className="text-sm font-medium text-fg">Set by each plan</p>
            <p className="text-xs text-fg-muted">How many students, staff and users a school may have depends on its plan.</p>
          </div>
          <BillingLink>Edit plan limits</BillingLink>
        </div>
      </SettingsCard>
    </>
  );
}
