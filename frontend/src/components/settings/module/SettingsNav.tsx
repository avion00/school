import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { ArrowUpRight, ChevronsUpDown, Settings, type LucideIcon } from "lucide-react";
import { Link, useLocation } from "react-router-dom";

import { Drawer } from "@/components/ui/drawer";
import { SlidingHighlight } from "@/components/ui/SlidingHighlight";
import { useInstantPick } from "@/hooks/useInstantPick";
import { GROUP_LABEL } from "@/lib/settings/sections";
import { cn } from "@/lib/utils";

import { SettingsSearch } from "./SettingsSearch";

export interface SettingsNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  group: string;
  to: string;
  /** A page outside Settings (activity, audit log). */
  external?: boolean;
}

const LABEL = "Settings sections";

/** The grouped list of sections. The highlight glides to the one that was picked. */
function NavList({ items, active, onPick, onIntent }: { items: SettingsNavItem[]; active: string; onPick?: () => void; onIntent?: (id: string) => void }) {
  const indicator = useId();
  const headingId = useId();
  const [shown, pick] = useInstantPick(active);
  const scroller = useRef<HTMLDivElement>(null);
  const groups = [...new Set(items.map((i) => i.group))];

  // Keep the current section in view without moving the page itself.
  useEffect(() => {
    const box = scroller.current?.closest<HTMLElement>("[data-nav-scroll]");
    const current = scroller.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!box || !current) return;
    const outer = box.getBoundingClientRect();
    const inner = current.getBoundingClientRect();
    if (inner.top < outer.top + 16) box.scrollTop -= outer.top + 48 - inner.top;
    else if (inner.bottom > outer.bottom - 16) box.scrollTop += inner.bottom - outer.bottom + 48;
  }, [active]);

  const click = (id: string) => (e: MouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    pick(id);
    onPick?.();
  };

  return (
    <div ref={scroller} className="relative isolate space-y-[var(--nav-group-gap)]">
      {groups.map((group, g) => (
        <div key={group}>
          <p id={`${headingId}-${g}`} className="px-3 pb-1.5 text-2xs font-semibold uppercase tracking-wider text-fg-muted">
            {group}
          </p>
          <ul aria-labelledby={`${headingId}-${g}`} className="space-y-0.5">
            {items
              .filter((item) => item.group === group)
              .map((item) => {
                const on = item.id === shown;
                return (
                  <li key={item.id}>
                    <Link
                      to={item.to}
                      aria-current={on ? "page" : undefined}
                      onClick={click(item.id)}
                      onPointerEnter={() => onIntent?.(item.id)}
                      onFocus={() => onIntent?.(item.id)}
                      className={cn(
                        "group relative flex min-h-[var(--nav-row)] items-center gap-3 rounded-control py-1 pl-3 pr-2.5 text-sm transition-colors duration-slow",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                        on ? "font-semibold text-primary" : "font-medium text-fg hover:bg-surface-muted",
                      )}
                    >
                      {on && (
                        <SlidingHighlight group={indicator} className="-z-10 rounded-control bg-primary-soft">
                          <span className="absolute inset-y-2 left-0 w-[3px] rounded-pill bg-primary" />
                        </SlidingHighlight>
                      )}
                      <span
                        aria-hidden
                        className={cn(
                          "flex h-7 w-7 shrink-0 items-center justify-center rounded-control transition-colors duration-slow",
                          on ? "bg-primary text-primary-foreground shadow-sm" : "bg-surface-muted text-fg-muted group-hover:bg-surface group-hover:text-primary",
                        )}
                      >
                        <item.icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1 leading-snug">{item.label}</span>
                      {item.external && <ArrowUpRight aria-hidden className="h-3.5 w-3.5 shrink-0 text-fg-muted opacity-0 transition-opacity duration-fast group-hover:opacity-100 group-focus-visible:opacity-100" />}
                    </Link>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/**
 * Settings' own navigation: a tall panel with search beside the page on wide
 * screens, and one button that opens the same list as a sheet below `lg`.
 */
export function SettingsNav({
  items,
  active,
  onIntent,
  title = "Settings",
  subtitle,
  searchBox,
}: {
  items: SettingsNavItem[];
  active: string;
  onIntent?: (id: string) => void;
  /** The panel's heading (the platform console: "Platform Settings"). */
  title?: string;
  subtitle?: string;
  /** Replaces the school settings search. */
  searchBox?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const current = items.find((i) => i.id === active);
  const Icon = current?.icon ?? Settings;
  const { pathname, search } = useLocation();

  // A search result in the sheet also closes it.
  useEffect(() => setOpen(false), [pathname, search]);

  return (
    <div className="min-w-0 lg:sticky lg:top-4">
      <div className="hidden max-h-[calc(100dvh-var(--topbar-height)-2.5rem)] flex-col rounded-card border border-border/60 bg-surface shadow-card lg:flex">
        <div className="shrink-0 space-y-3 border-b border-border/60 p-4">
          <div className="flex items-center gap-3">
            <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-tile bg-primary-soft text-primary">
              <Settings className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-title font-semibold leading-tight tracking-tight text-fg">{title}</p>
              <p className="truncate text-xs text-fg-muted">{subtitle ?? (items.some((i) => i.group === GROUP_LABEL.school) ? "Your account and the school" : "Your account and preferences")}</p>
            </div>
          </div>
          {searchBox ?? <SettingsSearch />}
        </div>
        <nav aria-label={LABEL} data-nav-scroll className="nav-fade scrollbar-none min-h-0 flex-1 overflow-y-auto p-3">
          <NavList items={items} active={active} onIntent={onIntent} />
        </nav>
      </div>

      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="flex w-full items-center gap-3 rounded-card border border-border/60 bg-surface p-3 text-left shadow-card transition-colors duration-fast hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 lg:hidden"
      >
        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-tile bg-primary-soft text-primary">
          <Icon className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-2xs font-semibold uppercase tracking-wider text-fg-muted">{title}{current ? ` · ${current.group}` : ""}</span>
          <span className="block truncate text-sm font-semibold text-fg">{current?.label ?? "Choose a section"}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-primary">
          Change
          <ChevronsUpDown aria-hidden className="h-4 w-4" />
        </span>
      </button>
      <Drawer open={open} onOpenChange={setOpen} side="bottom" title={title}>
        <div className="space-y-4 p-4">
          {searchBox ?? <SettingsSearch />}
          <nav aria-label={LABEL}>
            <NavList items={items} active={active} onPick={() => setOpen(false)} onIntent={onIntent} />
          </nav>
        </div>
      </Drawer>
    </div>
  );
}
