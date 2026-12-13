/** The student app's phone frame: a compact top bar and the bottom tab bar. */
import { useId } from "react";
import { motion } from "framer-motion";
import { GraduationCap, Search } from "lucide-react";
import { Link, NavLink, useLocation } from "react-router-dom";

import { NotificationBell } from "@/components/notifications/NotificationBell";
import { PersonAvatar } from "@/components/ui/avatar";
import type { StudentTab } from "@/config/studentApp";
import { useT } from "@/hooks/useT";
import { indicatorSpring } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { USE_MOCKS } from "@/services/source";

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";

/** The tab that owns a path: its own address, `activeOn`, else the longest matching prefix. */
function activeTab(tabs: StudentTab[], pathname: string): StudentTab | null {
  const own = tabs.find((t) => t.activeOn?.test(pathname));
  if (own) return own;
  return [...tabs].sort((a, b) => b.to.length - a.to.length).find((t) => pathname === t.to || (t.to !== "/student" && pathname.startsWith(`${t.to}/`))) ?? null;
}

/**
 * Five big tabs with labels. The active one gets a filled icon, its label in
 * the brand colour and a pill that slides over from the previous tab.
 * Sits above the phone's home indicator (safe-area padding).
 */
export function StudentTabBar({ tabs, badges }: { tabs: StudentTab[]; /** Small counts on tabs ("/student/homework" → due today). */ badges?: Record<string, number> }) {
  const { pathname } = useLocation();
  const t = useT();
  const pill = useId();
  const active = activeTab(tabs, pathname);
  return (
    <nav aria-label="Student app" className="border-t border-border/70 bg-surface/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_12px_hsl(var(--color-fg)/0.04)] backdrop-blur">
      <ul className="mx-auto grid max-w-xl" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map((tab) => {
          const on = tab === active;
          const Icon = tab.icon;
          const count = badges?.[tab.to] ?? 0;
          return (
            <li key={tab.to}>
              <NavLink
                to={tab.to}
                aria-current={on ? "page" : undefined}
                className={cn("relative flex min-h-[3.75rem] flex-col items-center justify-center gap-1 px-1 py-1.5 text-2xs font-medium", focusRing)}
              >
                <span className="relative grid h-8 w-14 place-items-center">
                  {on && <motion.span layoutId={pill} aria-hidden className="absolute inset-0 rounded-pill bg-primary/12" transition={indicatorSpring} />}
                  <Icon aria-hidden className={cn("relative h-5 w-5 transition-colors duration-fast", on ? "fill-primary/20 text-primary" : "text-fg-muted")} strokeWidth={on ? 2.25 : 2} />
                  {count > 0 && (
                    <span className="absolute right-2 top-0 grid h-4 min-w-4 place-items-center rounded-pill bg-danger px-1 text-2xs font-semibold leading-none text-primary-foreground ring-2 ring-surface">
                      {count > 9 ? "9+" : count}
                      <span className="sr-only"> due today</span>
                    </span>
                  )}
                </span>
                <span className={cn("max-w-full truncate leading-none", on ? "font-semibold text-primary" : "text-fg-muted")}>{t(tab.labelKey) === tab.labelKey ? tab.label : t(tab.labelKey)}</span>
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Phones and tablets: the school's logo and name, the bell and the student's photo (→ My ID). */
export function StudentTopBar({ school, logo, name, photoUrl }: { school: string; logo: string | null; name: string; photoUrl: string | null }) {
  return (
    <header className="flex h-16 shrink-0 items-center gap-3 px-4 pt-[env(safe-area-inset-top)]">
      <Link to="/student" className={cn("flex min-w-0 items-center gap-2.5 rounded-control", focusRing)}>
        {logo ? (
          <img src={logo} alt="" className="h-9 w-9 shrink-0 rounded-tile object-contain" />
        ) : (
          <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-tile bg-primary text-primary-foreground">
            <GraduationCap className="h-5 w-5" />
          </span>
        )}
        <span className="truncate text-sm font-semibold text-fg">{school}</span>
      </Link>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <Link to="/student/search" aria-label="Search" className={cn("grid h-11 w-11 place-items-center rounded-pill text-fg-muted hover:bg-muted hover:text-fg", focusRing)}>
          <Search className="h-5 w-5" />
        </Link>
        {USE_MOCKS && <NotificationBell />}
        <Link to="/student/profile" aria-label={`My ID and profile: ${name}`} className={cn("rounded-pill", focusRing)}>
          <PersonAvatar name={name} src={photoUrl} size="lg" />
        </Link>
      </div>
    </header>
  );
}
