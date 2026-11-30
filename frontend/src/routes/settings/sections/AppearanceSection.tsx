import { useEffect, useState, useSyncExternalStore } from "react";
import { ChevronDown, Eye, ImageIcon, Palette, Sparkles, Type, UsersRound } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";

import { useSession } from "@/components/access/useAccess";
import { ColorPicker } from "@/components/settings/module/ColorPicker";
import { DraftBar } from "@/components/settings/module/DraftBar";
import { SettingField } from "@/components/settings/module/fields";
import { SectionHeading } from "@/components/settings/module/SectionHeading";
import { SettingRow, SettingsCard } from "@/components/settings/module/SettingRow";
import { ThemePreview } from "@/components/settings/module/ThemePreview";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { Switch } from "@/components/ui/switch";
import { useSettingsDraft, useSettingsVersion } from "@/hooks/settings/useSettings";
import { useBranding } from "@/hooks/useBranding";
import { useNow } from "@/hooks/useNow";
import { personalKeys } from "@/lib/settings/resolve";
import { HEX_COLOR, sectionKeys, type SettingsPatch } from "@/lib/settings/schema";
import { cn } from "@/lib/utils";
import { settingsService } from "@/services/settingsService";
import { getSettingsState } from "@/services/settingsStore";
import { AI_COLOR_PRESETS, COLOR_PRESETS, FONT_PRESETS, getThemePreview, startThemePreview, stopThemePreview, subscribeThemePreview, TEXT_SIZE_PX, type ThemeSettings } from "@/theme";
import type { PersonalKey, StatusColors } from "@/types/settings";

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

/** Which roles may choose their own theme and text size (shared with Role Preferences). */
function PersonalisationCard() {
  const { roles } = useSession();
  useSettingsVersion();
  const [busy, setBusy] = useState("");
  const set = async (roleId: string, key: PersonalKey, on: boolean) => {
    const current = personalKeys(getSettingsState(), roleId);
    const next = on ? [...new Set([...current, key])] : current.filter((k) => k !== key);
    setBusy(`${roleId}-${key}`);
    try {
      await settingsService.setRoleDefault(roleId, { "roles.personalise": next });
      toast.success("Saved.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy("");
    }
  };
  return (
    <div data-setting="roles.personalise" className="setting-row relative">
      <Card title="Allow users to change their own look" icon={UsersRound} subtitle="Per role; saved as you switch">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Which roles may change their own theme and text size</caption>
            <thead>
              <tr className="border-b border-border text-left text-fg-muted">
                <th scope="col" className="py-2 pr-3 font-medium">Role</th>
                <th scope="col" className="px-2 py-2 text-center font-medium">Own theme</th>
                <th scope="col" className="px-2 py-2 text-center font-medium">Own text size</th>
              </tr>
            </thead>
            <tbody>
              {roles.map((role) => {
                const keys = personalKeys(getSettingsState(), role.id);
                return (
                  <tr key={role.id} className="border-b border-border/60 last:border-0">
                    <th scope="row" className="py-2 pr-3 text-left font-normal text-fg">{role.name}</th>
                    {(["mode", "fontSize"] as const).map((key) => (
                      <td key={key} className="px-2 py-2 text-center">
                        <Switch aria-label={`${role.plural} may change their own ${key === "mode" ? "theme" : "text size"}`} checked={keys.includes(key)} disabled={busy === `${role.id}-${key}`} onCheckedChange={(on) => void set(role.id, key, on)} />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

/** School › Appearance & Theme. */
export function AppearanceSection() {
  const draft = useSettingsDraft("appearance", KEYS);
  const { roles } = useSession();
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
      <div className="grid items-start gap-grid 2xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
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

          {roles.length > 0 && <PersonalisationCard />}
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
