import type { ReactNode } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import type { Crumb } from "@/components/layout/Breadcrumbs";
import { cn } from "@/lib/utils";

/**
 * The frame a data-heavy module's pages share: compact density, "⌂ Module / …"
 * breadcrumbs and the display title with its actions. `ExamPage` and
 * `FinancePage` set the first crumb.
 */
export function ModulePage({
  root,
  title,
  description,
  crumbs,
  actions,
  children,
  className,
}: {
  root: Crumb;
  title: ReactNode;
  description?: ReactNode;
  /** Breadcrumbs after the module. */
  crumbs: Crumb[];
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("density-compact space-y-grid", className)}>
      {/* Above the cards, so menus opened from the header actions aren't painted under them. */}
      <PageHeader className="relative z-20" size="display" descriptionBelow breadcrumbHome="/dashboard" breadcrumbs={[root, ...crumbs]} title={title} description={description} actions={actions} />
      {children}
    </div>
  );
}
