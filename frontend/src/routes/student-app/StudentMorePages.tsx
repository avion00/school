/** Student app › More, Notifications, Settings, and pages still to come (Homework, Results). */
import { Bell, CircleHelp, IdCard, KeyRound, LogOut, SlidersHorizontal } from "lucide-react";
import { Link, useLocation } from "react-router-dom";

import { NotificationList } from "@/components/notifications/NotificationList";
import { StudentPageTitle } from "@/components/student/StudentBits";
import { SettingsLayout, type SettingsSection } from "@/components/layout/SettingsLayout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconTile } from "@/components/ui/IconTile";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { visibleTiles } from "@/config/studentApp";
import { useNotificationCounts, useNotificationList } from "@/hooks/notifications/useNotifications";
import { useStudentContext } from "@/hooks/student/useStudentApp";
import { useT } from "@/hooks/useT";
import { useUrlState } from "@/hooks/useUrlState";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { routeRequirement } from "@/lib/access/routes";
import { NotificationsSection } from "@/routes/settings/sections/NotificationsSection";
import { ForbiddenPage, NotFoundPage } from "@/routes/system/SystemRoutes";
import { PreferencesSection } from "@/routes/settings/sections/PreferencesSection";
import { SecuritySection } from "@/routes/settings/sections/SecuritySection";

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";

/** `/student/more`: big tiles for everything that isn't a tab. Junior mode shows fewer. */
export function StudentMorePage() {
  const ctx = useStudentContext();
  const t = useT();
  const tiles = visibleTiles(ctx.features, ctx.mode);
  const junior = ctx.mode === "junior";
  return (
    <div className="space-y-4">
      <StudentPageTitle title={t("student.more")} />
      <Stagger className={cn("grid gap-3", junior ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3 xl:grid-cols-4")}>
        {tiles.map((tile) => (
          <StaggerItem key={tile.id}>
            <Link to={tile.to} className={cn("block h-full rounded-card", focusRing)}>
              <Card interactive className={cn("flex h-full flex-col gap-3 p-card", junior && "items-center text-center")}>
                <IconTile icon={tile.icon} tone={tile.tone} size="lg" />
                <span className="min-w-0">
                  <span className={cn("block font-semibold text-fg", junior ? "text-lg" : "text-base")}>{tile.labelKey && t(tile.labelKey) !== tile.labelKey ? t(tile.labelKey) : tile.label}</span>
                  {!junior && <span className="mt-0.5 block text-sm text-fg-muted">{tile.subtitle}</span>}
                </span>
              </Card>
            </Link>
          </StaggerItem>
        ))}
        <StaggerItem>
          <Link to="/student/notifications" className={cn("block h-full rounded-card", focusRing)}>
            <Card interactive className={cn("flex h-full flex-col gap-3 p-card", junior && "items-center text-center")}>
              <IconTile icon={Bell} tone="info" size="lg" />
              <span className={cn("block font-semibold text-fg", junior ? "text-lg" : "text-base")}>{t("student.notifications")}</span>
            </Card>
          </Link>
        </StaggerItem>
      </Stagger>
      <p className="pt-2 text-center text-xs text-fg-muted">More pages, like Exams and Attendance, are on their way.</p>
    </div>
  );
}

/** `/student/notifications`: the shared notification centre, scoped to me, with All / Unread. */
export function StudentNotificationsPage() {
  const t = useT();
  const [url, setUrl] = useUrlState({ tab: "all" });
  const tab = url.tab === "unread" ? "unread" : "all";
  const { data, ready, service } = useNotificationList({ tab });
  const counts = useNotificationCounts();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <StudentPageTitle
        title={t("student.notifications")}
        aside={
          counts.unread > 0 && service ? (
            <Button variant="ghost" size="sm" shape="pill" onClick={() => service.markAllRead()}>
              Mark all as read
            </Button>
          ) : undefined
        }
      />
      <SegmentedControl
        ariaLabel="Show"
        value={tab}
        onChange={(v) => setUrl({ tab: v })}
        size="md"
        options={[
          { value: "all", label: "All" },
          { value: "unread", label: "Unread", count: counts.unread },
        ]}
      />
      <Card className="p-2 sm:p-3">
        {!ready ? (
          <div aria-busy="true" aria-label="Loading notifications" className="space-y-2 p-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-16 w-full rounded-tile" />
            ))}
          </div>
        ) : data.length === 0 ? (
          <EmptyState icon={Bell} title={tab === "unread" ? "You're all caught up 🎉" : "No notifications yet"} description="Homework, results, timetable changes and notices show up here." />
        ) : (
          <NotificationList items={data} now={service!.now()} />
        )}
      </Card>
    </div>
  );
}

type SettingsTab = "security" | "notifications" | "preferences";

const SETTINGS_SECTIONS: SettingsSection<SettingsTab>[] = [
  { id: "security", label: "Password & Security", icon: KeyRound },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "preferences", label: "Preferences", icon: SlidersHorizontal },
];

/** `/student/settings`: the My Account sections in the student frame, plus profile, help and sign-out. */
export function StudentSettingsPage() {
  const t = useT();
  const { logout } = useAuth();
  const [url, setUrl] = useUrlState({ tab: "security" });
  const active = (SETTINGS_SECTIONS.some((s) => s.id === url.tab) ? url.tab : "security") as SettingsTab;
  return (
    <div className="space-y-4">
      <StudentPageTitle title={t("student.settings")} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Link to="/student/profile" className={cn("rounded-card", focusRing)}>
          <Card interactive className="flex items-center gap-3 p-4">
            <IconTile icon={IdCard} tone="info" />
            <span className="min-w-0">
              <span className="block font-semibold text-fg">My profile</span>
              <span className="block text-xs text-fg-muted">View only · ID card</span>
            </span>
          </Card>
        </Link>
        <Link to="/student/more" className={cn("rounded-card", focusRing)}>
          <Card interactive className="flex items-center gap-3 p-4">
            <IconTile icon={CircleHelp} tone="success" />
            <span className="min-w-0">
              <span className="block font-semibold text-fg">Help</span>
              <span className="block text-xs text-fg-muted">Ask your class teacher or the office</span>
            </span>
          </Card>
        </Link>
        <button type="button" onClick={() => void logout()} className={cn("rounded-card text-left", focusRing)}>
          <Card interactive className="flex items-center gap-3 p-4">
            <IconTile icon={LogOut} tone="danger" />
            <span className="block font-semibold text-fg">Sign out</span>
          </Card>
        </button>
      </div>
      <SettingsLayout sections={SETTINGS_SECTIONS} active={active} onChange={(id) => setUrl({ tab: id })} label="Settings sections">
        {active === "security" ? <SecuritySection /> : active === "notifications" ? <NotificationsSection /> : <PreferencesSection />}
      </SettingsLayout>
    </div>
  );
}

/** Any other address in the student app: a staff page is forbidden (403), anything else isn't there (404). */
export function StudentFallbackPage() {
  const { pathname } = useLocation();
  return routeRequirement(pathname) ? <ForbiddenPage /> : <NotFoundPage />;
}
