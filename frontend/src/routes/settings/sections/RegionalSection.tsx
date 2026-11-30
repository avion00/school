import { CalendarDays, Coins, Languages, Printer } from "lucide-react";

import { useSession } from "@/components/access/useAccess";
import { DraftBar } from "@/components/settings/module/DraftBar";
import { SettingField } from "@/components/settings/module/fields";
import { FormatPreviewStrip } from "@/components/settings/module/FormatPreviewStrip";
import { SectionHeading } from "@/components/settings/module/SectionHeading";
import { SettingRow, SettingsCard } from "@/components/settings/module/SettingRow";
import { DayPills } from "@/components/ui/DayPills";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { useSetting, useSettingsDraft } from "@/hooks/settings/useSettings";
import { useFormat } from "@/hooks/useFormat";
import { BS_MONTH_NAMES } from "@/lib/settings/calendar";
import { sectionKeys, type SettingsPatch } from "@/lib/settings/schema";
import { settingsService } from "@/services/settingsService";
import type { LanguageId } from "@/types/settings";

const KEYS = sectionKeys("regional");

const setupConfirm = () => settingsService.saveSection("setup", { "setup.regionalConfirmed": true });

const FISCAL_MONTHS = BS_MONTH_NAMES.map((name, i) => ({ value: String(i + 1), label: `${name} 1` }));

/** School › Regional & Language. */
export function RegionalSection() {
  const draft = useSettingsDraft("regional", KEYS);
  const { user } = useSession();
  const saved = useFormat();
  const schoolAdmin = user.roles.some((r) => r.roleId === "school-admin");
  const v = draft.values as Required<SettingsPatch>;
  const confirmed = useSetting("setup.regionalConfirmed");
  // Saving this page also confirms the settings on the Setup Checklist.
  const confirmRegional = () => {
    if (!confirmed) void setupConfirm().catch(() => undefined);
  };

  const config = {
    ...saved.config,
    calendar: v["regional.calendar"],
    dateFormat: v["regional.dateFormat"],
    timeFormat: v["regional.timeFormat"],
    timeZone: v["regional.timeZone"],
    weekStartsOn: v["regional.weekStart"] === "monday" ? (1 as const) : (0 as const),
    currency: v["regional.currencySymbol"],
    grouping: v["regional.numberGrouping"],
    decimals: v["regional.decimals"],
    language: v["regional.language"],
  };

  return (
    <>
      <SectionHeading section="regional" />
      <FormatPreviewStrip config={config} />

      <SettingsCard title="Calendar and time" icon={CalendarDays}>
        <SettingField draft={draft} field="regional.calendar" />
        <SettingField draft={draft} field="regional.dateFormat" />
        <SettingField draft={draft} field="regional.timeFormat" />
        <SettingField draft={draft} field="regional.timeZone" disabled={!schoolAdmin} help={schoolAdmin ? undefined : "The clock the school runs on. Only a School Admin can change it."} />
        <SettingField draft={draft} field="regional.weekStart" />
      </SettingsCard>

      <SettingsCard title="Money and numbers" icon={Coins}>
        <SettingField draft={draft} field="regional.currencySymbol" />
        <SettingField draft={draft} field="regional.numberGrouping" />
        <SettingField draft={draft} field="regional.decimals" />
        <SettingRow settingKey="regional.fiscalYearStart" group edited={"regional.fiscalYearStart" in draft.patch}>
          <PremiumSelect aria-label="Fiscal year starts in" options={FISCAL_MONTHS} className="w-full" value={String(v["regional.fiscalYearStart"])} onChange={(x) => draft.set("regional.fiscalYearStart", Number(x))} />
        </SettingRow>
      </SettingsCard>

      <SettingsCard title="Language" icon={Languages}>
        <SettingField draft={draft} field="regional.language" help="Month and day names, and the language new users start with." />
        <SettingRow settingKey="regional.languagesEnabled" group edited={"regional.languagesEnabled" in draft.patch} error={draft.issueFor("regional.languagesEnabled")?.message}>
          <DayPills<LanguageId>
            label="Languages switched on"
            days={[
              { value: "en", label: "English" },
              { value: "ne", label: "नेपाली" },
            ]}
            value={v["regional.languagesEnabled"]}
            onChange={(x) => draft.set("regional.languagesEnabled", x)}
          />
        </SettingRow>
      </SettingsCard>

      <SettingsCard title="Printing" icon={Printer}>
        <SettingField draft={draft} field="regional.printDigits" />
      </SettingsCard>

      <DraftBar draft={draft} permission="settings.regional.edit" confirmTitle="Change regional settings?" confirmDescription="Changes every date, amount and number across the app, reports, receipts and SMS." successMessage="Regional settings saved and applied." onSaved={confirmRegional} />
    </>
  );
}
