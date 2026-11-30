import { useEffect, useId, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";

import { StatusChip } from "@/components/ui/StatusChip";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { NavGroup, NavItem } from "@/config/sidebarConfig";
import { activeParent } from "@/lib/navigation";
import { fastTransition, indicatorSpring } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface SidebarBrand {
  name: string;
  tagline?: string;
  mark: LucideIcon;
  /** The school's uploaded logo, shown instead of the mark. */
  logo?: string | null;
}

export interface SidebarProps {
  brand: SidebarBrand;
  /** Already permission-filtered (lib/navigation filterNav). */
  groups: NavGroup[];
  /** The one active href (lib/navigation activeHref). */
  activeHref: string | null;
  collapsed?: boolean;
  /** Small counters next to items, keyed by href (e.g. { "/students": "12+" }). */
  badges?: Record<string, string>;
  /** Card at the end of the nav (hidden when collapsed). */
  promo?: ReactNode;
  /** User block at the bottom. */
  footer?: ReactNode;
  onLogout: () => void;
  /** Called after a link is chosen (closes the mobile drawer). */
  onNavigate?: () => void;
  className?: string;
}

const itemBase = cn(
  "group relative flex w-full items-center gap-3 rounded-control text-left",
  "transition-colors duration-fast ease-out",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
);

/**
 * App sidebar: brand, grouped nav with expandable sections and badges, an
 * optional promo card and a user block. One brand-tinted indicator slides
 * between items (shared layoutId). Collapsed mode shows icons with tooltips.
 */
export function Sidebar({
  brand,
  groups,
  activeHref,
  collapsed = false,
  badges = {},
  promo,
  footer,
  onLogout,
  onNavigate,
  className,
}: SidebarProps) {
  const indicatorId = useId();
  const parentOfActive = activeParent(groups, activeHref);
  const [open, setOpen] = useState<Set<string>>(() => new Set(parentOfActive ? [parentOfActive] : []));

  // Open the section that contains the current page when navigating into it.
  useEffect(() => {
    if (parentOfActive) setOpen((prev) => (prev.has(parentOfActive) ? prev : new Set(prev).add(parentOfActive)));
  }, [parentOfActive]);

  const toggle = (to: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(to)) next.delete(to);
      else next.add(to);
      return next;
    });

  const Mark = brand.mark;

  return (
    <div className={cn("flex h-full flex-col bg-surface", className)}>
      {/* Brand */}
      <div className={cn("flex shrink-0 flex-col items-center text-center", collapsed ? "px-2 pb-4 pt-6" : "px-5 pb-4 pt-7")}>
        {brand.logo ? (
          <img src={brand.logo} alt="" className={cn("object-contain", collapsed ? "h-9 w-9" : "h-12 w-full max-w-[7rem]")} />
        ) : (
          <Mark className={cn("text-primary", collapsed ? "h-8 w-8" : "h-11 w-11")} strokeWidth={1.75} aria-hidden />
        )}
        {!collapsed && (
          <>
            <p className="mt-2 text-xl font-semibold leading-tight tracking-tight text-fg">{brand.name}</p>
            {brand.tagline && <p className="mt-1 text-xs text-fg-muted">{brand.tagline}</p>}
          </>
        )}
        {collapsed && <span className="sr-only">{brand.name}</span>}
      </div>

      {/* Navigation */}
      <nav aria-label="Main" className={cn("flex flex-1 flex-col overflow-y-auto scrollbar-none pb-4", collapsed ? "px-3" : "px-4")}>
        {groups.map((group) => (
          <div key={group.label} className="mt-5 first:mt-1">
            {collapsed ? (
              <div className="mx-auto mb-2 h-px w-6 bg-border" aria-hidden />
            ) : (
              <p className="mb-2 px-3 text-2xs font-medium uppercase tracking-wider text-fg-muted">{group.label}</p>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => (
                <li key={item.to}>
                  <SidebarNavItem
                    item={item}
                    activeHref={activeHref}
                    parentActive={parentOfActive === item.to}
                    open={open.has(item.to)}
                    onToggle={() => toggle(item.to)}
                    collapsed={collapsed}
                    badge={badges[item.to]}
                    badges={badges}
                    indicatorId={indicatorId}
                    onLogout={onLogout}
                    onNavigate={onNavigate}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
        {/* Promo sits at the bottom when there's room and scrolls with the nav when there isn't. */}
        {!collapsed && promo && <div className="mt-auto pt-5">{promo}</div>}
      </nav>

      {footer && <div className={cn("shrink-0 pb-4 pt-2", collapsed ? "px-3" : "px-4")}>{footer}</div>}
    </div>
  );
}

/** Brand-tinted pill + left edge bar marking the active item. Slides between items. */
function ActiveIndicator({ layoutId, collapsed }: { layoutId: string; collapsed: boolean }) {
  return (
    <motion.span layoutId={layoutId} transition={indicatorSpring} aria-hidden className="absolute inset-0 rounded-control bg-primary-soft">
      {!collapsed && <span className="absolute -left-4 top-1/2 h-7 w-1 -translate-y-1/2 rounded-r-pill bg-primary" />}
    </motion.span>
  );
}

function WithTooltip({ show, label, children }: { show: boolean; label: string; children: ReactNode }) {
  if (!show) return <>{children}</>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={10}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

function SidebarNavItem({
  item,
  activeHref,
  parentActive,
  open,
  onToggle,
  collapsed,
  badge,
  badges = {},
  indicatorId,
  onLogout,
  onNavigate,
}: {
  item: NavItem;
  activeHref: string | null;
  parentActive: boolean;
  open: boolean;
  onToggle: () => void;
  collapsed: boolean;
  badge?: string;
  /** Badges for sub-items (e.g. Communication › Inbox unread). */
  badges?: Record<string, string>;
  indicatorId: string;
  onLogout: () => void;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  const size = collapsed ? "h-10 justify-center px-0" : "h-10 px-3";
  const label = (
    <>
      <Icon className="relative h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden />
      {!collapsed && <span className="relative flex-1 truncate text-sm">{item.label}</span>}
    </>
  );

  if (item.kind === "logout") {
    return (
      <WithTooltip show={collapsed} label={item.label}>
        <button type="button" onClick={onLogout} className={cn(itemBase, size, "text-fg/80 hover:bg-surface-muted hover:text-danger")}>
          {label}
          {collapsed && <span className="sr-only">{item.label}</span>}
        </button>
      </WithTooltip>
    );
  }

  const children = item.children ?? [];
  const isActive = activeHref === item.to && children.length === 0;

  // Plain link, or an expandable item shown as a link to its first page when collapsed.
  if (children.length === 0 || collapsed) {
    const highlighted = isActive || (collapsed && parentActive);
    return (
      <WithTooltip show={collapsed} label={item.label}>
        <Link
          to={item.to}
          onClick={onNavigate}
          aria-current={highlighted ? "page" : undefined}
          aria-label={collapsed ? item.label : undefined}
          className={cn(
            itemBase,
            size,
            highlighted ? "font-semibold text-fg [&_svg]:text-primary" : "font-medium text-fg/80 hover:bg-surface-muted hover:text-fg [&_svg]:text-fg/70",
          )}
        >
          {highlighted && <ActiveIndicator layoutId={indicatorId} collapsed={collapsed} />}
          {label}
          {badge && !collapsed && (
            <StatusChip tone="brand" className="relative">
              {badge}
            </StatusChip>
          )}
          {badge && collapsed && <span aria-hidden className="absolute right-2 top-2 h-2 w-2 rounded-pill bg-primary" />}
        </Link>
      </WithTooltip>
    );
  }

  const panelId = `${indicatorId}-${item.to}`;
  return (
    <>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        className={cn(
          itemBase,
          size,
          parentActive ? "font-semibold text-fg [&_svg]:text-primary" : "font-medium text-fg/80 hover:bg-surface-muted hover:text-fg [&_svg]:text-fg/70",
        )}
      >
        {label}
        {badge && <StatusChip tone="brand">{badge}</StatusChip>}
        <ChevronDown
          className={cn("-mr-1.5 h-3.5 w-3.5 shrink-0 transition-transform duration-normal ease-out", open && "rotate-180")}
          aria-hidden
        />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.ul
            id={panelId}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={fastTransition}
            className="ml-5 mt-1 space-y-0.5 border-l border-border pl-3"
          >
            {children.map((child) => {
              const active = activeHref === child.to;
              return (
                <li key={child.to}>
                  <Link
                    to={child.to}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      itemBase,
                      "h-9 px-3 text-body",
                      active ? "font-semibold text-fg" : "text-fg-muted hover:bg-surface-muted hover:text-fg",
                    )}
                  >
                    {active && <ActiveIndicator layoutId={indicatorId} collapsed />}
                    <span className="relative flex-1 truncate">{child.label}</span>
                    {badges[child.to] && (
                      // Keyed by the value, so a new count pops in.
                      <motion.span key={badges[child.to]} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={indicatorSpring} className="relative">
                        <StatusChip tone="brand" size="sm">
                          {badges[child.to]}
                          <span className="sr-only"> new</span>
                        </StatusChip>
                      </motion.span>
                    )}
                  </Link>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </>
  );
}
