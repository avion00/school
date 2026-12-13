import type { ReactNode } from "react";
import { CircleHelp, Eye, History } from "lucide-react";
import { Link } from "react-router-dom";

import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PLATFORM_HELP } from "@/lib/settings/platform/help";
import { platformSectionInfo, platformSettingsPath } from "@/lib/settings/platform/sections";
import type { PlatformSectionId } from "@/lib/settings/platform/schema";

import { ReviewButton } from "./PlatformSettingsShell";
import { useCanEditPlatformSection } from "./usePlatformSettings";

/** A platform section's title, its history link and "Review Changes (n)"; a note when you can only look. */
export function PlatformSectionHeading({ section, actions, description }: { section: PlatformSectionId; actions?: ReactNode; description?: ReactNode }) {
  const info = platformSectionInfo(section);
  const canEdit = useCanEditPlatformSection(section);
  return (
    <>
      <PageHeader
        title={info.label}
        description={description ?? info.description}
        actions={
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" shape="pill" size="sm">
                  <CircleHelp aria-hidden />
                  How it works
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80 rounded-tile border-border bg-surface p-4 shadow-pop">
                <p className="text-sm font-semibold text-fg">{info.label}</p>
                <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-sm text-fg-muted">
                  {PLATFORM_HELP[section].map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </DropdownMenuContent>
            </DropdownMenu>
            {section !== "history" && (
              <Button asChild variant="ghost" shape="pill" size="sm">
                <Link to={`${platformSettingsPath("history")}?area=${section}`}>
                  <History aria-hidden />
                  Change history
                </Link>
              </Button>
            )}
            {actions}
            <ReviewButton size="sm" />
          </>
        }
      />
      {!canEdit && section !== "history" && (
        <Callout tone="info" icon={Eye} title="View only">
          Your role can see these settings but not change them.
        </Callout>
      )}
    </>
  );
}
