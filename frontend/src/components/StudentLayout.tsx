import { useEffect } from "react";
import { Bell, CircleUser, KeyRound, LogOut, Users } from "lucide-react";

import { PortalLayout } from "@/components/layout/PortalLayout";
import type { UserMenuLink } from "@/components/layout/UserMenu";
import { PageLoading } from "@/components/PageLoading";
import { StudentTabBar, StudentTopBar } from "@/components/student/StudentNav";
import { SystemPage } from "@/components/system/SystemPage";
import { Button } from "@/components/ui/button";
import { studentSidebar, type NavGroup } from "@/config/sidebarConfig";
import { visibleTabs, visibleTiles } from "@/config/studentApp";
import { useStudentContext } from "@/hooks/student/useStudentApp";
import { useMyHomework } from "@/hooks/student/useStudentHomework";
import { useT } from "@/hooks/useT";
import { useAuth } from "@/lib/auth";
import { USE_MOCKS } from "@/services/source";
import { runStudentReminders } from "@/services/student/studentReminders";

const STUDENT_LINKS: UserMenuLink[] = [
  { to: "/student/profile", label: "My ID & Profile", icon: CircleUser },
  { to: "/student/settings", label: "Settings", icon: KeyRound },
  { to: "/student/notifications", label: "Notifications", icon: Bell },
];

/** Below the school's "login from" class: a friendly page instead of the app. */
function TooYoungPage({ loginFrom, onLogout }: { loginFrom: number; onLogout: () => void }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-bg p-4">
      <SystemPage
        standalone
        icon={Users}
        title="Your parents can see everything in the Parent app"
        description={`Student sign-in starts from Class ${loginFrom}. Until then, your parents can see your timetable, homework, attendance and results in the Parent app.`}
        actions={
          <Button shape="pill" size="lg" onClick={onLogout}>
            <LogOut aria-hidden /> Sign out
          </Button>
        }
      />
    </div>
  );
}

/**
 * The student app (`/student/*`). Demo data: a phone-first frame with bottom tabs
 * below lg and the sidebar above it. With a server, the original portal.
 */
export function StudentLayout() {
  const ctx = useStudentContext();
  const { logout } = useAuth();
  const t = useT();
  const ready = USE_MOCKS && ctx.status === "ready" && !ctx.blocked;
  const homework = useMyHomework(ready && ctx.features.homework);
  const dueToday = homework.data?.filter((x) => x.state === "due-today").length ?? 0;
  // Exam, admit card and event reminders (the server's daily job, in the demo).
  useEffect(() => {
    if (ready) void runStudentReminders().catch(() => undefined);
  }, [ready, ctx.student?.id]);
  if (!USE_MOCKS) return <PortalLayout nav={studentSidebar} portal="student" />;
  if (ctx.status === "loading") return <PageLoading />;
  if (ctx.blocked) return <TooYoungPage loginFrom={ctx.loginFrom} onLogout={() => void logout()} />;

  const tabs = visibleTabs(ctx.features);
  const label = (key: string, fallback: string) => (t(key) === key ? fallback : t(key));
  const nav: NavGroup[] = [
    { label: "My day", items: tabs.filter((x) => x.to !== "/student/more").map((x) => ({ to: x.to, label: label(x.labelKey, x.label), icon: x.icon, activeOn: x.to === "/student" ? /^\/student\/?$/ : undefined })) },
    {
      label: "More",
      items: [
        ...visibleTiles(ctx.features, ctx.mode).map((x) => ({ to: x.to, label: x.labelKey ? label(x.labelKey, x.label) : x.label, icon: x.icon })),
        { to: "/student/notifications", label: label("student.notifications", "Notifications"), icon: Bell },
      ],
    },
  ];
  const me = ctx.student;

  return (
    <PortalLayout
      nav={nav}
      portal="student"
      accountLinks={STUDENT_LINKS}
      messagesPath={null}
      searchPath="/student/search"
      searchPlaceholder="Search homework, notices, subjects…"
      mobile={{
        topbar: <StudentTopBar school={ctx.branding.shortName || ctx.branding.name} logo={ctx.branding.logo} name={me?.name ?? "Student"} photoUrl={me?.photoUrl ?? null} />,
        tabBar: <StudentTabBar tabs={tabs} badges={{ "/student/homework": dueToday }} />,
      }}
    />
  );
}
