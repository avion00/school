import type { ReactNode } from "react";

import { Breadcrumbs, type Crumb } from "@/components/layout/Breadcrumbs";
import { Reveal } from "@/components/motion";
import { cn } from "@/lib/utils";

/**
 * Content-level page header: title, description and an actions slot, shared
 * by every page so heading style lives in one place.
 * `size="display"` is the large dashboard title from the designs;
 * `breadcrumbs` adds the "Students / All Students" trail above the title.
 */
export function PageHeader({
  title,
  description,
  actions,
  size = "default",
  breadcrumbs,
  breadcrumbHome,
  descriptionBelow,
  className,
}: {
  /** The description runs full width under the title row, so actions stay level with the title. */
  descriptionBelow?: boolean;
  title?: ReactNode;
  breadcrumbs?: Crumb[];
  /** Adds a home icon before the breadcrumbs, linking here. */
  breadcrumbHome?: string;
  description?: ReactNode;
  actions?: ReactNode;
  size?: "default" | "display";
  className?: string;
}) {
  const display = size === "display";
  const text = description && <p data-motion="text" className={cn("text-fg-muted", display ? "mt-2 text-base md:text-lg" : "mt-1 text-sm")}>{description}</p>;
  const row = cn("flex flex-wrap justify-between gap-x-6 gap-y-4", display ? "items-center" : "items-end");
  const body = (
    <>
      <div className="min-w-0">
        {breadcrumbs && (
          <div data-motion="text">
            <Breadcrumbs items={breadcrumbs} home={breadcrumbHome} className="mb-2" />
          </div>
        )}
        {title && (
          <h1
            data-motion="title"
            className={cn(
              "font-semibold text-fg",
              display ? "text-3xl tracking-tight md:text-display" : "text-xl tracking-tight sm:text-2xl",
            )}
          >
            {title}
          </h1>
        )}
        {!descriptionBelow && text}
      </div>
      {actions && <div data-motion="actions" className="flex flex-wrap items-center gap-3">{actions}</div>}
    </>
  );
  if (!descriptionBelow) return <Reveal className={cn(row, className)}>{body}</Reveal>;
  return (
    <Reveal className={className}>
      <div className={row}>{body}</div>
      {text}
    </Reveal>
  );
}
