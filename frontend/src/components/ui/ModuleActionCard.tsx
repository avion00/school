import type { ReactNode } from "react";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";

import { usePermissions } from "@/components/access/useAccess";
import { IconTile } from "@/components/ui/IconTile";
import type { ChipTone } from "@/components/ui/StatusChip";
import { cn } from "@/lib/utils";

const CARD = cn(
  "group relative isolate flex h-full items-center rounded-card border border-border/60 bg-surface shadow-card",
  "transition-transform duration-normal ease-out hover:-translate-y-0.5 active:scale-[0.98]",
  "after:pointer-events-none after:absolute after:inset-0 after:-z-10 after:rounded-card after:shadow-card-hover after:opacity-0 after:transition-opacity after:duration-normal hover:after:opacity-100",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
);

/**
 * Quick link to a sub-page of a module hub (All Students, Bulk Import…):
 * icon tile, title, one-line description, ↗ circle. The whole card is the
 * link (or a button when `onClick` is given instead of `to`); it lifts on
 * hover and presses on click.
 */
export function ModuleActionCard({
  to,
  onClick,
  icon: Icon,
  title,
  description,
  tone = "brand",
  layout = "row",
  meta,
  className,
}: {
  /** A third line under the description (row layout): "Changed 24 Nov". */
  meta?: ReactNode;
  to?: string;
  /** Action instead of a link (e.g. "prefill the report builder"). */
  onClick?: () => void;
  icon: LucideIcon;
  title: string;
  description?: string;
  tone?: ChipTone;
  /** row: icon, text and ↗ in a line (hub link row) · tile: centred icon over the label (Quick Actions grid). */
  layout?: "row" | "tile";
  className?: string;
}) {
  // No link to a page this user can't open.
  const { canOpen } = usePermissions();
  if (to !== undefined && !canOpen(to.split(/[?#]/)[0])) return null;
  // A plain helper (not a component), so the card isn't remounted on each render.
  const root = (rootClass: string, children: ReactNode) =>
    to !== undefined ? (
      <Link to={to} className={rootClass}>
        {children}
      </Link>
    ) : (
      <button
        type="button"
        onClick={onClick}
        className={cn(rootClass, "w-full text-left")}
      >
        {children}
      </button>
    );
  if (layout === "tile") {
    return root(
      cn(
        CARD,
        "flex-col justify-center gap-2 px-3 py-4 text-center",
        className,
      ),
      <>
        <Icon
          className="h-7 w-7 text-primary transition-transform duration-normal ease-out group-hover:scale-110"
          aria-hidden
        />
        <span className="text-sm font-medium text-fg">{title}</span>
        {description && <span className="sr-only">{description}</span>}
      </>,
    );
  }
  return root(
    cn(CARD, "gap-3 p-4", className),
    <>
      <IconTile icon={Icon} tone={tone} size="md" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-fg">
          {title}
        </span>
        {description && (
          <span className={cn("block text-xs text-fg-muted", meta ? "line-clamp-2" : "truncate")}>
            {description}
          </span>
        )}
        {meta && <span className="mt-1 block truncate text-2xs text-fg-muted">{meta}</span>}
      </span>
      <span
        aria-hidden
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-pill border border-border text-fg transition-colors duration-fast group-hover:border-primary/40 group-hover:bg-primary-soft group-hover:text-primary"
      >
        <ArrowUpRight className="h-4 w-4" />
      </span>
    </>,
  );
}
