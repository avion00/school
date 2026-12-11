import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Navigate, useLocation, useParams } from "react-router-dom";

import { NoAccess } from "@/components/access/RequirePermission";
import { SECTION_ICON } from "@/components/settings/module/sectionIcons";
import { SettingsNav, type SettingsNavItem } from "@/components/settings/module/SettingsNav";
import { useFieldHighlight } from "@/components/settings/module/useFieldHighlight";
import { useSystemLinks } from "@/components/settings/module/useSystemLinks";
import { useVisibleSections } from "@/components/settings/module/useVisibleSections";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { routeRequirement } from "@/lib/access/routes";
import { panelSwap } from "@/lib/motion";
import { GROUP_LABEL, isSectionId, settingsPath } from "@/lib/settings/sections";
import { SUB_PAGES } from "@/lib/settings/subPages";
import { cn } from "@/lib/utils";
import type { SettingsSectionId } from "@/types/settings";

import { loadedSections, loadSection } from "./registry";

/** Settings opens here. */
const START: SettingsSectionId = "profile";
// Fetched with the page, so Settings opens without a second loading step.
void loadSection(START).catch(() => undefined);

function SectionSkeleton() {
  return (
    <div className="space-y-grid" aria-busy="true" aria-label="Loading section">
      <div className="space-y-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80 max-w-full rounded-pill" />
      </div>
      {[0, 1].map((i) => (
        <Card key={i} className="space-y-5 p-card">
          <Skeleton className="h-5 w-40 rounded-pill" />
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-11 w-full rounded-control" />
          ))}
        </Card>
      ))}
    </div>
  );
}

/**
 * `/settings/:section`: the section navigation and the section. The section on
 * screen stays until the next one has loaded, so switching never flashes a
 * blank panel. `/settings` itself goes straight to your profile.
 */
export function SettingsSectionPage() {
  const { section = "", sub } = useParams();
  const { sections, ids } = useVisibleSections();
  const systemLinks = useSystemLinks();
  const known = isSectionId(section) ? section : null;
  const allowed = known && ids.has(known) ? known : null;
  const [shown, setShown] = useState<SettingsSectionId | null>(() => (allowed && loadedSections.has(allowed) ? allowed : null));
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!allowed) return;
    let live = true;
    setFailed(false);
    if (loadedSections.has(allowed)) {
      setShown(allowed);
      return;
    }
    loadSection(allowed).then(
      () => live && setShown(allowed),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [allowed, attempt]);

  useFieldHighlight(!!allowed && shown === allowed);

  // Each settings page opens at the top.
  const { pathname } = useLocation();
  useEffect(() => {
    document.getElementById("main-content")?.scrollTo({ top: 0 });
  }, [pathname]);

  if (!known) return <Navigate to={settingsPath(START)} replace />;
  // Sections with their own pages: an unknown page opens the section's first one. Decided here only,
  // so a section still on screen while the next one loads never redirects (that ping-ponged the address).
  const own = SUB_PAGES[known];
  if (own && !own.pages.some((p) => p.id === sub)) return <Navigate to={`/settings/${known}/${own.first}`} replace />;
  if (!own && sub) return <Navigate to={settingsPath(known)} replace />;

  const nav: SettingsNavItem[] = [
    // Attendance and Timetable Settings: one entry per page instead of one for the section.
    ...sections.flatMap((s) => {
      const sub = SUB_PAGES[s.id];
      return sub
        ? sub.pages.map((p) => ({ id: `${s.id}/${p.id}`, label: p.label, icon: p.icon, group: sub.group, to: `/settings/${s.id}/${p.id}` }))
        : [{ id: s.id as string, label: s.label, icon: SECTION_ICON[s.id], group: GROUP_LABEL[s.group], to: settingsPath(s.id) }];
    }),
    ...systemLinks.map((l) => ({ id: l.id, label: l.label, icon: l.icon, group: GROUP_LABEL.system, to: l.to, external: true })),
  ];
  const activeId = own ? `${known}/${sub}` : known;
  const Content = shown ? loadedSections.get(shown) : null;
  const busy = !!allowed && !!shown && shown !== allowed && !failed;

  return (
    <div className="grid items-start gap-grid lg:grid-cols-[minmax(0,16.5rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,18.5rem)_minmax(0,1fr)]">
      <SettingsNav
        items={nav}
        active={activeId}
        onIntent={(id) => {
          const target = id.split("/")[0];
          if (isSectionId(target) && !loadedSections.has(target)) void loadSection(target).catch(() => undefined);
        }}
      />
      {/* Enter only: waiting for an exit never finished when the section held a sliding SegmentedControl, freezing the switch. */}
      <motion.div key={shown ?? "loading"} variants={panelSwap} initial="hidden" animate="show" aria-busy={busy || undefined} className={cn("min-w-0 space-y-grid transition-opacity duration-fast", busy && "opacity-60")}>
        {!allowed ? (
          <NoAccess need={routeRequirement(`/settings/${known}`) ?? undefined} />
        ) : failed ? (
          <ErrorState onRetry={() => setAttempt((n) => n + 1)} />
        ) : Content && ids.has(shown!) ? (
          <Content />
        ) : (
          <SectionSkeleton />
        )}
      </motion.div>
    </div>
  );
}
