import { useState } from "react";
import { Award, BarChart2, Bell, CalendarCheck, CalendarDays, ClipboardList, FileText, Lock, ShieldCheck, SlidersHorizontal, Wallet, Wand2, SearchX, type LucideIcon } from "lucide-react";

import { usePermissions } from "@/components/access/useAccess";
import { SectionHeading } from "@/components/settings/module/SectionHeading";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { SearchField } from "@/components/ui/FilterBar";
import { ModuleActionCard } from "@/components/ui/ModuleActionCard";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { useSettingsVersion } from "@/hooks/settings/useSettings";
import { useFormat } from "@/hooks/useFormat";
import { MODULE_SETTINGS } from "@/lib/settings/modules";
import { scoreMatch } from "@/lib/settings/search";
import { auditService } from "@/services/auditService";

const ICON: Record<string, LucideIcon> = {
  attendance: CalendarCheck,
  timetable: SlidersHorizontal,
  bell: Bell,
  grading: Award,
  "exam-policy": ClipboardList,
  "class-tests": CalendarDays,
  finance: Wallet,
  automations: Wand2,
  templates: FileText,
  security: Lock,
  roles: ShieldCheck,
  reports: BarChart2,
};

/** Module Settings: where each module keeps its own rules (nothing is edited twice). */
export function ModulesSection() {
  const [query, setQuery] = useState("");
  const { canOpen } = usePermissions();
  const format = useFormat();
  useSettingsVersion();
  const allowed = MODULE_SETTINGS.filter((m) => canOpen(m.to));
  const shown = allowed.filter((m) => !query.trim() || scoreMatch(query, m.title, m.keywords, `${m.description} ${m.owner}`));

  const changed = (m: (typeof MODULE_SETTINGS)[number]) => {
    if (!m.audit) return null;
    const entry = auditService.newest({ modules: [m.audit.module], area: m.audit.area })[0];
    return entry ? `changed ${format.date(entry.at)}` : null;
  };

  return (
    <>
      <SectionHeading section="modules" />
      <SearchField value={query} onChange={setQuery} delay={100} label="Search module settings" placeholder="Search module settings…" />
      {shown.length === 0 ? (
        <Card className="p-card">
          <EmptyState
            icon={SearchX}
            title={allowed.length ? "Nothing matches" : "No module settings for your role"}
            description={allowed.length ? "Try another word." : "Rules are looked after by the people who run each module."}
          />
        </Card>
      ) : (
        <Stagger key={shown.length} className="grid gap-grid md:grid-cols-2">
          {shown.map((m) => (
            <StaggerItem key={m.id}>
              <ModuleActionCard to={m.to} icon={ICON[m.id] ?? SlidersHorizontal} title={m.title} description={m.description} meta={[`Owner: ${m.owner}`, changed(m)].filter(Boolean).join(" · ")} />
            </StaggerItem>
          ))}
        </Stagger>
      )}
    </>
  );
}
