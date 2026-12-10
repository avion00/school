import { Suspense, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Activity, BarChart3, CalendarDays, CreditCard, Droplet, FileText, IdCard, IndianRupee, MapPin, Pencil, Phone, Printer, Trophy, UserX, History } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { NoAccess } from "@/components/access/RequirePermission";
import { Can } from "@/components/access/Can";
import { usePermissions } from "@/components/access/useAccess";
import { PageHeader } from "@/components/layout/PageHeader";
import { formatDateDMY, STUDENT_STATUS } from "@/components/students/meta";
import { CollectFeeDialog } from "@/components/students/profile/ProfilePieces";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PersonHeroCard } from "@/components/ui/PersonHeroCard";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { useStudent, useStudentFees } from "@/hooks/students/useStudents";
import { useUrlState } from "@/hooks/useUrlState";
import { lazyNamed, preload } from "@/lib/lazyRoute";
import { panelSwap } from "@/lib/motion";
import { RecordHistory } from "@/components/audit/RecordHistory";
import { useMayReadHistory } from "@/hooks/audit/useAudit";
import { useSensitiveView } from "@/hooks/audit/useSensitiveView";

const ProfileOverviewTab = lazyNamed(() => import("@/components/students/profile/ProfileOverviewTab"), "ProfileOverviewTab");
const tabs = () => import("@/components/students/profile/ProfileDetailTabs");
const ProfileAttendanceTab = lazyNamed(tabs, "ProfileAttendanceTab");
const ProfileResultsTab = lazyNamed(tabs, "ProfileResultsTab");
const ProfileFeesTab = lazyNamed(tabs, "ProfileFeesTab");
const ProfileDocumentsTab = lazyNamed(tabs, "ProfileDocumentsTab");
const ProfileActivityTab = lazyNamed(tabs, "ProfileActivityTab");
// Fetched alongside the page (one tab per chunk covers the rest).
[ProfileOverviewTab, ProfileAttendanceTab].forEach(preload);

type Tab = "overview" | "attendance" | "results" | "fees" | "documents" | "activity" | "history";

const TABS = [
  { value: "overview" as const, label: "Overview", icon: BarChart3 },
  { value: "attendance" as const, label: "Attendance", icon: CalendarDays },
  { value: "results" as const, label: "Results", icon: Trophy },
  { value: "fees" as const, label: "Fees", icon: IndianRupee },
  { value: "documents" as const, label: "Documents", icon: FileText },
  { value: "activity" as const, label: "Activity", icon: Activity },
  { value: "history" as const, label: "History", icon: History },
];

const chipClass = "inline-flex h-9 items-center rounded-pill bg-surface-muted px-4 text-sm font-medium text-fg";

/** Students › {name} (design image 5). Tab synced to ?tab=. */
export function StudentProfilePage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [state, update] = useUrlState({ tab: "overview" });
  // Roles that don't see fees don't get the Fees tab.
  const { access } = usePermissions();
  const scoped = !access.scopes.students.all;
  const mayReadHistory = useMayReadHistory("students");
  const shownTabs = TABS.filter((t) => (t.value !== "fees" || access.fields.fees !== "hidden") && (t.value !== "history" || mayReadHistory));
  const tab = (shownTabs.some((t) => t.value === state.tab) ? state.tab : "overview") as Tab;
  const student = useStudent(id);
  const fees = useStudentFees(id);
  const [paying, setPaying] = useState(false);
  const s = student.data;
  useSensitiveView(state.tab === "fees" && s && access.fields.fees !== "hidden" ? { key: `student:fees:${id}`, module: "fees", what: `Viewed the fees of ${s.name}`, record: { module: "fees", type: "fees of", id, label: s.name, route: `/students/${id}?tab=fees` } } : null);

  const actions = s && (
    <div className="flex flex-wrap gap-2 print:hidden">
      <Can permission="students.edit" resource={{ studentId: id, sectionId: s.sectionId }}>
        <Button variant="outline-primary" shape="pill" onClick={() => navigate(`/students/${id}/edit`)}>
          <Pencil aria-hidden />
          Edit
        </Button>
      </Can>
      <Button variant="outline-primary" shape="pill" onClick={() => window.print()}>
        <Printer aria-hidden />
        Print
      </Button>
      <Can permission="students.export">
        <Button variant="outline-primary" shape="pill" onClick={() => navigate(`/students/id-cards?ids=${id}`)}>
          <CreditCard aria-hidden />
          ID Card
        </Button>
      </Can>
      <Can permission="fees.create" level="school">
        <Button shape="pill" onClick={() => setPaying(true)}>
          <IndianRupee aria-hidden />
          Collect Fee
        </Button>
      </Can>
    </div>
  );

  if (student.isPending) return <PageSkeleton variant="detail" />;
  if (student.isError && !s) return <Card className="p-card"><ErrorState onRetry={() => void student.refetch()} /></Card>;
  // Someone else's child, or a class outside this user's scope.
  if (!s && scoped) return <NoAccess need={{ permission: "students.view" }} />;
  if (!s) {
    return (
      <Card className="p-card">
        <EmptyState
          icon={UserX}
          title="Student not found"
          description="This student may have been deleted."
          action={<Button shape="pill" onClick={() => navigate("/students/list")}>Back to students</Button>}
        />
      </Card>
    );
  }

  const status = STUDENT_STATUS[s.status];
  return (
    <div className="space-y-6">
      <PageHeader breadcrumbs={[{ label: "Students", to: "/students/list" }, { label: s.name }]} actions={actions} />

      <PersonHeroCard
          name={s.name}
          photoUrl={s.photoUrl}
          online={s.status === "active"}
          chips={
            <>
              <span className={chipClass}>
                {s.className} · Section {s.section ?? "—"}
              </span>
              {s.house && (
                <Link to="/academics/houses" className={chipClass}>
                  {s.house.name} House
                </Link>
              )}
              {!!s.optionalSubjects?.length && <span className={chipClass}>Optional: {s.optionalSubjects.map((x) => x.name).join(", ")}</span>}
              {s.roll !== null && <span className={chipClass}>Roll {s.roll}</span>}
              <StatusChip tone={status.tone} appearance="outline" size="md" dot className="h-9 px-4 text-sm">
                {status.label}
              </StatusChip>
            </>
          }
          facts={[
            { icon: IdCard, label: "Admission No.", value: s.admissionNo },
            { icon: CalendarDays, label: "DOB", value: formatDateDMY(s.dateOfBirth) },
            { icon: Droplet, label: "Blood Group", value: s.bloodGroup || "—" },
            { icon: Phone, label: "Phone", value: s.phone || "—" },
            { icon: MapPin, label: "Address", value: s.currentAddress || "—" },
          ]}
        />

      <div className="print:hidden">
        <SegmentedControl options={shownTabs} value={tab} onChange={(t) => update({ tab: t })} variant="pills" size="lg" ariaLabel="Student profile sections" />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={tab} variants={panelSwap} initial="hidden" animate="show" exit="exit">
          <Suspense fallback={<PageSkeleton variant="detail" className="[&>div:first-child]:hidden" />}>
            {tab === "overview" && <ProfileOverviewTab student={s} />}
            {tab === "attendance" && <ProfileAttendanceTab student={s} />}
            {tab === "results" && <ProfileResultsTab student={s} />}
            {tab === "fees" && <ProfileFeesTab student={s} />}
            {tab === "documents" && <ProfileDocumentsTab student={s} />}
            {tab === "activity" && <ProfileActivityTab student={s} />}
            {tab === "history" && <RecordHistory module="students" ids={[s.id]} />}
          </Suspense>
        </motion.div>
      </AnimatePresence>
      <CollectFeeDialog open={paying} onOpenChange={setPaying} studentId={s.id} studentName={s.name} due={fees.data?.due ?? 0} />
    </div>
  );
}
