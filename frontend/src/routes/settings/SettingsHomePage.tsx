import { useMemo } from "react";

import { useSession } from "@/components/access/useAccess";
import { PageHeader } from "@/components/layout/PageHeader";
import { SECTION_ICON } from "@/components/settings/module/sectionIcons";
import { SettingsSearch } from "@/components/settings/module/SettingsSearch";
import { useSystemLinks } from "@/components/settings/module/useSystemLinks";
import { useVisibleSections } from "@/components/settings/module/useVisibleSections";
import { ModuleActionCard } from "@/components/ui/ModuleActionCard";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { useSettingsVersion } from "@/hooks/settings/useSettings";
import { useFormat } from "@/hooks/useFormat";
import { GROUP_LABEL, GROUPS, settingsPath } from "@/lib/settings/sections";
import { settingsLog } from "@/services/settingsStore";
import type { SettingHistoryEntry } from "@/types/settings";

/** Settings home: search and one card per section the person may open, with when it last changed. */
export function SettingsHomePage() {
  const { sections } = useVisibleSections();
  const systemLinks = useSystemLinks();
  const { user } = useSession();
  const format = useFormat();
  const version = useSettingsVersion();

  const latest = useMemo(() => {
    const map = new Map<string, SettingHistoryEntry>();
    for (const entry of settingsLog()) {
      const own = ["profile", "security", "notifications", "preferences"].includes(entry.section);
      // My Account cards show only your own changes.
      if (own && entry.actor.id !== user.id) continue;
      const before = map.get(entry.section);
      if (!before || entry.at >= before.at) map.set(entry.section, entry);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` stands for the log
  }, [user.id, version]);

  return (
    <div className="space-y-6">
      <PageHeader size="display" title="Settings" description="Your account, the school and how everything works." actions={<SettingsSearch className="w-full sm:w-80" />} />
      {GROUPS.map((group) => {
        const cards = sections.filter((s) => s.group === group);
        const links = group === "system" ? systemLinks : [];
        if (!cards.length && !links.length) return null;
        return (
          <section key={group} aria-labelledby={`settings-${group}`} className="space-y-3">
            <h2 id={`settings-${group}`} className="text-2xs font-semibold uppercase tracking-wider text-fg-muted">
              {GROUP_LABEL[group]}
            </h2>
            <Stagger className="grid gap-grid sm:grid-cols-2 xl:grid-cols-3">
              {cards.map((section) => {
                const entry = latest.get(section.id);
                return (
                  <StaggerItem key={section.id}>
                    <ModuleActionCard
                      to={settingsPath(section.id)}
                      icon={SECTION_ICON[section.id]}
                      title={section.label}
                      description={section.description}
                      meta={entry ? `Last changed ${format.date(entry.at)} · ${entry.actor.name}` : section.id === "modules" ? "Rules kept in each module" : "No changes yet"}
                    />
                  </StaggerItem>
                );
              })}
              {links.map((link) => (
                <StaggerItem key={link.id}>
                  <ModuleActionCard to={link.to} icon={link.icon} title={link.label} description={link.description} meta="Read only" />
                </StaggerItem>
              ))}
            </Stagger>
          </section>
        );
      })}
    </div>
  );
}
