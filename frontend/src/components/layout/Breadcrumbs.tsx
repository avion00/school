import { Fragment } from "react";
import { Home } from "lucide-react";
import { Link } from "react-router-dom";

import { cn } from "@/lib/utils";

export interface Crumb {
  label: string;
  /** Omit for the current page. */
  to?: string;
}

/** "Students / Aarav Thapa / Edit". The last crumb is the current page. `home` adds a leading home icon link. */
export function Breadcrumbs({ items, home, className }: { items: Crumb[]; home?: string; className?: string }) {
  return (
    <nav aria-label="Breadcrumb" className={cn("text-sm", className)}>
      <ol className="flex flex-wrap items-center gap-1.5">
        {home && (
          <li className="mr-2">
            <Link to={home} aria-label="Home" className="flex rounded-sm text-fg transition-colors duration-fast hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
              <Home className="h-4 w-4" aria-hidden />
            </Link>
          </li>
        )}
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <Fragment key={`${c.label}-${i}`}>
              <li className="min-w-0">
                {c.to && !last ? (
                  <Link to={c.to} className="truncate rounded-sm text-fg-muted transition-colors duration-fast hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                    {c.label}
                  </Link>
                ) : (
                  <span aria-current={last ? "page" : undefined} className={cn("truncate", last ? "font-medium text-fg" : "text-fg-muted")}>
                    {c.label}
                  </span>
                )}
              </li>
              {!last && (
                <li aria-hidden className="text-fg-muted">
                  /
                </li>
              )}
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
