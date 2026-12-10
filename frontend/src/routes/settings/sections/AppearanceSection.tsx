import { useEffect, useState, useSyncExternalStore } from "react";
import { ChevronDown, Eye, ImageIcon, Palette, Sparkles, Type } from "lucide-react";
import { useSearchParams } from "react-router-dom";

import { usePermissions } from "@/components/access/useAccess";
import { ColorPicker } from "@/components/settings/module/ColorPicker";
import { DraftBar } from "@/components/settings/module/DraftBar";
import { ScopeNote } from "@/components/settings/module/ScopeNote";
import { SettingField } from "@/components/settings/module/fields";
import { SectionHeading } from "@/components/settings/module/SectionHeading";
import { SettingRow, SettingsCard } from "@/components/settings/module/SettingRow";
import { ThemePreview } from "@/components/settings/module/ThemePreview";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { useSettingsDraft } from "@/hooks/settings/useSettings";
import { useBranding } from "@/hooks/useBranding";
import { useNow } from "@/hooks/useNow";
import { HEX_COLOR, sectionKeys, type SettingsPatch } from "@/lib/settings/schema";
import { cn } from "@/lib/utils";
import { AI_COLOR_PRESETS, COLOR_PRESETS, FONT_PRESETS, getThemePreview, startThemePreview, stopThemePreview, subscribeThemePreview, TEXT_SIZE_PX, type ThemeSettings } from "@/theme";
import type { StatusColors } from "@/types/settings";

const KEYS = sectionKeys("appearance");
const STATUS_LABEL: [keyof StatusColors, string][] = [
  ["success", "Success (paid, present)"],
  ["warning", "Warning (late, due soon)"],
  ["danger", "Danger (absent, overdue)"],
  ["info", "Information"],
];

/** "Preview on my screen": the draft applied to the whole app for 30 seconds. */
function ScreenPreview({ theme }: { theme: ThemeSettings }) {
  const preview = useSyncExternalStore(subscribeThemePreview, getThemePreview, getThemePreview);
  const now = useNow(500);
  const left = preview ? Math.min(30, Math.max(0, Math.ceil((preview.until - now.getTime()) / 1000))) : 0;
  // Leaving the page ends the preview.
  useEffect(() => stopThemePreview, []);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline-primary" shape="pill" onClick={() => startThemePreview(theme, 30)}>
        <Eye aria-hidden />
        Preview on my screen for 30 seconds
      </Button>
      {preview && (
        <>
          <span role="status" className="text-sm text-fg-muted tabular">
            Previewing · {left}s left
          </span>
          <Button variant="ghost" size="sm" shape="pill" onClick={stopThemePreview}>
            Stop
          </Button>
        </>
      )}
    </div>
  );
}

/** School › Appearance & Theme. */
export function AppearanceSection() {
  const draft = useSettingsDraft("appearance", KEYS);
  const { canOpen } = usePermissions();
  const school = useBranding();
  const v = draft.values as Required<SettingsPatch>;
  const [params] = useSearchParams();
  const suggestion = params.get("suggest");
  const status = v["appearance.statusColors"];
  const [advanced, setAdvanced] = useState(() => Object.values(status).some(Boolean) || params.get("field") === "appearance.statusColors");
  const theme: ThemeSettings = {
    primaryColor: v["appearance.primaryColor"],
    aiColor: v["appearance.aiColor"],
    fontFamily: v["appearance.fontFamily"],
    fontSizeBase: TEXT_SIZE_PX[v["appearance.fontSize"]],
    mode: v["appearance.mode"],
    density: v["appearance.density"],
    corners: v["appearance.corners"],
    statusColors: status,
  };
  const issue = (key: (typeof KEYS)[number]) => draft.issueFor(key)?.message;

  return (
    <>
      <SectionHeading section="appearance" />
      <ScopeNote
        scope="school"
        links={[
          { to: "/settings/preferences", label: "Your own theme and text size" },
          ...(canOpen("/settings/role-preferences") ? [{ to: "/settings/role-preferences", label: "Who may change their own look" }] : []),
        ]}
      >
        The starting look for everyone at the school.
      </ScopeNote>
      <div className="grid items-start gap-grid 2xl:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]">
        <div className="min-w-0 space-y-grid">
          {suggestion && HEX_COLOR.test(suggestion) && suggestion !== v["appearance.primaryColor"] && (
            <Callout
              tone="info"
              icon={Sparkles}
              title="Suggested from your logo"
              actions={
                <Button size="sm" shape="pill" onClick={() => draft.set("appearance.primaryColor", suggestion)}>
                  Use this colour
                </Button>
              }
            >
              <span className="inline-flex items-center gap-2">
                <span aria-hidden className="h-4 w-4 rounded-pill border border-border" style={{ background: suggestion }} />
                {suggestion}
              </span>
            </Callout>
          )}
          <SettingsCard title="Colours" icon={Palette}>
            <SettingRow settingKey="appearance.primaryColor" stacked group edited={"appearance.primaryColor" in draft.patch}>
              <ColorPicker label="Main colour" checkContrast swatches={COLOR_PRESETS} value={v["appearance.primaryColor"]} onChange={(hex) => draft.set("appearance.primaryColor", hex)} />
            </SettingRow>
            <SettingRow settingKey="appearance.aiColor" stacked group edited={"appearance.aiColor" in draft.patch} error={issue("appearance.aiColor")}>
              <ColorPicker label="AI accent colour" swatches={AI_COLOR_PRESETS} value={v["appearance.aiColor"]} onChange={(hex) => draft.set("appearance.aiColor", hex)} />
            </SettingRow>
            <SettingRow
              settingKey="appearance.statusColors"
              stacked
              group
              edited={"appearance.statusColors" in draft.patch}
              aside={
                <Button variant="ghost" size="xs" shape="pill" aria-expanded={advanced} aria-controls="status-colours" onClick={() => setAdvanced((a) => !a)}>
                  Advanced
                  <ChevronDown aria-hidden className={cn("transition-transform duration-fast", advanced && "rotate-180")} />
                </Button>
              }
            >
              <div id="status-colours" className={cn("grid gap-3 sm:grid-cols-2", !advanced && "hidden")}>
                {STATUS_LABEL.map(([id, label]) => (
                  <label key={id} className="flex items-center gap-3 rounded-control border border-border px-3 py-2 text-sm text-fg">
                    <input
                      type="color"
                      value={status[id] ?? "#808080"}
                      onChange={(e) => draft.set("appearance.statusColors", { ...status, [id]: e.target.value })}
                      className={cn("h-8 w-10 cursor-pointer rounded-control border border-border bg-surface p-0.5", !status[id] && "opacity-40")}
                    />
                    <span className="min-w-0 flex-1">
                      {label}
                      <span className="block text-xs text-fg-muted">{status[id] ?? "Design default"}</span>
                    </span>
                    {status[id] && (
                      <Button variant="link" size="xs" className="h-auto p-0" onClick={() => draft.set("appearance.statusColors", { ...status, [id]: null })}>
                        Default
                      </Button>
                    )}
                  </label>
                ))}
              </div>
            </SettingRow>
          </SettingsCard>

          <SettingsCard title="Text and shape" icon={Type}>
            <SettingRow settingKey="appearance.fontFamily" group edited={"appearance.fontFamily" in draft.patch}>
              <PremiumSelect aria-label="Font" className="w-full" value={v["appearance.fontFamily"]} onChange={(x) => draft.set("appearance.fontFamily", x)} options={FONT_PRESETS.map((f) => ({ value: f.id, label: f.nepali ? `${f.label} · नेपाली` : f.label }))} />
            </SettingRow>
            <SettingField draft={draft} field="appearance.fontSize" as="segmented" />
            <SettingField draft={draft} field="appearance.density" />
            <SettingField draft={draft} field="appearance.corners" />
            <SettingField draft={draft} field="appearance.mode" />
          </SettingsCard>

          <SettingsCard title="Sign-in page" icon={ImageIcon}>
            <SettingField draft={draft} field="appearance.loginWelcome" />
            <SettingField draft={draft} field="appearance.loginBackground" />
          </SettingsCard>
        </div>

        <div className="min-w-0 space-y-3 2xl:sticky 2xl:top-4">
          <h2 className="text-sm font-semibold text-fg">Preview</h2>
          <ThemePreview theme={theme} schoolName={school.name} />
          <ScreenPreview theme={theme} />
        </div>
      </div>
      <DraftBar draft={draft} permission="settings.appearance.edit" alwaysConfirm saveLabel="Apply to everyone" confirmTitle="Apply this look to everyone?" confirmDescription="It changes straight away. People who chose their own theme or text size keep it." successMessage="Appearance applied." />
    </>
  );
}
