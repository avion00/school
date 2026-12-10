import { Suspense } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, Briefcase, CalendarDays, ClipboardList, FileText, FlaskConical, IdCard, LayoutGrid, Mail, MessageSquare, Pencil, Phone, Plane, Printer, Star, Trophy, UserCheck, UserX, UsersRound, History } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";

import { Can } from "@/components/access/Can";
import { PageHeader } from "@/components/layout/PageHeader";
import { PresenceStatus } from "@/components/live/Live";
import { EMPLOYMENT_LABEL, formatMonthYear } from "@/components/teachers/meta";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PersonHeroCard } from "@/components/ui/PersonHeroCard";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useTeacher } from "@/hooks/teachers/useTeachers";
import { useUrlState } from "@/hooks/useUrlState";
import { lazyNamed, preload } from "@/lib/lazyRoute";
import { panelSwap } from "@/lib/motion";
import { departmentName } from "@/lib/teachers";
import { RecordHistory } from "@/components/audit/RecordHistory";
import { useMayReadHistory } from "@/hooks/audit/useAudit";

const ProfileOverviewTab = lazyNamed(() => import("@/components/teachers/profile/ProfileOverviewTab"), "ProfileOverviewTab");
const tabs = () => import("@/components/teachers/profile/ProfileTabs");
const ProfileClassesTab = lazyNamed(tabs, "ProfileClassesTab");
const ProfileTimetableTab = lazyNamed(tabs, "ProfileTimetableTab");
const ProfileAttendanceTab = lazyNamed(tabs, "ProfileAttendanceTab");
const ProfilePerformanceTab = lazyNamed(tabs, "ProfilePerformanceTab");
const ProfileLeaveTab = lazyNamed(tabs, "ProfileLeaveTab");
const ProfileDocumentsTab = lazyNamed(tabs, "ProfileDocumentsTab");
// Fetched alongside the page (one tab per chunk covers the rest).
[ProfileOverviewTab, ProfileClassesTab].forEach(preload);

const TABS = [
  { value: "overview" as const, label: "Overview", icon: LayoutGrid },
  { value: "classes" as const, label: "Classes & Subjects", icon: ClipboardList },
  { value: "timetable" as const, label: "Timetable", icon: CalendarDays },
  { value: "attendance" as const, label: "Attendance", icon: UserCheck },
  { value: "performance" as const, label: "Performance", icon: Trophy },
  { value: "leave" as const, label: "Leave", icon: Plane },
  { value: "documents" as const, label: "Documents", icon: FileText },
];
const HISTORY_TAB = { value: "history" as const, label: "History", icon: History };
type Tab = (typeof TABS)[number]["value"] | (typeof HISTORY_TAB)["value"];

const chipClass = "inline-flex h-9 items-center gap-2 rounded-pill bg-primary-soft px-4 text-sm font-medium text-fg [&_svg]:h-4 [&_svg]:w-4 [&_svg]:text-primary";

/** Teachers › {name} (design image 5). Tab synced to ?tab=. */
export function TeacherProfilePage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [state, update] = useUrlState({ tab: "overview" });
  const mayReadHistory = useMayReadHistory("teachers");
  const shownTabs = mayReadHistory ? [...TABS, HISTORY_TAB] : TABS;
  const tab = (shownTabs.some((t) => t.value === state.tab) ? state.tab : "overview") as Tab;
  const query = useTeacher(id);
  const p = query.data;

  if (query.isPending) return <PageSkeleton variant="detail" />;
  if (query.isError && !p) return <Card className="p-card"><ErrorState onRetry={() => void query.refetch()} /></Card>;
  if (!p) {
    return (
      <Card className="p-card">
        <EmptyState
          icon={UserX}
          title="Teacher not found"
          description="This teacher may have been deleted."
          action={<Button shape="pill" onClick={() => navigate("/teachers/list")}>Back to teachers</Button>}
        />
      </Card>
    );
  }

  const t = p.teacher;
  const classTeacherOf = p.assignments.find((a) => a.isClassTeacher)?.sectionShort;
  const actions = (
    <div className="flex flex-wrap gap-2 print:hidden">
      <Can permission="communication.create">
        <Button variant="outline-primary" shape="pill" onClick={() => navigate("/messages/new")}>
          <MessageSquare aria-hidden />
          Message
        </Button>
      </Can>
      <Can permission="teachers.edit">
        <Button variant="outline-primary" shape="pill" onClick={() => navigate(`/teachers/${t.id}/edit`)}>
          <Pencil aria-hidden />
          Edit
        </Button>
      </Can>
      <Button variant="outline-primary" shape="pill" onClick={() => window.print()}>
        <Printer aria-hidden />
        Print
      </Button>
      <Can permission="teachers.edit">
        <Button shape="pill" onClick={() => navigate(`/teachers/assignments?teacher=${t.id}`)}>
          <UsersRound aria-hidden />
          Assign Classes
        </Button>
      </Can>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: "Teachers", to: "/teachers" }, { label: t.fullName }]}
        title="Teacher Profile"
        actions={actions}
      />

      <PersonHeroCard
        name={t.fullName}
        photoUrl={t.photoUrl}
        online={p.presence === "in-class" || p.presence === "free" || p.presence === "late"}
        status={<PresenceStatus presence={p.presence} label={p.presenceLabel} className="h-7 px-3 text-body" />}
        chips={
          <>
            <span className={chipClass}>
              <FlaskConical aria-hidden />
              {departmentName(t.department)} Department
            </span>
            <span className={chipClass}>
              <Briefcase aria-hidden />
              {EMPLOYMENT_LABEL[t.employmentType]}
            </span>
            {classTeacherOf && (
              <span className={chipClass}>
                <Star aria-hidden />
                Class Teacher of {classTeacherOf}
              </span>
            )}
          </>
        }
        stats={[
          { icon: Star, value: p.rating ? p.rating.toFixed(1) : "New", label: "rating" },
          { icon: UsersRound, value: `${p.attendancePct}%`, label: "attendance" },
          { icon: CalendarDays, value: p.workload.used, label: "periods/week" },
        ]}
        facts={[
          { icon: IdCard, label: "Employee ID", value: t.employeeId },
          { icon: CalendarDays, label: "Joined", value: formatMonthYear(t.joinedOn) },
          { icon: Phone, label: "Phone", value: <a href={`tel:${t.phone.replace(/\s/g, "")}`} className="hover:underline">{t.phone}</a> },
          { icon: Mail, label: "Email", value: <a href={`mailto:${t.email}`} className="break-all hover:underline">{t.email}</a> },
          { icon: BarChart3, label: "Experience", value: `${t.experienceYears} years` },
        ]}
      />

      <div className="print:hidden">
        <SegmentedControl options={shownTabs} value={tab} onChange={(v) => update({ tab: v })} variant="pills" size="lg" ariaLabel="Teacher profile sections" />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={tab} variants={panelSwap} initial="hidden" animate="show" exit="exit">
          <Suspense fallback={<PageSkeleton variant="detail" className="[&>div:first-child]:hidden" />}>
            {tab === "overview" && <ProfileOverviewTab profile={p} />}
            {tab === "classes" && <ProfileClassesTab profile={p} />}
            {tab === "timetable" && <ProfileTimetableTab profile={p} />}
            {tab === "attendance" && <ProfileAttendanceTab profile={p} />}
            {tab === "performance" && <ProfilePerformanceTab profile={p} />}
            {tab === "leave" && <ProfileLeaveTab profile={p} />}
            {tab === "documents" && <ProfileDocumentsTab profile={p} />}
            {tab === "history" && <RecordHistory module="teachers" ids={[p.teacher.id]} />}
          </Suspense>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
