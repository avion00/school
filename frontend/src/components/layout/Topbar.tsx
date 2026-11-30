import type { ReactNode } from "react";
import { Bell, ChevronDown, CircleHelp, Mail, Menu, PanelLeftClose, PanelLeftOpen, Sparkles } from "lucide-react";

import { LiveDot } from "@/components/live/Live";
import { SearchBar } from "@/components/layout/SearchBar";
import { UserMenu, type UserMenuLink, type UserSummary } from "@/components/layout/UserMenu";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Divider } from "@/components/ui/Divider";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/lib/utils";

export interface TopbarProps {
  user: UserSummary;
  userLinks: UserMenuLink[];
  onLogout: () => void;
  onSearch: (query: string) => void;
  searchPlaceholder?: string;
  onOpenMessages: () => void;
  /** False when messaging isn't part of the school's plan. */
  showMessages?: boolean;
  /** Server mode: the plain bell. Ignored when `notifications` is given. */
  onOpenNotifications?: () => void;
  unreadNotifications?: number;
  /** The notification bell with its dropdown. */
  notifications?: ReactNode;
  /** The search field opens the search palette instead of submitting. */
  onOpenSearch?: () => void;
  /** Shows the "?" help button. */
  onOpenHelp?: () => void;
  /** A dot on the help button: there is something new. */
  helpBadge?: boolean;
  /** Opens the mobile nav drawer (button shown below md). */
  onOpenNav: () => void;
  /** Desktop collapse toggle (shown at xl, where the sidebar can be expanded). */
  sidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  /** Extra controls before the icon buttons (e.g. the school switcher). */
  extra?: ReactNode;
  /** Shows the "✨ Ask AI" button next to search (opens the assistant panel). */
  onOpenAi?: () => void;
  className?: string;
}

/** Top bar: search, messages, notifications and the account menu. */
export function Topbar({
  user,
  userLinks,
  onLogout,
  onSearch,
  searchPlaceholder,
  onOpenMessages,
  showMessages = true,
  onOpenNotifications,
  unreadNotifications = 0,
  notifications,
  onOpenSearch,
  onOpenHelp,
  helpBadge,
  onOpenNav,
  sidebarCollapsed,
  onToggleSidebar,
  extra,
  onOpenAi,
  className,
}: TopbarProps) {
  return (
    <header className={cn("flex h-topbar shrink-0 items-center gap-3 px-4 md:px-6", className)}>
      <IconButton icon={Menu} label="Open navigation" variant="surface" className="md:hidden" onClick={onOpenNav} />
      {onToggleSidebar && (
        <IconButton
          icon={sidebarCollapsed ? PanelLeftOpen : PanelLeftClose}
          label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          variant="ghost"
          size="sm"
          className="hidden xl:inline-flex"
          onClick={onToggleSidebar}
        />
      )}

      <SearchBar placeholder={searchPlaceholder} onSearch={onSearch} onOpen={onOpenSearch} className="min-w-0 max-w-xl flex-1" />

      {onOpenAi && (
        <Button variant="ai" shape="pill" size="lg" onClick={onOpenAi} className="relative shrink-0 max-sm:w-11 max-sm:px-0" aria-label="Ask AI">
          <Sparkles aria-hidden />
          <span className="max-sm:sr-only">Ask AI</span>
          <LiveDot size="sm" className="absolute right-1 top-0.5 ring-2 ring-surface rounded-pill" pulse={false} />
        </Button>
      )}

      <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
        {extra}
        {showMessages && <IconButton icon={Mail} label="Messages" variant="surface" className="hidden sm:inline-flex" onClick={onOpenMessages} />}
        {onOpenHelp && (
          <span className="relative inline-flex">
            <IconButton icon={CircleHelp} label={helpBadge ? "Help. Something new" : "Help"} variant="surface" aria-haspopup="dialog" onClick={onOpenHelp} />
            {helpBadge && <span aria-hidden className="pointer-events-none absolute right-0 top-0 h-3 w-3 rounded-pill bg-primary ring-2 ring-surface" />}
          </span>
        )}
        {notifications ?? <IconButton icon={Bell} label="Notifications" variant="surface" badge={unreadNotifications} onClick={onOpenNotifications} />}
        <Divider orientation="vertical" className="mx-1 hidden h-8 self-center sm:block" />
        <UserMenu user={user} links={userLinks} onLogout={onLogout}>
          <button
            type="button"
            aria-label={`Account menu for ${user.name}`}
            className={cn(
              "flex items-center gap-3 rounded-pill p-1 pr-2 text-left transition-colors duration-fast ease-out hover:bg-surface",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
            )}
          >
            <PersonAvatar name={user.name} src={user.photoUrl} size="lg" />
            <span className="hidden min-w-0 lg:block">
              <span className="block max-w-[11rem] truncate text-sm font-semibold text-fg">{user.name}</span>
              <span className="block max-w-[11rem] truncate text-xs text-fg-muted">{user.email || user.role}</span>
            </span>
            <ChevronDown className="hidden h-4 w-4 text-fg lg:block" aria-hidden />
          </button>
        </UserMenu>
      </div>
    </header>
  );
}
