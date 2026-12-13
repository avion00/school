/**
 * `/platform/settings/:section`: the grouped section navigation (the school
 * Settings layout) beside the section. `?field=` scrolls to a setting and
 * flashes it.
 */
import { useEffect, type ComponentType } from "react";
import { motion } from "framer-motion";
import { Hourglass } from "lucide-react";
import { Navigate, useLocation, useParams } from "react-router-dom";

import { PLATFORM_SECTION_ICON } from "@/components/platform/settings/meta";
import { PlatformSearchBox, PlatformSettingsShell } from "@/components/platform/settings/PlatformSettingsShell";
import { PlatformSectionHeading } from "@/components/platform/settings/PlatformSectionHeading";
import { SettingsNav, type SettingsNavItem } from "@/components/settings/module/SettingsNav";
import { useFieldHighlight } from "@/components/settings/module/useFieldHighlight";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { panelSwap } from "@/lib/motion";
import { isPlatformSectionId, PLATFORM_GROUP_LABEL, PLATFORM_SECTIONS, platformSectionInfo, platformSettingsPath } from "@/lib/settings/platform/sections";
import type { PlatformSectionId } from "@/lib/settings/platform/schema";

import { AiSection } from "./sections/AiSection";
import { DangerSection } from "./sections/DangerSection";
import { DataSection } from "./sections/DataSection";
import { DefaultsSection } from "./sections/DefaultsSection";
import { DomainsSection } from "./sections/DomainsSection";
import { EmailSection } from "./sections/EmailSection";
import { FlagsSection } from "./sections/FlagsSection";
import { GeneralSection } from "./sections/GeneralSection";
import { HistorySection } from "./sections/HistorySection";
import { IntegrationsSection } from "./sections/IntegrationsSection";
import { LanguagesSection } from "./sections/LanguagesSection";
import { LegalSection } from "./sections/LegalSection";
import { LimitsSection } from "./sections/LimitsSection";
import { MaintenanceSection } from "./sections/MaintenanceSection";
import { PushSection } from "./sections/PushSection";
import { SecuritySection } from "./sections/SecuritySection";
import { SignInSection } from "./sections/SignInSection";
import { SmsSection } from "./sections/SmsSection";
import { TeamSection } from "./sections/TeamSection";

const SECTIONS: Partial<Record<PlatformSectionId, ComponentType>> = {
  general: GeneralSection,
  domains: DomainsSection,
  defaults: DefaultsSection,
  languages: LanguagesSection,
  security: SecuritySection,
  "sign-in": SignInSection,
  team: TeamSection,
  email: EmailSection,
  sms: SmsSection,
  push: PushSection,
  ai: AiSection,
  flags: FlagsSection,
  limits: LimitsSection,
  data: DataSection,
  maintenance: MaintenanceSection,
  integrations: IntegrationsSection,
  legal: LegalSection,
  history: HistorySection,
  danger: DangerSection,
};

function ComingNext({ section }: { section: PlatformSectionId }) {
  return (
    <>
      <PlatformSectionHeading section={section} />
      <Card>
        <EmptyState icon={Hourglass} title="Coming next" description="This section is part of the next step of Platform Settings." />
      </Card>
    </>
  );
}

const NAV: SettingsNavItem[] = PLATFORM_SECTIONS.map((s) => ({ id: s.id, label: s.label, icon: PLATFORM_SECTION_ICON[s.id], group: PLATFORM_GROUP_LABEL[s.group], to: platformSettingsPath(s.id) }));

export function PlatformSettingsSectionPage() {
  const { section = "" } = useParams();
  const known = isPlatformSectionId(section) ? section : null;
  useFieldHighlight(!!known);
  const { pathname } = useLocation();
  useEffect(() => {
    document.getElementById("main-content")?.scrollTo({ top: 0 });
  }, [pathname]);

  if (!known) return <Navigate to="/platform/settings" replace />;
  const Content = SECTIONS[known];

  return (
    <PlatformSettingsShell>
      <div className="grid items-start gap-grid lg:grid-cols-[minmax(0,16.5rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,18.5rem)_minmax(0,1fr)]">
        <SettingsNav items={NAV} active={known} title="Platform Settings" subtitle="Every school, every user" searchBox={<PlatformSearchBox />} />
        <motion.div key={known} variants={panelSwap} initial="hidden" animate="show" className="min-w-0 space-y-grid">
          {Content && !platformSectionInfo(known).later ? <Content /> : <ComingNext section={known} />}
        </motion.div>
      </div>
    </PlatformSettingsShell>
  );
}
