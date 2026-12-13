/**
 * `/platform/settings`: search, then every section as a card, grouped, with
 * who changed it last and the scopes its settings use.
 */
import { ArrowUpRight, History } from "lucide-react";
import { Link } from "react-router-dom";

import { PageHeader } from "@/components/layout/PageHeader";
import { PLATFORM_SECTION_ICON } from "@/components/platform/settings/meta";
import { PlatformSearchBox, PlatformSettingsShell, ReviewButton } from "@/components/platform/settings/PlatformSettingsShell";
import { usePlatformSettingsVersion } from "@/components/platform/settings/usePlatformSettings";
import { Button } from "@/components/ui/button";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { timeAgo } from "@/lib/format";
import { PLATFORM_GROUP_LABEL, PLATFORM_GROUPS, PLATFORM_SECTIONS, platformSettingsPath, sectionScopes, type PlatformSectionInfo } from "@/lib/settings/platform/sections";
import { SCOPE_LABEL } from "@/lib/settings/platform/schema";
import { cn } from "@/lib/utils";
import { lastChange } from "@/services/platform/platformSettingsService";

const CARD = cn(
  "group relative isolate flex h-full flex-col gap-3 rounded-card border border-border/60 bg-surface p-card shadow-card",
  "transition-transform duration-normal ease-out hover:-translate-y-0.5 active:scale-[0.99]",
  "after:pointer-events-none after:absolute after:inset-0 after:-z-10 after:rounded-card after:shadow-card-hover after:opacity-0 after:transition-opacity after:duration-normal hover:after:opacity-100",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
);

function SectionCard({ info }: { info: PlatformSectionInfo }) {
  const Icon = PLATFORM_SECTION_ICON[info.id];
  const last = info.later ? null : lastChange(info.id);
  const scopes = info.later ? [] : sectionScopes(info.id);
  return (
    <Link to={platformSettingsPath(info.id)} className={CARD}>
      <div className="flex items-start gap-3">
        <span aria-hidden className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-tile", info.id === "danger" ? "bg-danger-soft text-danger" : "bg-primary-soft text-primary")}>
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm font-semibold text-fg">
            {info.label}
            {info.later && <StatusChip tone="neutral">Coming next</StatusChip>}
          </p>
          <p className="mt-0.5 text-xs text-fg-muted">{info.description}</p>
        </div>
        <ArrowUpRight aria-hidden className="h-4 w-4 shrink-0 text-fg-muted opacity-0 transition-opacity duration-fast group-hover:opacity-100" />
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-1.5">
        {scopes.map((s) => (
          <StatusChip key={s} tone={s === "school-enforced" ? "warning" : s === "school-default" ? "info" : "neutral"} size="sm">
            {SCOPE_LABEL[s]}
          </StatusChip>
        ))}
        <span className="ml-auto text-2xs text-fg-muted">{last ? `${last.actor.name} · ${timeAgo(last.createdAt)}` : info.later ? "" : "Not changed yet"}</span>
      </div>
    </Link>
  );
}

export function PlatformSettingsHomePage() {
  usePlatformSettingsVersion();
  return (
    <PlatformSettingsShell>
      <div className="space-y-grid">
        <PageHeader
          title="Platform Settings"
          description="Control the whole product — every school, every user."
          descriptionBelow
          actions={
            <>
              <Button asChild variant="outline" shape="pill">
                <Link to={platformSettingsPath("history")}>
                  <History aria-hidden />
                  Change History
                </Link>
              </Button>
              <ReviewButton />
            </>
          }
        />
        <PlatformSearchBox size="lg" className="max-w-2xl" />
        {PLATFORM_GROUPS.map((group) => (
          <section key={group} aria-labelledby={`group-${group}`} className="space-y-3">
            <h2 id={`group-${group}`} className="text-2xs font-semibold uppercase tracking-wider text-fg-muted">
              {PLATFORM_GROUP_LABEL[group]}
            </h2>
            <Stagger className="grid gap-grid sm:grid-cols-2 xl:grid-cols-3">
              {PLATFORM_SECTIONS.filter((s) => s.group === group).map((info) => (
                <StaggerItem key={info.id}>
                  <SectionCard info={info} />
                </StaggerItem>
              ))}
            </Stagger>
          </section>
        ))}
      </div>
    </PlatformSettingsShell>
  );
}
