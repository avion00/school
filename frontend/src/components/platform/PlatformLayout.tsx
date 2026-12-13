/** The platform console's frame: the app shell with the platform navigation and a "Platform" badge. */
import { Suspense, useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { Bell, Building2, KeyRound, ShieldCheck, UserRound } from "lucide-react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";

import { ErrorBoundary } from "@/components/ErrorBoundary";
import { PageLoading } from "@/components/PageLoading";
import { AppShell } from "@/components/layout/AppShell";
import { PageEntrance } from "@/components/layout/PageEntrance";
import { Sidebar, SidebarUser } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { UserMenu, type UserSummary } from "@/components/layout/UserMenu";
import { PlatformSearch } from "@/components/platform/PlatformSearch";
import { Dropdown } from "@/components/ui/Dropdown";
import { IconButton } from "@/components/ui/icon-button";
import { StatusChip } from "@/components/ui/StatusChip";
import { PLATFORM_PEOPLE_GROUP, platformSidebar } from "@/config/platformSidebar";
import { usePlatformCan } from "@/components/platform/usePlatformCan";
import { useBreakpoint } from "@/hooks/useMediaQuery";
import { useAuth } from "@/lib/auth";
import { activeHref } from "@/lib/navigation";
import { preloadWhenIdle } from "@/lib/routePreload";
import { platformState, platformVersion, subscribePlatform, updatePlatform } from "@/services/platform/platformStore";
import { useBrowserTab } from "@/hooks/useBrowserTab";
import { useProduct } from "@/hooks/useProduct";
import { endSupport } from "@/services/platform/supportService";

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
  const location = useLocation();
  const { pathname } = location;
  const navigate = useNavigate();
  const isXl = useBreakpoint("xl");
  const [userCollapsed, setUserCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  useEffect(() => setDrawerOpen(false), [pathname]);
  // Back from a school (the banner's button): its session ends now that the console is drawn.
  const ending = (location.state as { endSupport?: string } | null)?.endSupport;
  useEffect(() => {
    if (!ending) return;
    try {
      endSupport(ending);
    } catch {
      // Already ended or expired.
    }
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
  }, [ending, location.pathname, location.search, navigate]);
  useEffect(() => preloadWhenIdle(platformSidebar.flatMap((g) => g.items.map((i) => i.to))), []);
  useLayoutEffect(() => {
    document.getElementById("main-content")?.scrollTo(0, 0);
  }, [pathname]);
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
  const superAdmin = usePlatformCan("platform.schools.manage");
  const summary: UserSummary = { name: user?.full_name ?? "Platform", email: user?.email ?? "", role: user?.roles[0], school: "Platform console" };
  const onLogout = () => {
    void logout().then(() => navigate("/login", { replace: true }));
  };
  const links = [
    { to: "/platform", label: "Platform dashboard", icon: UserRound },
    { to: "/platform/account", label: "Password & Security", icon: KeyRound },
  ];
  const product = useProduct();
  useBrowserTab(`${product.productName} · Platform console`, product.favicon);
  const brand = { name: product.productName, tagline: "Platform console", mark: ShieldCheck, logo: product.logo };
  const groups = superAdmin ? platformSidebar : platformSidebar.filter((g) => g.label !== PLATFORM_PEOPLE_GROUP);
  const sidebarProps = { brand, groups, activeHref: activeHref(pathname, groups), onLogout };
  const userCard = (side: "top" | "right") => (
    <UserMenu user={summary} links={links} onLogout={onLogout} side={side} align="start">
      <SidebarUser name={summary.name} role={summary.role} compact={collapsed && side === "right"} />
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
            <PageEntrance key={pathname}>
              <Outlet />
            </PageEntrance>
          </Suspense>
        </ErrorBoundary>
      </div>
    </AppShell>
  );
}
