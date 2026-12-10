import { useMemo } from "react";
import { Monitor, Moon, SlidersHorizontal, Sun } from "lucide-react";

import { usePermissions } from "@/components/access/useAccess";
import { DraftBar } from "@/components/settings/module/DraftBar";
import { ScopeNote } from "@/components/settings/module/ScopeNote";
import { SectionHeading } from "@/components/settings/module/SectionHeading";
import { SettingRow, SettingsCard } from "@/components/settings/module/SettingRow";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl, type SegmentOption } from "@/components/ui/SegmentedControl";
import { useAppTree } from "@/hooks/settings/useAppTree";
import { useSetting, useSettingsDraft } from "@/hooks/settings/useSettings";
import { homePagesFor, landingFor } from "@/lib/settings/homePages";
import { canOverride, inheritedValue, resolveSetting } from "@/lib/settings/resolve";
import { settingDef } from "@/lib/settings/schema";
import { getSettingsState, settingsContext } from "@/services/settingsStore";
import type { ModeSetting } from "@/types/settings";

const KEYS = ["regional.language", "regional.calendar", "appearance.mode", "appearance.fontSize", "appearance.density", "roles.homePage"] as const;

const MODE_ICON = { light: Sun, dark: Moon, system: Monitor } as const;

const options = <T extends string>(key: (typeof KEYS)[number]) => (settingDef(key).options ?? []) as unknown as SegmentOption<T>[];

/** My Account › My Preferences: only what the school lets this role change. */
export function PreferencesSection() {
  const draft = useSettingsDraft("preferences", KEYS, { level: "user" });
  const { canOpen, user } = usePermissions();
  const tree = useAppTree();
  const languages = useSetting("regional.languagesEnabled");
  const v = draft.values;

  const allowed = KEYS.filter((k) => canOverride(getSettingsState(), k, settingsContext()));

  /** Badge and "reset" for a row, following the unsaved draft. */
  const row = (key: (typeof KEYS)[number]) => {
    const state = getSettingsState();
    const context = settingsContext();
    const pending = key in draft.patch;
    const reset = pending && draft.patch[key] === undefined;
    const current = reset ? inheritedValue(state, key, context) : resolveSetting(state, key, context);
    const own = pending ? !reset : current.source === "user";
    return {
      settingKey: key,
      source: own ? ("user" as const) : current.source,
      roleId: current.roleId,
      edited: pending,
      onReset: own ? () => draft.set(key, undefined) : undefined,
      error: draft.issueFor(key)?.message,
    };
  };

  const pages = useMemo(() => {
    const roleIds = user.roles.map((r) => r.roleId);
    return homePagesFor(roleIds, canOpen).filter((p) => p.tree === tree);
  }, [user, canOpen, tree]);
  const home = pages.some((p) => p.to === v["roles.homePage"]) ? v["roles.homePage"] : landingFor(v["roles.homePage"], tree, canOpen);

  return (
    <>
      <SectionHeading section="preferences" />
      {allowed.length > 0 && (
        <ScopeNote
          scope="personal"
          links={[
            ...(canOpen("/settings/appearance") ? [{ to: "/settings/appearance", label: "School look" }] : []),
            ...(canOpen("/settings/regional") ? [{ to: "/settings/regional", label: "School language and calendar" }] : []),
          ]}
        >
          Only you see these. Anything you leave alone follows the school.
        </ScopeNote>
      )}
      {allowed.length === 0 ? (
        <Card className="p-card">
          <EmptyState icon={SlidersHorizontal} title="Your school sets these" description="Language, calendar and theme are chosen by the school for your role. Ask an administrator if you need something different." />
        </Card>
      ) : (
        <SettingsCard title="Your preferences" icon={SlidersHorizontal} subtitle="Only you see these changes">
          {allowed.includes("regional.language") && (
            <SettingRow {...row("regional.language")} label="Language" help="The language of month and day names, and of messages to you." group>
              <SegmentedControl semantics="radio" ariaLabel="Language" value={v["regional.language"]} onChange={(x) => draft.set("regional.language", x)} options={options<"en" | "ne">("regional.language").filter((o) => languages.includes(o.value))} />
            </SettingRow>
          )}
          {allowed.includes("regional.calendar") && (
            <SettingRow {...row("regional.calendar")} label="Calendar display" help="How dates appear to you." group>
              <SegmentedControl semantics="radio" ariaLabel="Calendar display" value={v["regional.calendar"]} onChange={(x) => draft.set("regional.calendar", x)} options={options<"ad" | "bs" | "both">("regional.calendar")} />
            </SettingRow>
          )}
          {allowed.includes("appearance.mode") && (
            <SettingRow {...row("appearance.mode")} label="Theme" help="Light, dark, or following your device." group>
              <SegmentedControl semantics="radio" ariaLabel="Theme" value={v["appearance.mode"]} onChange={(x) => draft.set("appearance.mode", x)} options={options<ModeSetting>("appearance.mode").map((o) => ({ ...o, icon: MODE_ICON[o.value] }))} />
            </SettingRow>
          )}
          {allowed.includes("appearance.fontSize") && (
            <SettingRow {...row("appearance.fontSize")} help="Makes all text and spacing larger or smaller for you." group>
              <SegmentedControl semantics="radio" ariaLabel="Text size" value={v["appearance.fontSize"]} onChange={(x) => draft.set("appearance.fontSize", x)} options={options<"s" | "m" | "l" | "xl">("appearance.fontSize").map((o) => ({ ...o, label: o.value.toUpperCase(), srLabel: o.label }))} />
            </SettingRow>
          )}
          {allowed.includes("appearance.density") && (
            <SettingRow {...row("appearance.density")} group>
              <SegmentedControl semantics="radio" ariaLabel="Density" value={v["appearance.density"]} onChange={(x) => draft.set("appearance.density", x)} options={options<"comfortable" | "compact">("appearance.density")} />
            </SettingRow>
          )}
          {allowed.includes("roles.homePage") && (
            <SettingRow {...row("roles.homePage")} help="The page that opens after you sign in." group>
              <PremiumSelect aria-label="Home page" value={home} onChange={(x) => draft.set("roles.homePage", x)} options={pages.map((p) => ({ value: p.to, label: p.label }))} />
            </SettingRow>
          )}
        </SettingsCard>
      )}
      <DraftBar draft={draft} successMessage="Preferences saved." />
    </>
  );
}
