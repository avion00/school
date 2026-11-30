import { useEffect, useState, type ComponentType } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";

import { NoAccess } from "@/components/access/RequirePermission";
import { SettingsLayout, type SettingsSection } from "@/components/layout/SettingsLayout";
import { SECTION_ICON } from "@/components/settings/module/sectionIcons";
import { SettingsSearch } from "@/components/settings/module/SettingsSearch";
import { useFieldHighlight } from "@/components/settings/module/useFieldHighlight";
import { useSystemLinks } from "@/components/settings/module/useSystemLinks";
import { useVisibleSections } from "@/components/settings/module/useVisibleSections";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { routeRequirement } from "@/lib/access/routes";
import { GROUP_LABEL, isSectionId } from "@/lib/settings/sections";
import type { SettingsSectionId } from "@/types/settings";

import { SECTION_LOADERS } from "./registry";

const loaded = new Map<SettingsSectionId, ComponentType>();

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
 * `/settings/:section`: the grouped nav with search, and the section. The
 * section on screen stays until the next one has loaded, so switching never
 * flashes a blank panel.
 */
export function SettingsSectionPage() {
  const { section = "" } = useParams();
  const navigate = useNavigate();
  const { sections, ids } = useVisibleSections();
  const systemLinks = useSystemLinks();
  const known = isSectionId(section) ? section : null;
  const allowed = known && ids.has(known) ? known : null;
  const [shown, setShown] = useState<SettingsSectionId | null>(() => (allowed && loaded.has(allowed) ? allowed : null));
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!allowed) return;
    let live = true;
    setFailed(false);
    if (loaded.has(allowed)) {
      setShown(allowed);
      return;
    }
    SECTION_LOADERS[allowed]().then(
      (component) => {
        loaded.set(allowed, component);
        if (live) setShown(allowed);
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [allowed, attempt]);

  useFieldHighlight(!!allowed && shown === allowed);

  if (!known) return <Navigate to="/settings" replace />;

  const nav: SettingsSection<string>[] = [
    ...sections.map((s) => ({ id: s.id as string, label: s.label, icon: SECTION_ICON[s.id], group: GROUP_LABEL[s.group] })),
    ...systemLinks.map((l) => ({ id: l.id, label: l.label, icon: l.icon, group: GROUP_LABEL.system })),
  ];
  const Content = shown ? loaded.get(shown) : null;

  return (
    <div className="space-y-4">
      <Button asChild variant="ghost" size="sm" shape="pill" className="-ml-2">
        <Link to="/settings">
          <ArrowLeft aria-hidden />
          All settings
        </Link>
      </Button>
      <SettingsLayout
        sections={nav}
        active={known}
        contentKey={shown ?? "loading"}
        busy={!!allowed && !!shown && shown !== allowed && !failed}
        onChange={(id) => navigate(systemLinks.find((l) => l.id === id)?.to ?? `/settings/${id}`)}
        label="Settings sections"
        navTop={<SettingsSearch />}
      >
        {!allowed ? (
          <NoAccess need={routeRequirement(`/settings/${known}`) ?? undefined} />
        ) : failed ? (
          <ErrorState onRetry={() => setAttempt((n) => n + 1)} />
        ) : Content && ids.has(shown!) ? (
          <Content />
        ) : (
          <SectionSkeleton />
        )}
      </SettingsLayout>
    </div>
  );
}
