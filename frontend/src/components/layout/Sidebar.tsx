import { forwardRef, useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { motion } from "framer-motion";
import { ChevronDown, ChevronsUpDown, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";

import { PersonAvatar } from "@/components/ui/avatar";
import { SlidingHighlight } from "@/components/ui/SlidingHighlight";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { NavGroup, NavItem } from "@/config/sidebarConfig";
import { useInstantPick } from "@/hooks/useInstantPick";
import { activeParent } from "@/lib/navigation";
import { indicatorSpring } from "@/lib/motion";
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
  /** User block at the bottom (usually <SidebarUser>). */
  footer?: ReactNode;
  onLogout: () => void;
  /** Called after a link is chosen (closes the mobile drawer). */
  onNavigate?: () => void;
  className?: string;
}

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60";

const itemBase = cn(
  "group relative flex w-full items-center gap-3 rounded-control text-left font-medium",
  "transition-colors duration-normal ease-out",
  focusRing,
);
const idle = "text-fg/75 hover:bg-surface-muted hover:text-fg";
const current = "text-fg";

/**
 * App sidebar: school header, grouped navigation with expandable sections,
 * an optional promo and the user block. One highlight glides between items
 * (SlidingHighlight). Collapsed mode shows icons with tooltips. Colours,
 * corners, type and row heights all come from the theme tokens, so Settings ›
 * Appearance applies here too.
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
  // The highlight leaves for a link the moment it is clicked.
  const [shownHref, pick] = useInstantPick(activeHref);
  const parentOfActive = activeParent(groups, shownHref);
  const [open, setOpen] = useState<Set<string>>(() => new Set(parentOfActive ? [parentOfActive] : []));
  const navRef = useRef<HTMLElement>(null);

  // Going into a section opens it. Open sections stay open, so rows don't move
  // under the highlight while it travels.
  useEffect(() => {
    if (parentOfActive) setOpen((prev) => (prev.has(parentOfActive) ? prev : new Set(prev).add(parentOfActive)));
  }, [parentOfActive]);

  const toggle = (to: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(to)) next.add(to);
      return next;
    });

  // The current page is never left scrolled out of sight.
  useLayoutEffect(() => {
    const nav = navRef.current;
    const here = nav?.querySelector<HTMLElement>("[aria-current='page']");
    if (nav && here) reveal(nav, here);
  }, [shownHref, collapsed]);

  const Mark = brand.mark;

  return (
    <div className={cn("flex h-full flex-col bg-surface text-fg", className)}>
      {/* Brand */}
      <div className={cn("flex h-topbar shrink-0 items-center gap-3 border-b border-border/60", collapsed ? "justify-center px-2" : "px-4")}>
        {brand.logo ? (
          <img src={brand.logo} alt="" className="h-9 w-auto min-w-9 max-w-[3.5rem] shrink-0 rounded-control object-contain" />
        ) : (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-control bg-primary text-primary-foreground shadow-sm">
            <Mark className="h-5 w-5" strokeWidth={1.75} aria-hidden />
          </span>
        )}
        {collapsed ? (
          <span className="sr-only">{brand.name}</span>
        ) : (
          <div className="min-w-0">
            <p className="line-clamp-2 text-sm font-semibold leading-[1.15rem] tracking-tight">{brand.name}</p>
            {brand.tagline && <p className="truncate text-2xs text-fg-muted">{brand.tagline}</p>}
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav
        ref={navRef}
        aria-label="Main"
        className="nav-fade isolate flex flex-1 flex-col overflow-y-auto overflow-x-hidden px-3 pb-5 pt-3 scrollbar-none"
      >
        {groups.map((group, i) => (
          <div key={group.label} className={cn(i > 0 && (collapsed ? "mt-2" : "mt-[var(--nav-group-gap)]"))}>
            {collapsed ? (
              i > 0 && <div className="mx-auto mb-2 h-px w-5 bg-border" aria-hidden />
            ) : (
              <p className="px-3 pb-1 text-2xs font-semibold uppercase tracking-[0.1em] text-fg-muted">{group.label}</p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.to}>
                  <SidebarNavItem
                    item={item}
                    activeHref={shownHref}
                    parentActive={parentOfActive === item.to}
                    open={open.has(item.to)}
                    onToggle={() => toggle(item.to)}
                    onPick={pick}
                    onOpened={(el) => navRef.current && reveal(navRef.current, el)}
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

      {footer && <div className="shrink-0 border-t border-border/60 p-3">{footer}</div>}
    </div>
  );
}

/** Scrolls the nav just enough to bring `el` (with as much of it as fits) into view. */
function reveal(nav: HTMLElement, el: HTMLElement) {
  const box = nav.getBoundingClientRect();
  const item = el.getBoundingClientRect();
  const above = item.top - (box.top + 12);
  const below = item.bottom - (box.bottom - 20);
  const by = above < 0 ? above : below > 0 ? Math.min(below, above) : 0;
  if (by) nav.scrollBy?.({ top: by, behavior: "smooth" });
}

/** The user block at the foot of the sidebar; the trigger for the account menu. */
export const SidebarUser = forwardRef<
  HTMLButtonElement,
  { name: string; role?: string; photoUrl?: string | null; compact?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>
>(({ name, role, photoUrl, compact, className, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    aria-label={`Account menu for ${name}`}
    className={cn(
      "flex w-full items-center gap-3 rounded-tile text-left transition-colors duration-normal ease-out",
      compact ? "justify-center p-1.5 hover:bg-surface-muted" : "p-2 hover:bg-surface-muted data-[state=open]:bg-surface-muted",
      focusRing,
      className,
    )}
    {...props}
  >
    <PersonAvatar name={name} src={photoUrl} size="md" />
    {!compact && (
      <>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-semibold text-fg">{name}</span>
          <span className="block truncate text-2xs text-fg-muted">{role}</span>
        </span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden />
      </>
    )}
  </button>
));
SidebarUser.displayName = "SidebarUser";

/** The soft pill behind the current item, with an edge marker. Glides between items. */
function ActiveIndicator({ group, bar }: { group: string; bar: "edge" | "guide" }) {
  return (
    <SlidingHighlight group={group} className="-z-10 rounded-control bg-primary-soft">
      {bar === "edge" && <span className="absolute -left-3 bottom-2 top-2 w-[3px] rounded-r-pill bg-primary" />}
      {bar === "guide" && <span className="absolute -left-[calc(0.75rem+1px)] bottom-1.5 top-1.5 w-0.5 rounded-pill bg-primary" />}
    </SlidingHighlight>
  );
}

/** A plain click that will navigate here (not "open in a new tab"). */
const isPlainClick = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

function Count({ value, unread }: { value: string; unread?: boolean }) {
  return (
    // Keyed by the value, so a new count pops in.
    <motion.span
      key={value}
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={indicatorSpring}
      className="relative min-w-5 shrink-0 rounded-pill bg-primary/10 px-1.5 text-center text-2xs font-semibold tabular-nums text-primary dark:bg-primary/25 dark:text-fg"
    >
      {value}
      {unread && <span className="sr-only"> new</span>}
    </motion.span>
  );
}

function WithTooltip({ show, label, children }: { show: boolean; label: string; children: ReactNode }) {
  if (!show) return <>{children}</>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={12}>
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
  onOpened,
  onPick,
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
  /** The section finished opening. */
  onOpened: (el: HTMLElement) => void;
  onPick: (href: string) => void;
  collapsed: boolean;
  badge?: string;
  /** Badges for sub-items (e.g. Communication › Inbox unread). */
  badges?: Record<string, string>;
  indicatorId: string;
  onLogout: () => void;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  // A fully open section stops clipping, so the highlight can travel in and out of it.
  const [settled, setSettled] = useState(open);
  if (!open && settled) setSettled(false);
  const follow = (href: string) => (e: MouseEvent) => {
    if (isPlainClick(e)) onPick(href);
    onNavigate?.();
  };
  const size = collapsed ? "mx-auto h-[var(--nav-row)] w-10 justify-center" : "h-[var(--nav-row)] px-3";
  const content = (highlighted: boolean) => (
    <>
      <Icon
        className={cn(
          "relative h-[1.125rem] w-[1.125rem] shrink-0 transition-colors duration-normal ease-out",
          highlighted ? "text-primary" : "text-fg-muted group-hover:text-fg",
        )}
        strokeWidth={1.75}
        aria-hidden
      />
      {!collapsed && <span className="relative flex-1 truncate text-sm">{item.label}</span>}
    </>
  );

  if (item.kind === "logout") {
    return (
      <WithTooltip show={collapsed} label={item.label}>
        <button type="button" onClick={onLogout} className={cn(itemBase, size, idle)}>
          {content(false)}
          {collapsed && <span className="sr-only">{item.label}</span>}
        </button>
      </WithTooltip>
    );
  }

  const children = item.children ?? [];

  // Plain link, or an expandable item shown as a link to its first page when collapsed.
  if (children.length === 0 || collapsed) {
    const highlighted = (activeHref === item.to && children.length === 0) || (collapsed && parentActive);
    return (
      <WithTooltip show={collapsed} label={item.label}>
        <Link
          to={item.to}
          onClick={follow(item.to)}
          aria-current={highlighted ? "page" : undefined}
          aria-label={collapsed ? item.label : undefined}
          className={cn(itemBase, size, highlighted ? current : idle)}
        >
          {highlighted && <ActiveIndicator group={indicatorId} bar="edge" />}
          {content(highlighted)}
          {badge && !collapsed && <Count value={badge} />}
          {badge && collapsed && <span aria-hidden className="absolute right-1.5 top-1.5 h-2 w-2 rounded-pill bg-primary ring-2 ring-surface" />}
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
        className={cn(itemBase, size, parentActive || open ? cn(current, "hover:bg-surface-muted") : idle)}
      >
        {/* A closed section holding the current page keeps the marker. */}
        {parentActive && !open && <ActiveIndicator group={indicatorId} bar="edge" />}
        {content(parentActive)}
        {badge && <Count value={badge} />}
        <ChevronDown
          className={cn("relative -mr-1 h-3.5 w-3.5 shrink-0 text-fg-muted transition-transform duration-slow ease-out", open && "rotate-180")}
          aria-hidden
        />
      </button>
      {/* Height eases open and shut (grid rows 0fr ↔ 1fr), so what's below glides with it. */}
      <div
        onTransitionEnd={(e) => {
          if (!open || e.target !== e.currentTarget || e.propertyName !== "grid-template-rows") return;
          setSettled(true);
          onOpened(e.currentTarget.parentElement!);
        }}
        className={cn(
          "grid grid-cols-[minmax(0,1fr)] transition-[grid-template-rows,opacity,visibility] duration-slow ease-out motion-reduce:transition-none",
          open ? "visible grid-rows-[1fr] opacity-100" : "invisible grid-rows-[0fr] opacity-0",
        )}
      >
        <div className={cn("min-h-0", settled ? "overflow-visible" : "overflow-hidden")}>
          <ul id={panelId} className="my-1 ml-[1.3125rem] space-y-px border-l border-border pl-3">
            {children.map((child) => {
              const active = activeHref === child.to;
              return (
                <li key={child.to}>
                  <Link
                    to={child.to}
                    onClick={follow(child.to)}
                    aria-current={active ? "page" : undefined}
                    className={cn(itemBase, "h-[var(--nav-sub-row)] px-3 text-body", active ? current : "text-fg-muted hover:bg-surface-muted hover:text-fg")}
                  >
                    {active && open && <ActiveIndicator group={indicatorId} bar="guide" />}
                    <span className="relative flex-1 truncate transition-transform duration-normal ease-out group-hover:translate-x-0.5">
                      {child.label}
                    </span>
                    {/* The overview shares its parent's path, and its count is already on the parent. */}
                    {child.to !== item.to && badges[child.to] && <Count value={badges[child.to]} unread />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </>
  );
}
