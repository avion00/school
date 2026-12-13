import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, BellRing, GraduationCap, Home, LayoutDashboard, SlidersHorizontal, Smartphone } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";

import { usePermissions, useSession } from "@/components/access/useAccess";
import { RoleList } from "@/components/access/RoleList";
import { DraftBar } from "@/components/settings/module/DraftBar";
import { SectionHeading } from "@/components/settings/module/SectionHeading";
import { SettingRow, SettingsCard } from "@/components/settings/module/SettingRow";
import { Callout } from "@/components/ui/Callout";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { IconButton } from "@/components/ui/icon-button";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { Switch } from "@/components/ui/switch";
import { useSettingsDraft } from "@/hooks/settings/useSettings";
import { useRoles } from "@/hooks/access/useAccessData";
import { canOpen as roleCanOpen } from "@/lib/access/routes";
import { NO_LINKS } from "@/lib/access/scope";
import { homePagesFor } from "@/lib/settings/homePages";
import { NOTIFY_CHANNELS } from "@/lib/settings/notifications";
import { ALL_FEATURES, ALL_PERSONAL, FEATURE_LABEL, PERSONAL_LABEL } from "@/lib/settings/schema";
import { completeWidgets, DASHBOARD_WIDGETS, moveWidget, type DashboardTab } from "@/lib/settings/widgets";
import { ACCESS_TODAY } from "@/services/accessSession";
import type { NotifyChannel, PersonalKey } from "@/types/settings";

const KEYS = ["roles.homePage", "roles.widgets", "roles.personalise", "roles.notificationChannels", "roles.features", "roles.studentLoginFrom", "roles.studentJuniorFrom", "roles.studentJuniorTo", "roles.studentJuniorScores", "roles.studentScoresFrom", "roles.studentShowRank", "roles.studentShowClassAverage", "roles.studentAdmitHoldDues"] as const;

/** Class 1 … 12, for the student app's age rules. */
const CLASS_OPTIONS = Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `Class ${i + 1}` }));

const TAB_LABEL: Record<DashboardTab, string> = { overview: "Overview", academics: "Academics", finance: "Finance" };

const toggle = <T,>(list: T[], item: T, on: boolean) => (on ? [...list, item] : list.filter((x) => x !== item));

function RoleSettings({ roleId, onDirty }: { roleId: string; onDirty: (dirty: boolean) => void }) {
  const { roles } = useSession();
  const role = roles.find((r) => r.id === roleId)!;
  const draft = useSettingsDraft("role-preferences", KEYS, { level: "role", target: roleId });
  useEffect(() => onDirty(draft.dirty), [draft.dirty, onDirty]);
  const v = draft.values;
  const subject = { id: `role-${roleId}`, name: role.name, status: "active" as const, roles: [{ roleId, source: "manual" as const }], twoStepEnabled: true, links: NO_LINKS };
  const pages = homePagesFor([roleId], (path) => roleCanOpen(subject, path, { roles, now: ACCESS_TODAY }));
  const widgets = completeWidgets(v["roles.widgets"]);
  const portal = roleId === "parent" || roleId === "student";
  const features = ALL_FEATURES.filter((f) => f.startsWith(`${roleId}.`));
  const canView = (tab: DashboardTab) => tab !== "finance" || role.permissions.includes("fees.view");
  const row = (key: (typeof KEYS)[number]) => ({ settingKey: key, edited: key in draft.patch });

  return (
    <div className="space-y-grid">
      <SettingsCard title={`Home page for ${role.plural}`} icon={Home}>
        <SettingRow {...row("roles.homePage")} group>
          <PremiumSelect
            aria-label="Default home page"
            className="w-full"
            value={pages.some((p) => p.to === v["roles.homePage"]) ? v["roles.homePage"] : ""}
            onChange={(x) => draft.set("roles.homePage", x)}
            options={[{ value: "", label: "Automatic (the app's start page)" }, ...pages.map((p) => ({ value: p.to, label: p.label }))]}
          />
        </SettingRow>
      </SettingsCard>

      {!portal && role.permissions.includes("dashboard.view") && (
        <SettingsCard
          title="Dashboard widgets"
          icon={LayoutDashboard}
          subtitle={v["roles.widgets"].length ? "A custom arrangement" : "The designed layout"}
          actions={
            v["roles.widgets"].length ? (
              <button type="button" className="text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60" onClick={() => draft.set("roles.widgets", [])}>
                Use the designed layout
              </button>
            ) : undefined
          }
        >
          <SettingRow {...row("roles.widgets")} stacked group help="Tick the cards this role sees and move them into order.">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-grid">
              {(["overview", "academics", "finance"] as const).filter(canView).map((tab) => {
                const list = widgets.filter((w) => DASHBOARD_WIDGETS.find((x) => x.id === w.id)?.tab === tab);
                return (
                  <fieldset key={tab} className="min-w-0">
                    <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-fg-muted">{TAB_LABEL[tab]}</legend>
                    <ul className="space-y-1.5">
                      {list.map((w, i) => {
                        const label = DASHBOARD_WIDGETS.find((x) => x.id === w.id)!.label;
                        return (
                          <li key={w.id} className="flex items-center gap-2 rounded-control border border-border bg-surface px-2.5 py-1.5">
                            <label className="flex min-w-0 flex-1 items-center gap-2 text-sm text-fg">
                              <Checkbox checked={w.visible} onCheckedChange={(on) => draft.set("roles.widgets", widgets.map((x) => (x.id === w.id ? { ...x, visible: on === true } : x)))} />
                              <span className="truncate">{label}</span>
                            </label>
                            <IconButton icon={ArrowUp} size="xs" label={`Move ${label} up`} disabled={i === 0} onClick={() => draft.set("roles.widgets", moveWidget(widgets, w.id, -1))} />
                            <IconButton icon={ArrowDown} size="xs" label={`Move ${label} down`} disabled={i === list.length - 1} onClick={() => draft.set("roles.widgets", moveWidget(widgets, w.id, 1))} />
                          </li>
                        );
                      })}
                    </ul>
                  </fieldset>
                );
              })}
            </div>
          </SettingRow>
        </SettingsCard>
      )}

      <SettingsCard title="What people may change" icon={SlidersHorizontal}>
        <SettingRow {...row("roles.personalise")} stacked group help={`${role.plural} can set these for themselves in My Preferences.`}>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {ALL_PERSONAL.map((key: PersonalKey) => (
              <label key={key} className="flex items-center gap-2.5 text-sm text-fg">
                <Checkbox checked={v["roles.personalise"].includes(key)} onCheckedChange={(on) => draft.set("roles.personalise", toggle(v["roles.personalise"], key, on === true))} />
                {PERSONAL_LABEL[key]}
              </label>
            ))}
          </div>
        </SettingRow>
      </SettingsCard>

      <SettingsCard title="Notifications" icon={BellRing}>
        <SettingRow {...row("roles.notificationChannels")} group>
          <div className="flex flex-wrap gap-4">
            {NOTIFY_CHANNELS.map((c) => (
              <label key={c.id} className="flex items-center gap-2.5 text-sm text-fg">
                <Checkbox checked={v["roles.notificationChannels"].includes(c.id)} onCheckedChange={(on) => draft.set("roles.notificationChannels", toggle<NotifyChannel>(v["roles.notificationChannels"], c.id, on === true))} />
                {c.label}
              </label>
            ))}
          </div>
        </SettingRow>
      </SettingsCard>

      {roleId === "student" && (
        <SettingsCard title="Student app by age" icon={GraduationCap} subtitle="Who can sign in, and who gets the simpler junior app">
          <SettingRow {...row("roles.studentLoginFrom")}>
            <PremiumSelect aria-label="Student login from class" className="w-full" value={String(v["roles.studentLoginFrom"])} onChange={(x) => draft.set("roles.studentLoginFrom", Number(x))} options={CLASS_OPTIONS} />
          </SettingRow>
          <SettingRow {...row("roles.studentJuniorFrom")}>
            <PremiumSelect aria-label="Junior mode from class" className="w-full" value={String(v["roles.studentJuniorFrom"])} onChange={(x) => draft.set("roles.studentJuniorFrom", Number(x))} options={CLASS_OPTIONS} />
          </SettingRow>
          <SettingRow {...row("roles.studentJuniorTo")}>
            <PremiumSelect aria-label="Junior mode up to class" className="w-full" value={String(v["roles.studentJuniorTo"])} onChange={(x) => draft.set("roles.studentJuniorTo", Number(x))} options={CLASS_OPTIONS.filter((o) => Number(o.value) >= v["roles.studentJuniorFrom"])} />
          </SettingRow>
          <SettingRow {...row("roles.studentJuniorScores")}>
            <Switch aria-label="Show marks to junior students" checked={v["roles.studentJuniorScores"]} onCheckedChange={(on) => draft.set("roles.studentJuniorScores", on)} />
          </SettingRow>
          <SettingRow {...row("roles.studentScoresFrom")}>
            <PremiumSelect aria-label="Percentages and rank from class" className="w-full" value={String(v["roles.studentScoresFrom"])} onChange={(x) => draft.set("roles.studentScoresFrom", Number(x))} options={CLASS_OPTIONS} />
          </SettingRow>
          <SettingRow {...row("roles.studentShowRank")}>
            <Switch aria-label="Show rank to students" checked={v["roles.studentShowRank"]} onCheckedChange={(on) => draft.set("roles.studentShowRank", on)} />
          </SettingRow>
          <SettingRow {...row("roles.studentShowClassAverage")}>
            <Switch aria-label="Show class averages to students" checked={v["roles.studentShowClassAverage"]} onCheckedChange={(on) => draft.set("roles.studentShowClassAverage", on)} />
          </SettingRow>
          <SettingRow {...row("roles.studentAdmitHoldDues")}>
            <Switch aria-label="Hold admit cards for unpaid fees" checked={v["roles.studentAdmitHoldDues"]} onCheckedChange={(on) => draft.set("roles.studentAdmitHoldDues", on)} />
          </SettingRow>
        </SettingsCard>
      )}

      {features.length > 0 && (
        <SettingsCard title={`${role.name} app features`} icon={Smartphone}>
          <SettingRow {...row("roles.features")} stacked group>
            <div className="grid gap-3 sm:grid-cols-2">
              {features.map((flag) => (
                <label key={flag} className="flex items-center justify-between gap-3 rounded-control border border-border px-3 py-2 text-sm text-fg">
                  {FEATURE_LABEL[flag]}
                  <Switch aria-label={FEATURE_LABEL[flag]} checked={v["roles.features"][flag] ?? true} onCheckedChange={(on) => draft.set("roles.features", { ...v["roles.features"], [flag]: on })} />
                </label>
              ))}
            </div>
          </SettingRow>
        </SettingsCard>
      )}

      <DraftBar draft={draft} permission="settings.role-preferences.edit" successMessage={`Preferences for ${role.plural} saved.`} />
    </div>
  );
}

/** School › Role Preferences (permissions themselves live in Users & Access). */
export function RolePreferencesSection() {
  const { roles } = useSession();
  const { canOpen } = usePermissions();
  const counts = useRoles().data;
  const [params, setParams] = useSearchParams();
  const asked = params.get("role");
  const active = roles.some((r) => r.id === asked) ? asked! : "teacher";
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const open = (id: string) => {
    setDirty(false);
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        next.set("role", id);
        return next;
      },
      { replace: true },
    );
  };
  const list = roles.filter((r) => r.id !== "school-admin").map((role) => ({ role, users: counts?.find((c) => c.role.id === role.id)?.users ?? 0 }));

  return (
    <>
      <SectionHeading section="role-preferences" />
      <Callout
        tone="info"
        title="Permissions are managed in Users & Access"
        actions={
          canOpen("/users/roles") ? (
            <Link to="/users/roles" className="text-sm font-medium text-primary hover:underline">
              Open Roles & Permissions
            </Link>
          ) : undefined
        }
      >
        These settings choose how the app looks and behaves for each role. They never give or remove access.
      </Callout>
      <div className="grid items-start gap-grid xl:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
        <RoleList roles={list} active={active} onSelect={(id) => (id === active ? undefined : dirty ? setPending(id) : open(id))} />
        <RoleSettings key={active} roleId={active} onDirty={setDirty} />
      </div>
      <ConfirmDialog
        open={!!pending}
        onOpenChange={(o) => !o && setPending(null)}
        variant="danger"
        title="Discard your changes?"
        description="This role has unsaved changes."
        confirmLabel="Discard and switch"
        cancelLabel="Keep editing"
        onConfirm={() => {
          if (pending) open(pending);
          setPending(null);
        }}
      />
    </>
  );
}
