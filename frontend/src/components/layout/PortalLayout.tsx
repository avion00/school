import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useAIEnabled } from "@/hooks/useAI";
import { CircleHelp, CircleUser, Download, History, KeyRound, Settings, SlidersHorizontal, Users, GraduationCap } from "lucide-react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { RouteGuard } from "@/components/access/RequirePermission";
import { PlanGuard } from "@/components/tenancy/PlanGuard";
import { SupportBanner, TenantBadge, TrialNotice } from "@/components/tenancy/TenantNotices";
import { usePlanFilter } from "@/hooks/useTenant";
import { TwoStepHost } from "@/components/access/TwoStepHost";
import { CredentialHost } from "@/components/auth/CredentialHost";
import { usePermissions, useSession } from "@/components/access/useAccess";
import { ViewAsBanner } from "@/components/access/ViewAsBanner";
import { MaintenanceBanner, MaintenanceScreen } from "@/components/Maintenance";
import { PlatformNotices } from "@/components/platform/PlatformNotices";
import { useSetting } from "@/hooks/settings/useSettings";
import { useFormatVersion } from "@/hooks/useFormat";
import { useMaintenance } from "@/hooks/useMaintenance";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { PageLoading } from "@/components/PageLoading";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { NotificationEffects } from "@/components/notifications/NotificationEffects";
import { useShellTools } from "@/components/layout/ShellTools";
import { OfflineBanner } from "@/components/system/OfflineBanner";
import { pageName } from "@/config/pageNames";
import { rememberRoute } from "@/services/recentRoutes";
import { expiredSession, subscribeExpiry } from "@/services/sessionExpiry";
import { SchoolSwitcher } from "@/components/SchoolSwitcher";
import { AppShell } from "@/components/layout/AppShell";
import { PageEntrance } from "@/components/layout/PageEntrance";
import { PromoCard } from "@/components/layout/PromoCard";
import { Sidebar, SidebarUser, type SidebarBrand } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { AIAssistantPanel } from "@/components/ai/AIAssistantPanel";
import { ASSISTANT_PROMPTS } from "@/config/ai";
import type { AIChatMessage } from "@/types/ai";
import { UserMenu, type UserMenuLink, type UserSummary } from "@/components/layout/UserMenu";
import type { NavGroup } from "@/config/sidebarConfig";
import { useUnreadCount } from "@/api/notifications";
import { useInboxUnread } from "@/hooks/communication/useInboxUnread";
import { useNavBadges } from "@/hooks/dashboard/useDashboard";
import { useBreakpoint } from "@/hooks/useMediaQuery";
import { useAuth, type User } from "@/lib/auth";
import { messagesService } from "@/lib/messagesService";
import { activeHref, filterNav } from "@/lib/navigation";
import { preloadWhenIdle } from "@/lib/routePreload";
import { realtimeService } from "@/lib/realtimeService";
import { MOCK_AUTH, USE_MOCKS } from "@/services/source";
import { useBranding } from "@/hooks/useBranding";
import type { Branding } from "@/services/branding";

export type Portal = "admin" | "teacher" | "student" | "parent";

// Development only: lets the dev panel make a page fail (left out of production builds).
const ThrowOnDemand = import.meta.env.DEV ? lazy(() => import("@/components/dev/ThrowOnDemand").then((m) => ({ default: m.ThrowOnDemand }))) : null;

/** The account menu on demo data: your own Settings sections. */
const ACCOUNT_LINKS: UserMenuLink[] = [
  { to: "/settings/profile", label: "My Profile", icon: CircleUser },
  { to: "/settings/security", label: "Password & Security", icon: KeyRound },
  { to: "/settings/preferences", label: "My Preferences", icon: SlidersHorizontal },
  { to: "/activity", label: "My Activity", icon: History },
];

const PORTAL: Record<Portal, { label: string; messages: string; links: UserMenuLink[] }> = {
  admin: {
    label: "Administrator",
    messages: "/messages/chats",
    links: [
      { to: "/settings/my-profile", label: "My profile", icon: CircleUser },
      { to: "/settings", label: "Settings", icon: Settings },
      { to: "/help", label: "Help", icon: CircleHelp },
    ],
  },
  teacher: {
    label: "Teacher",
    messages: "/teacher/messages",
    links: [
      { to: "/teacher/account", label: "My account", icon: CircleUser },
      { to: "/teacher/help", label: "Help", icon: CircleHelp },
    ],
  },
  student: {
    label: "Student",
    messages: "/student/messages",
    links: [
      { to: "/student/account", label: "My account", icon: CircleUser },
      { to: "/student/help", label: "Help center", icon: CircleHelp },
    ],
  },
  parent: {
    label: "Parent",
    messages: "/parent/messages",
    links: [
      { to: "/parent/account", label: "My account", icon: CircleUser },
      { to: "/parent/help", label: "Help center", icon: CircleHelp },
    ],
  },
};

/**
 * Sub-routes of these sections share one persistent inner layout; keying the
 * page transition on the full path would replay it on every inner click.
 */
const SHARED_SHELL_SECTIONS = ["/settings", "/users/roles", "/messages", "/teacher/messages", "/student/messages", "/parent/messages"];
const transitionKeyFor = (pathname: string) =>
  SHARED_SHELL_SECTIONS.find((s) => pathname === s || pathname.startsWith(`${s}/`)) ?? pathname;

const COLLAPSE_KEY = "sidebar-collapsed";

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}

function summarize(user: User | null, portal: Portal): UserSummary {
  const role =
    user?.roles[0] ?? (user?.is_platform_admin ? "Platform Admin" : user?.is_superuser ? "Administrator" : PORTAL[portal].label);
  return { name: user?.full_name || user?.email || "Signed in", email: user?.email ?? "", role };
}

/** On demo data the brand is School Profile's; with a server, the signed-in school's name. */
function brandFor(user: User | null, school: Branding): SidebarBrand {
  const server = USE_MOCKS ? null : (user?.schools.find((s) => s.id === user.active_school)?.name ?? user?.organization?.name);
  return { name: server ?? school.name, tagline: school.tagline, mark: GraduationCap, logo: school.logo };
}

/**
 * The signed-in app frame for every role: filters the nav by permission,
 * tracks the active item, wires search / messages / notifications / account,
 * keeps the chat connection alive, and renders the routed page.
 */
/** The AI service (and the data it reads) loads only when someone asks. */
const askAi = (messages: AIChatMessage[]) => import("@/services/aiService").then((m) => m.aiService.chat(messages));

export interface PortalLayoutProps {
  nav: NavGroup[];
  portal: Portal;
  /**
   * Phone and tablet frame (student app): below lg the sidebar gives way to
   * this top bar and a bottom tab bar. Omit for the usual drawer layout.
   */
  mobile?: { topbar: ReactNode; tabBar: ReactNode };
  /** The account menu's links (defaults per portal). */
  accountLinks?: UserMenuLink[];
  /** Where the messages button goes; null hides it. */
  messagesPath?: string | null;
  /** The portal's own search page (student app): search opens it instead of the staff command palette. */
  searchPath?: string;
  /** The search box's hint (defaults to the staff one). */
  searchPlaceholder?: string;
}

export function PortalLayout({ nav, portal, mobile, accountLinks: linksOverride, messagesPath, searchPath, searchPlaceholder }: PortalLayoutProps) {
  const { user, logout, hasPermission } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const unread = useUnreadCount(!USE_MOCKS).data ?? 0;
  const navBadges = useNavBadges(portal === "admin").data;
  const inboxUnread = useInboxUnread(portal === "admin").data ?? 0;
  const badges = useMemo(() => (inboxUnread ? { ...navBadges, "/communication": String(inboxUnread), "/communication/inbox": String(inboxUnread) } : navBadges), [navBadges, inboxUnread]);

  // Messaging: load this user's chats and keep a live connection while signed in.
  useEffect(() => {
    // Live messaging is the server's; demo sign-in has none.
    if (!user || MOCK_AUTH) return;
    messagesService.init(user);
    realtimeService.connect();
    return () => realtimeService.disconnect();
  }, [user]);

  const isXl = useBreakpoint("xl");
  const isLg = useBreakpoint("lg");
  const compactFrame = !!mobile && !isLg;
  const [userCollapsed, setUserCollapsed] = useState(readCollapsed);
  const collapsed = !isXl || userCollapsed;
  const toggleCollapsed = () =>
    setUserCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      } catch {
        /* preference just isn't remembered */
      }
      return !c;
    });

  // The dev panel switched the acting user: start where that person would.
  useEffect(() => {
    const goHome = () => navigate("/");
    window.addEventListener("app:go-home", goHome);
    return () => window.removeEventListener("app:go-home", goHome);
  }, [navigate]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  useEffect(() => setDrawerOpen(false), [pathname]);
  const tools = useShellTools(pathname);
  // Signed out by the (demo) server: sign in again, then come back here.
  const expired = useSyncExternalStore(subscribeExpiry, expiredSession);

  // The staff nav follows the access model; the portals keep the server's codes.
  const { canOpen } = usePermissions();
  const session = useSession();
  // Remembered for the 404 page and search.
  useEffect(() => {
    const name = pageName(pathname);
    if (name) rememberRoute(session.user.id, { path: pathname, name });
  }, [pathname, session.user.id]);
  // The school's plan first, then the person's access.
  const inPlan = usePlanFilter();
  const groups = filterNav(nav, hasPermission, (to) => inPlan(to) && (portal !== "admin" || canOpen(to)));
  const active = activeHref(pathname, groups);
  // Fetch the pages in this person's menu while nothing else is happening.
  const menuPaths = groups.flatMap((g) => g.items.flatMap((i) => [i.to, ...(i.children ?? []).map((c) => c.to)])).join(" ");
  useEffect(() => preloadWhenIdle(menuPaths.split(" ")), [menuPaths]);
  // A new page starts at the top (the old one stays up until this one is ready).
  const pageKey = transitionKeyFor(pathname);
  useLayoutEffect(() => {
    document.getElementById("main-content")?.scrollTo(0, 0);
  }, [pageKey]);
  const base = session.override
    ? { name: session.user.name, email: "", role: session.roles.find((r) => r.id === session.user.roles[0]?.roleId)?.name ?? "" }
    : summarize(user, portal);
  // The name and photo saved in My Profile show in the account menu.
  const fullName = useSetting("profile.fullName");
  const photo = useSetting("profile.photo");
  const school = useBranding();
  // Demo data: the account menu names the role and the school.
  const roleName = session.roles.find((r) => r.id === session.user.roles[0]?.roleId)?.name;
  const summary: UserSummary = USE_MOCKS ? { ...base, name: fullName || base.name, photoUrl: photo, role: roleName ?? base.role, school: school.name } : base;
  const brand = brandFor(user, school);
  const onLogout = () => void logout();
  const accountLinks = linksOverride ?? (USE_MOCKS ? ACCOUNT_LINKS : PORTAL[portal].links);
  const messages = messagesPath === undefined ? PORTAL[portal].messages : messagesPath;
  const maintenance = useMaintenance();
  const formats = useFormatVersion();

  // The assistant answers from school-wide figures.
  const aiAssistant = useAIEnabled("assistant");
  const assistant = portal === "admin" && canOpen("/reports") && inPlan("/reports") && aiAssistant;

  const promo =
    portal === "admin" ? (
      <PromoCard
        icon={Users}
        title="Parent App"
        description="Share with parents"
        action={{
          label: "Download",
          icon: Download,
          onClick: () => toast.info("The parent mobile app is coming soon. Parents can already sign in to the web portal."),
        }}
      />
    ) : null;

  const userCard = (side: "top" | "right") => (
    <UserMenu user={summary} links={accountLinks} onLogout={onLogout} side={side} align="start">
      <SidebarUser name={summary.name} role={summary.role} photoUrl={summary.photoUrl} compact={collapsed && side === "right"} />
    </UserMenu>
  );

  const sidebarProps = { brand, groups, activeHref: active, badges, onLogout, promo };

  if (maintenance.blocked) return <MaintenanceScreen onLogout={onLogout} />;
  if (USE_MOCKS && expired) return <Navigate to="/session-expired" replace />;

  return (
    <AppShell
      collapsed={collapsed}
      drawerOpen={drawerOpen}
      onDrawerOpenChange={setDrawerOpen}
      railFrom={mobile ? "lg" : "md"}
      bottomBar={mobile?.tabBar}
      sidebar={<Sidebar {...sidebarProps} collapsed={collapsed} footer={userCard("right")} />}
      drawerSidebar={<Sidebar {...sidebarProps} footer={userCard("top")} onNavigate={() => setDrawerOpen(false)} />}
      topbar={
        compactFrame ? (
          mobile.topbar
        ) : (
        <Topbar
          user={summary}
          userLinks={accountLinks}
          onLogout={onLogout}
          onSearch={(q) => navigate(`${searchPath ?? "/search"}?q=${encodeURIComponent(q)}`)}
          searchPlaceholder={searchPlaceholder}
          onOpenMessages={() => messages && navigate(messages)}
          showMessages={!!messages && inPlan(messages)}
          onOpenNotifications={() => navigate("/notifications")}
          unreadNotifications={unread}
          notifications={USE_MOCKS ? <NotificationBell /> : undefined}
          onOpenSearch={searchPath ? () => navigate(searchPath) : USE_MOCKS ? () => tools.openSearch() : undefined}
          onOpenHelp={USE_MOCKS ? () => tools.openHelp() : undefined}
          helpBadge={tools.hasNews}
          onOpenNav={() => setDrawerOpen(true)}
          sidebarCollapsed={userCollapsed}
          onToggleSidebar={toggleCollapsed}
          extra={
            <>
              <TenantBadge />
              <SchoolSwitcher />
            </>
          }
          onOpenAi={assistant ? () => setAiOpen(true) : undefined}
        />
        )
      }
    >
      <TwoStepHost />
      {USE_MOCKS && <CredentialHost />}
      {USE_MOCKS && <NotificationEffects />}
      {USE_MOCKS && tools.panels}
      <SupportBanner />
      <TrialNotice />
      <ViewAsBanner />
      <MaintenanceBanner />
      {USE_MOCKS && <PlatformNotices onLogout={onLogout} />}
      <OfflineBanner />
      {assistant && (
        <AIAssistantPanel open={aiOpen} onOpenChange={setAiOpen} onSend={askAi} suggestions={ASSISTANT_PROMPTS} />
      )}
      <div className="mx-auto w-full max-w-[100rem] px-4 pb-10 pt-2 md:px-6 print:p-0">
        {/* A crashing page is contained here (the sidebar keeps working). */}
        <ErrorBoundary resetKey={pathname}>
          {/* Above the keyed page: while the next page's code downloads, the current one stays. */}
          <Suspense fallback={<PageLoading />}>
            <PageEntrance key={pageKey}>
              {ThrowOnDemand && (
                <Suspense fallback={null}>
                  <ThrowOnDemand />
                </Suspense>
              )}
              {/* New date or number formats redraw the page. Settings pages follow them live and keep their drafts. */}
              <div key={pathname.startsWith("/settings") ? "settings" : formats}>
                <PlanGuard>
                  {portal === "admin" ? (
                    <RouteGuard>
                      <Outlet />
                    </RouteGuard>
                  ) : (
                    <Outlet />
                  )}
                </PlanGuard>
              </div>
            </PageEntrance>
          </Suspense>
        </ErrorBoundary>
      </div>
    </AppShell>
  );
}
