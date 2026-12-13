import { Building2, Headphones, LogIn, Mail, Palette } from "lucide-react";

import { ConsoleHeaderPreview, EmailPreview, LoginPreview } from "@/components/platform/settings/BrandPreviews";
import { PlatformField } from "@/components/platform/settings/PlatformField";
import { PlatformSectionHeading } from "@/components/platform/settings/PlatformSectionHeading";
import { SettingsCard } from "@/components/settings/module/SettingRow";
import { Card } from "@/components/ui/card";

export function GeneralSection() {
  return (
    <>
      <PlatformSectionHeading section="general" />
      <div className="grid items-start gap-grid 2xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-grid">
          <SettingsCard title="Product" icon={Palette} subtitle="How the product looks everywhere.">
            <PlatformField field="brand.productName" />
            <PlatformField field="brand.tagline" />
            <PlatformField field="brand.logoLight" />
            <PlatformField field="brand.logoDark" />
            <PlatformField field="brand.favicon" />
            <PlatformField field="brand.color" stacked />
          </SettingsCard>
          <SettingsCard title="Support contacts" icon={Headphones} subtitle="Where schools reach you.">
            <PlatformField field="brand.supportEmail" placeholder="support@schoolos.com.np" />
            <PlatformField field="brand.supportPhone" placeholder="01-5970000" />
            <PlatformField field="brand.whatsapp" placeholder="9801234567" />
            <PlatformField field="brand.website" placeholder="https://schoolos.com.np" />
          </SettingsCard>
          <SettingsCard title="Company" icon={Building2} subtitle="Printed on invoices and receipts. Plans & Billing uses these same details.">
            <PlatformField field="company.name" />
            <PlatformField field="company.address" as="textarea" />
            <PlatformField field="company.pan" />
          </SettingsCard>
          <SettingsCard title="Sign-in page" icon={LogIn} subtitle="What people see before they sign in.">
            <PlatformField field="login.headline" />
            <PlatformField field="login.benefits" placeholder="Type a line and press Enter" />
            <PlatformField field="login.trustedText" />
            <PlatformField field="login.background" />
            <PlatformField field="login.showSchoolLogo" />
          </SettingsCard>
          <SettingsCard title="Email" icon={Mail}>
            <PlatformField field="email.senderName" />
          </SettingsCard>
        </div>
        <Card title="Preview" subtitle="Updates as you type" className="p-card 2xl:sticky 2xl:top-4">
          <div className="grid gap-5 sm:grid-cols-2 2xl:grid-cols-1">
            <LoginPreview />
            <div className="space-y-5">
              <EmailPreview />
              <ConsoleHeaderPreview />
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
