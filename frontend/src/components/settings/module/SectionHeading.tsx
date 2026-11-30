import type { ReactNode } from "react";
import { History } from "lucide-react";
import { Link } from "react-router-dom";

import { usePermissions } from "@/components/access/useAccess";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { sectionInfo } from "@/lib/settings/sections";
import type { SettingsSectionId } from "@/types/settings";

/** The title of a section, from the section list. */
export function SectionHeading({ section, actions, description }: { section: SettingsSectionId; actions?: ReactNode; description?: ReactNode }) {
  const info = sectionInfo(section);
  const { check } = usePermissions();
  // The school's sections keep a history; your own account's changes are in My Activity.
  const history = info.group !== "account" && section !== "history" && check("settings.history.view");
  return (
    <PageHeader
      title={info.label}
      description={description ?? info.description}
      actions={
        history || actions ? (
          <>
            {history && (
              <Button asChild variant="ghost" shape="pill" size="sm">
                <Link to={`/settings/history?area=${section}`}>
                  <History aria-hidden />
                  Change history
                </Link>
              </Button>
            )}
            {actions}
          </>
        ) : undefined
      }
    />
  );
}
