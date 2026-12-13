import { Bell, CalendarDays, CreditCard, Eye, GraduationCap, Info, Palette } from "lucide-react";
import { Link } from "react-router-dom";

import { PlatformField } from "@/components/platform/settings/PlatformField";
import { PlatformSectionHeading } from "@/components/platform/settings/PlatformSectionHeading";
import { usePlatformField } from "@/components/platform/settings/usePlatformSettings";
import { FormatPreviewStrip } from "@/components/settings/module/FormatPreviewStrip";
import { SettingsCard } from "@/components/settings/module/SettingRow";
import { ThemePreview } from "@/components/settings/module/ThemePreview";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { DEFAULT_FORMAT_CONFIG, type FormatConfig } from "@/lib/format/config";
import { billingState } from "@/services/platform/billingStore";
import { DEFAULT_THEME, FONT_PRESETS, TEXT_SIZE_PX, type ThemeSettings } from "@/theme";
import type { CalendarMode, CurrencySymbol, DateFormatId, Density, LanguageId, ModeSetting, NumberGrouping, TextSize, TimeFormatId } from "@/types/settings";

const useValue = <T,>(key: Parameters<typeof usePlatformField>[0]) => usePlatformField(key).value as T;

function usePreviews() {
  const config: FormatConfig = {
    ...DEFAULT_FORMAT_CONFIG,
    calendar: useValue<CalendarMode>("defaults.regional.calendar"),
    dateFormat: useValue<DateFormatId>("defaults.regional.dateFormat"),
    timeFormat: useValue<TimeFormatId>("defaults.regional.timeFormat"),
    timeZone: useValue<string>("defaults.regional.timeZone"),
    currency: useValue<CurrencySymbol>("defaults.regional.currencySymbol"),
    grouping: useValue<NumberGrouping>("defaults.regional.numberGrouping"),
    language: useValue<LanguageId>("defaults.regional.language"),
  };
  const theme: ThemeSettings = {
    ...DEFAULT_THEME,
    primaryColor: useValue<string>("defaults.appearance.primaryColor"),
    fontFamily: useValue<string>("defaults.appearance.fontFamily"),
    fontSizeBase: TEXT_SIZE_PX[useValue<TextSize>("defaults.appearance.fontSize")],
    density: useValue<Density>("defaults.appearance.density"),
    mode: useValue<ModeSetting>("defaults.appearance.mode"),
  };
  return { config, theme };
}

export function DefaultsSection() {
  const { config, theme } = usePreviews();
  const plans = billingState().plans.filter((p) => p.status !== "archived" && p.pricing.yearlyPrice !== null);
  return (
    <>
      <PlatformSectionHeading section="defaults" />
      <Callout tone="info" icon={Info}>
        A new school gets its own copy of these when it is created. Existing schools keep their settings, unless you tick “Also change existing schools” on a change.
      </Callout>
      <FormatPreviewStrip config={config} />

      <SettingsCard title="Regional" icon={CalendarDays}>
        <PlatformField field="defaults.regional.calendar" />
        <PlatformField field="defaults.regional.dateFormat" as="select" />
        <PlatformField field="defaults.regional.timeFormat" />
        <PlatformField field="defaults.regional.timeZone" as="select" />
        <PlatformField field="defaults.regional.currencySymbol" />
        <PlatformField field="defaults.regional.numberGrouping" />
        <PlatformField field="defaults.regional.fiscalYearStart" />
        <PlatformField field="defaults.regional.language" />
      </SettingsCard>

      <div className="grid items-start gap-grid xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <SettingsCard title="Theme" icon={Palette}>
          <PlatformField field="defaults.appearance.primaryColor" stacked />
          <PlatformField field="defaults.appearance.fontFamily" as="select" options={FONT_PRESETS.map((f) => ({ value: f.id, label: f.label }))} />
          <PlatformField field="defaults.appearance.fontSize" />
          <PlatformField field="defaults.appearance.density" />
          <PlatformField field="defaults.appearance.mode" />
        </SettingsCard>
        <div className="xl:sticky xl:top-4">
          <ThemePreview theme={theme} schoolName="New school" />
        </div>
      </div>

      <SettingsCard
        title="Academic"
        icon={GraduationCap}
        actions={
          <Button asChild variant="ghost" size="sm" shape="pill">
            <Link to="/platform/templates">Edit templates</Link>
          </Button>
        }
      >
        <PlatformField field="defaults.workingDays" />
        <PlatformField field="defaults.schoolFrom" />
        <PlatformField field="defaults.schoolTo" />
        <PlatformField field="defaults.bellTemplate" as="select" />
        <PlatformField field="defaults.gradingTemplate" as="select" />
        <PlatformField field="defaults.feeTemplate" as="select" />
      </SettingsCard>

      <SettingsCard title="Notifications" icon={Bell}>
        <PlatformField field="defaults.messaging.channels" as="chips" options={[{ value: "app", label: "App" }, { value: "sms", label: "SMS" }, { value: "email", label: "Email" }]} />
        <PlatformField field="defaults.messaging.quietEnabled" />
        <PlatformField field="defaults.messaging.quietFrom" />
        <PlatformField field="defaults.messaging.quietTo" />
      </SettingsCard>

      <SettingsCard title="Role preferences" icon={Eye} subtitle="What parents and students can see and do at first.">
        <PlatformField field="defaults.roleFeatures" />
      </SettingsCard>

      <SettingsCard title="Trial" icon={CreditCard}>
        <PlatformField field="defaults.trialPlan" as="select" options={plans.map((p) => ({ value: p.id, label: `${p.name} · ${p.trialDays}-day trial` }))} />
      </SettingsCard>
    </>
  );
}
