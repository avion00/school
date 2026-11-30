/** The platform console's frame: the app shell with the platform navigation and a "Platform" badge. */
import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { Bell, Building2, ChevronDown, KeyRound, ShieldCheck, UserRound } from "lucide-react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";

import { ErrorBoundary } from "@/components/ErrorBoundary";
import { PageLoading } from "@/components/PageLoading";
import { AppShell } from "@/components/layout/AppShell";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { UserMenu, type UserSummary } from "@/components/layout/UserMenu";
import { PlatformSearch } from "@/components/platform/PlatformSearch";
import { PersonAvatar } from "@/components/ui/avatar";
import { Dropdown } from "@/components/ui/Dropdown";
import { IconButton } from "@/components/ui/icon-button";
import { StatusChip } from "@/components/ui/StatusChip";
import { platformSidebar } from "@/config/platformSidebar";
import { useBreakpoint } from "@/hooks/useMediaQuery";
import { useAuth } from "@/lib/auth";
import { activeHref } from "@/lib/navigation";
import { platformState, platformVersion, subscribePlatform, updatePlatform } from "@/services/platform/platformStore";

function PlatformBell() {
  useSyncExternalStore(subscribePlatform, platformVersion, platformVersion);
  const navigate = useNavigate();
  const list = platformState().notifications.slice(0, 8);
  const unread = list.filter((n) => !n.read).length;
  const open = (id: string) => {
    const found = list.find((n) => n.id === id);
    updatePlatform((s) => ({ notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) }));
    if (found?.schoolId) navigate(`/platform/schools/${found.schoolId}`);
  };
  return (
    <Dropdown
      label="Platform notifications"
      onSelect={open}
      items={list.length ? list.map((n) => ({ value: n.id, label: `${n.title} · ${n.detail}` })) : [{ value: "none", label: "Nothing new" }]}
      trigger={<IconButton icon={Bell} label="Platform notifications" variant="surface" badge={unread} />}
    />
  );
}

export function PlatformLayout() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const isXl = useBreakpoint("xl");
  const [userCollapsed, setUserCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  useEffect(() => setDrawerOpen(false), [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const collapsed = !isXl || userCollapsed;
  const summary: UserSummary = { name: user?.full_name ?? "Platform", email: user?.email ?? "", role: user?.roles[0], school: "Platform console" };
  const onLogout = () => {
    void logout().then(() => navigate("/login", { replace: true }));
  };
  const links = [
    { to: "/platform", label: "Platform dashboard", icon: UserRound },
    { to: "/platform/account", label: "Password & Security", icon: KeyRound },
  ];
  const brand = { name: platformState().settings.productName, tagline: "Platform console", mark: ShieldCheck, logo: platformState().settings.logo };
  const sidebarProps = { brand, groups: platformSidebar, activeHref: activeHref(pathname, platformSidebar), onLogout };
  const userCard = (side: "top" | "right") => (
    <UserMenu user={summary} links={links} onLogout={onLogout} side={side} align="start">
      <button type="button" aria-label={`Account menu for ${summary.name}`} className="flex w-full items-center gap-3 rounded-tile p-2 text-left hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
        <PersonAvatar name={summary.name} size="md" />
        {!(collapsed && side === "right") && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-semibold text-fg">{summary.name}</span>
              <span className="block truncate text-xs text-fg-muted">{summary.role}</span>
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden />
          </>
        )}
      </button>
    </UserMenu>
  );

  return (
    <AppShell
      collapsed={collapsed}
      drawerOpen={drawerOpen}
      onDrawerOpenChange={setDrawerOpen}
      sidebar={<Sidebar {...sidebarProps} collapsed={collapsed} footer={userCard("right")} />}
      drawerSidebar={<Sidebar {...sidebarProps} footer={userCard("top")} onNavigate={() => setDrawerOpen(false)} />}
      topbar={
        <Topbar
          user={summary}
          userLinks={links}
          onLogout={onLogout}
          onSearch={() => setSearching(true)}
          onOpenSearch={() => setSearching(true)}
          searchPlaceholder="Search schools…"
          onOpenMessages={() => {}}
          showMessages={false}
          notifications={<PlatformBell />}
          onOpenNav={() => setDrawerOpen(true)}
          sidebarCollapsed={userCollapsed}
          onToggleSidebar={() => setUserCollapsed((c) => !c)}
          extra={
            <StatusChip tone="brand" size="md">
              <Building2 aria-hidden className="mr-1 inline h-3.5 w-3.5" />
              Platform
            </StatusChip>
          }
        />
      }
    >
      <PlatformSearch open={searching} onOpenChange={setSearching} />
      <div className="mx-auto w-full max-w-[100rem] px-4 pb-10 pt-2 md:px-6">
        <ErrorBoundary resetKey={pathname}>
          <Suspense fallback={<PageLoading />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </div>
    </AppShell>
  );
}
