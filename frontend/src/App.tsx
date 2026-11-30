import {
  BookOpen,
  Building2,
  Bus,
  CalendarDays,
  Loader2,
} from "lucide-react";
import { Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import { RequireClass } from "@/components/access/RequirePermission";
import { AppLayout } from "@/components/AppLayout";
import { HomeRedirect } from "@/components/HomeRedirect";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { StudentLayout } from "@/components/StudentLayout";
import { TeacherLayout } from "@/components/TeacherLayout";
import { ParentLayout } from "@/components/ParentLayout";
import { useAuth } from "@/lib/auth";
import { lazyModule, lazyNamed } from "@/lib/lazyRoute";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { ComingSoonPage } from "@/routes/ComingSoonPage";
import { ExamRedirect } from "@/routes/exams/ExamRedirect";
import { LoginPage } from "@/routes/LoginPage";
import { SignInPage } from "@/routes/auth/SignInPage";
import { MOCK_AUTH, USE_MOCKS } from "@/services/source";
import { FeatureGate } from "@/components/FeatureGate";
import { PlatformGate, SchoolGate } from "@/components/platform/PlatformGates";
import { FeatureDisabledPage, ForbiddenPage, LinkExpiredPage, MaintenancePage, NotFoundPage, OfflinePage, ServerErrorPage } from "@/routes/system/SystemRoutes";
import { SessionExpiredPage } from "@/routes/system/SessionExpiredPage";

// Every page is its own chunk, fetched on first visit (see lib/lazyRoute).
const PlatformLayout = lazyNamed(() => import("@/components/platform/PlatformLayout"), "PlatformLayout");
const ForgotPasswordPage = lazyNamed(() => import("@/routes/auth/ForgotPasswordPage"), "ForgotPasswordPage");
const PlatformDashboardPage = lazyNamed(() => import("@/routes/platform/PlatformPages"), "PlatformDashboardPage");
const PlatformSchoolsPage = lazyNamed(() => import("@/routes/platform/PlatformPages"), "PlatformSchoolsPage");
const PlatformSchoolPage = lazyNamed(() => import("@/routes/platform/PlatformPages"), "PlatformSchoolPage");
const PlatformSoonPage = lazyNamed(() => import("@/routes/platform/PlatformPages"), "PlatformSoonPage");
const PlatformAccountPage = lazyNamed(() => import("@/routes/platform/PlatformAccountPage"), "PlatformAccountPage");
const CreateSchoolPage = lazyNamed(() => import("@/routes/platform/CreateSchoolPage"), "CreateSchoolPage");
const SP = lazyModule(() => import("@/portals/StudentPortal"));
const TP = lazyModule(() => import("@/portals/TeacherPortal"));
const PP = lazyModule(() => import("@/portals/ParentPortal"));
const PortalMessages = lazyNamed(() => import("@/portals/PortalMessages"), "PortalMessages");
const BillingInvoiceDetailsPage = lazyNamed(() => import("@/routes/BillingInvoiceDetailsPage"), "BillingInvoiceDetailsPage");
const BillingPayrollPage = lazyNamed(() => import("@/routes/BillingPayrollPage"), "BillingPayrollPage");
const BillingVendorsPage = lazyNamed(() => import("@/routes/BillingVendorsPage"), "BillingVendorsPage");
const BillingReceiptDetailsPage = lazyNamed(() => import("@/routes/BillingReceiptDetailsPage"), "BillingReceiptDetailsPage");
const BillingPage = lazyNamed(() => import("@/routes/BillingPage"), "BillingPage");
const BillingStudentFeesPage = lazyNamed(() => import("@/routes/BillingStudentFeesPage"), "BillingStudentFeesPage");
const BillingInvoicesPage = lazyNamed(() => import("@/routes/BillingInvoicesPage"), "BillingInvoicesPage");
const BillingPaymentsPage = lazyNamed(() => import("@/routes/BillingPaymentsPage"), "BillingPaymentsPage");
const BillingExpensesPage = lazyNamed(() => import("@/routes/BillingExpensesPage"), "BillingExpensesPage");
const BillingReportsPage = lazyNamed(() => import("@/routes/BillingReportsPage"), "BillingReportsPage");
const BillingSettingsPage = lazyNamed(() => import("@/routes/BillingSettingsPage"), "BillingSettingsPage");
const DashboardPage = lazyNamed(() => import("@/routes/DashboardPage"), "DashboardPage");
const FinanceHubPage = lazyNamed(() => import("@/routes/finance/FinanceHubPage"), "FinanceHubPage");
const CollectFeePage = lazyNamed(() => import("@/routes/finance/CollectFeePage"), "CollectFeePage");
const PaymentsPage = lazyNamed(() => import("@/routes/finance/PaymentsPage"), "PaymentsPage");
const FeeStructurePage = lazyNamed(() => import("@/routes/finance/FeeStructurePage"), "FeeStructurePage");
const AssignFeesPage = lazyNamed(() => import("@/routes/finance/AssignFeesPage"), "AssignFeesPage");
const DuesPage = lazyNamed(() => import("@/routes/finance/DuesPage"), "DuesPage");
const ReconciliationPage = lazyNamed(() => import("@/routes/finance/ReconciliationPage"), "ReconciliationPage");
const ExpensesPage = lazyNamed(() => import("@/routes/finance/ExpensesPage"), "ExpensesPage");
const FinanceReportsPage = lazyNamed(() => import("@/routes/finance/FinanceReportsPage"), "FinanceReportsPage");
const FinanceSettingsPage = lazyNamed(() => import("@/routes/finance/FinanceSettingsPage"), "FinanceSettingsPage");
const CommunicationHubPage = lazyNamed(() => import("@/routes/communication/CommunicationHubPage"), "CommunicationHubPage");
const CommNoticesPage = lazyNamed(() => import("@/routes/communication/CommNoticesPage"), "CommNoticesPage");
const ComposePage = lazyNamed(() => import("@/routes/communication/ComposePage"), "ComposePage");
const SchoolCalendarPage = lazyNamed(() => import("@/routes/communication/SchoolCalendarPage"), "SchoolCalendarPage");
const EventDetailsPage = lazyNamed(() => import("@/routes/communication/EventDetailsPage"), "EventDetailsPage");
const HolidaysPage = lazyNamed(() => import("@/routes/communication/HolidaysPage"), "HolidaysPage");
const InboxPage = lazyNamed(() => import("@/routes/communication/InboxPage"), "InboxPage");
const CampaignsPage = lazyNamed(() => import("@/routes/communication/CampaignsPage"), "CampaignsPage");
const AutomationsPage = lazyNamed(() => import("@/routes/communication/AutomationsPage"), "AutomationsPage");
const SurveysPage = lazyNamed(() => import("@/routes/communication/SurveysPage"), "SurveysPage");
const HelpDeskPage = lazyNamed(() => import("@/routes/HelpDeskPage"), "HelpDeskPage");
const HelpTicketCreatePage = lazyNamed(() => import("@/routes/HelpTicketCreatePage"), "HelpTicketCreatePage");
const HelpTicketDetailsPage = lazyNamed(() => import("@/routes/HelpTicketDetailsPage"), "HelpTicketDetailsPage");
// Demo data has the notification centre; a server keeps its own inbox page.
const NotificationsPage = USE_MOCKS
  ? lazyNamed(() => import("@/routes/NotificationsPage"), "NotificationsPage")
  : lazyNamed(() => import("@/routes/ServerNotificationsPage"), "ServerNotificationsPage");
const SearchPage = lazyNamed(() => import("@/routes/SearchPage"), "SearchPage");
const ActivityPage = lazyNamed(() => import("@/routes/ActivityPage"), "ActivityPage");
const AuditLogPage = lazyNamed(() => import("@/routes/AuditLogPage"), "AuditLogPage");
// Server mode keeps the screens wired to the backend; demo data uses the Settings module.
const ServerSettingsPage = lazyNamed(() => import("@/routes/SettingsPage"), "SettingsPage");
const SettingsHomePage = lazyNamed(() => import("@/routes/settings/SettingsHomePage"), "SettingsHomePage");
const SettingsSectionPage = lazyNamed(() => import("@/routes/settings/SettingsSectionPage"), "SettingsSectionPage");
const PrintableAdmissionFormPage = lazyNamed(() => import("@/routes/PrintableAdmissionFormPage"), "PrintableAdmissionFormPage");
const PrintableTeacherFormPage = lazyNamed(() => import("@/routes/PrintableTeacherFormPage"), "PrintableTeacherFormPage");
const StudentsHubPage = lazyNamed(() => import("@/routes/students/StudentsHubPage"), "StudentsHubPage");
const StudentListPage = lazyNamed(() => import("@/routes/students/StudentListPage"), "StudentListPage");
const StudentProfilePage = lazyNamed(() => import("@/routes/students/StudentProfilePage"), "StudentProfilePage");
const StudentCreatePage = lazyNamed(() => import("@/routes/students/StudentCreatePage"), "StudentCreatePage");
const StudentEditPage = lazyNamed(() => import("@/routes/students/StudentEditPage"), "StudentEditPage");
const StudentImportPage = lazyNamed(() => import("@/routes/students/StudentImportPage"), "StudentImportPage");
const StudentPromotionPage = lazyNamed(() => import("@/routes/students/StudentPromotionPage"), "StudentPromotionPage");
const StudentIdCardsPage = lazyNamed(() => import("@/routes/students/StudentIdCardsPage"), "StudentIdCardsPage");
const ClassDetailsPage = lazyNamed(() => import("@/routes/ClassDetailsPage"), "ClassDetailsPage");
const ClassFormPage = lazyNamed(() => import("@/routes/ClassFormPage"), "ClassFormPage");
const ClassesPage = lazyNamed(() => import("@/routes/ClassesPage"), "ClassesPage");
const PrintableClassFormPage = lazyNamed(() => import("@/routes/PrintableClassFormPage"), "PrintableClassFormPage");
const ParentDetailsPage = lazyNamed(() => import("@/routes/ParentDetailsPage"), "ParentDetailsPage");
const ParentFormPage = lazyNamed(() => import("@/routes/ParentFormPage"), "ParentFormPage");
const ParentsPage = lazyNamed(() => import("@/routes/ParentsPage"), "ParentsPage");
const PrintableParentFormPage = lazyNamed(() => import("@/routes/PrintableParentFormPage"), "PrintableParentFormPage");
const SubjectDetailsPage = lazyNamed(() => import("@/routes/SubjectDetailsPage"), "SubjectDetailsPage");
const SubjectFormPage = lazyNamed(() => import("@/routes/SubjectFormPage"), "SubjectFormPage");
const SubjectsPage = lazyNamed(() => import("@/routes/SubjectsPage"), "SubjectsPage");
const PrintableSubjectFormPage = lazyNamed(() => import("@/routes/PrintableSubjectFormPage"), "PrintableSubjectFormPage");
const TimetableHubPage = lazyNamed(() => import("@/routes/timetable/TimetableHubPage"), "TimetableHubPage");
const ClassTimetablePage = lazyNamed(() => import("@/routes/timetable/ClassTimetablePage"), "ClassTimetablePage");
const ClassTimetableRedirect = lazyNamed(() => import("@/routes/timetable/ClassTimetablePage"), "ClassTimetableRedirect");
// Teacher portal: the backend exam screens (scoped to the teacher's sections by the server).
const ExamSchedulePage = lazyNamed(() => import("@/routes/ExamSchedulePage"), "ExamSchedulePage");
const ExamScheduleDetailsPage = lazyNamed(() => import("@/routes/ExamScheduleDetailsPage"), "ExamScheduleDetailsPage");
const MarksEntryPage = lazyNamed(() => import("@/routes/MarksEntryPage"), "MarksEntryPage");
// Staff: the Examinations module.
const ExamHubPage = lazyNamed(() => import("@/routes/exams/ExamHubPage"), "ExamHubPage");
const ExamsListPage = lazyNamed(() => import("@/routes/exams/ExamsListPage"), "ExamsListPage");
const ExamSetupPage = lazyNamed(() => import("@/routes/exams/ExamSetupPage"), "ExamSetupPage");
const ReportCardsPage = lazyNamed(() => import("@/routes/exams/ReportCardsPage"), "ReportCardsPage");
const ResultsPage = lazyNamed(() => import("@/routes/exams/ResultsPage"), "ResultsPage");
const GradingPage = lazyNamed(() => import("@/routes/exams/GradingPage"), "GradingPage");
const MarksPage = lazyNamed(() => import("@/routes/exams/MarksPage"), "MarksPage");
const ClassTestsPage = lazyNamed(() => import("@/routes/exams/ClassTestsPage"), "ClassTestsPage");
const SeatingPage = lazyNamed(() => import("@/routes/exams/SeatingPage"), "SeatingPage");
const RoutinePage = lazyNamed(() => import("@/routes/exams/RoutinePage"), "RoutinePage");
const PaperReviewPage = lazyNamed(() => import("@/routes/exams/PaperReviewPage"), "PaperReviewPage");
const PapersBoardPage = lazyNamed(() => import("@/routes/exams/PapersBoardPage"), "PapersBoardPage");
// Teacher portal: the backend-wired daily register and monthly sheet.
const DailyAttendancePage = lazyNamed(() => import("@/routes/DailyAttendancePage"), "DailyAttendancePage");
const MonthlySheetPage = lazyNamed(() => import("@/routes/MonthlySheetPage"), "MonthlySheetPage");
const AttendanceReportsPage = lazyNamed(() => import("@/routes/attendance/AttendanceReportsPage"), "AttendanceReportsPage");
const AttendanceHubPage = lazyNamed(() => import("@/routes/attendance/AttendanceHubPage"), "AttendanceHubPage");
const StudentAttendancePage = lazyNamed(() => import("@/routes/attendance/StudentAttendancePage"), "StudentAttendancePage");
const LiveMonitorPage = lazyNamed(() => import("@/routes/attendance/LiveMonitorPage"), "LiveMonitorPage");
const AlertsPage = lazyNamed(() => import("@/routes/attendance/AlertsPage"), "AlertsPage");
const StudentLeavePage = lazyNamed(() => import("@/routes/attendance/StudentLeavePage"), "StudentLeavePage");
const AttendanceRulesPage = lazyNamed(() => import("@/routes/attendance/AttendanceRulesPage"), "AttendanceRulesPage");
const ClassRegisterPage = lazyNamed(() => import("@/routes/attendance/ClassRegisterPage"), "ClassRegisterPage");
const MessagesChatsPage = lazyNamed(() => import("@/routes/MessagesChatsPage"), "MessagesChatsPage");
const GroupsPage = lazyNamed(() => import("@/routes/GroupsPage"), "GroupsPage");
const BroadcastsPage = lazyNamed(() => import("@/routes/BroadcastsPage"), "BroadcastsPage");
const ArchivedMessagesPage = lazyNamed(() => import("@/routes/ArchivedMessagesPage"), "ArchivedMessagesPage");
const MessageRequestsPage = lazyNamed(() => import("@/routes/MessageRequestsPage"), "MessageRequestsPage");
const MessageModerationPage = lazyNamed(() => import("@/routes/MessageModerationPage"), "MessageModerationPage");
const MessageExportPage = lazyNamed(() => import("@/routes/MessageExportPage"), "MessageExportPage");
const MessageSettingsPage = lazyNamed(() => import("@/routes/MessageSettingsPage"), "MessageSettingsPage");
const NoticeBoardPage = lazyNamed(() => import("@/routes/NoticeBoardPage"), "NoticeBoardPage");
const NoticeDetailsPage = lazyNamed(() => import("@/routes/NoticeDetailsPage"), "NoticeDetailsPage");
const NoticeFormPage = lazyNamed(() => import("@/routes/NoticeFormPage"), "NoticeFormPage");
const TeachersHubPage = lazyNamed(() => import("@/routes/teachers/TeachersHubPage"), "TeachersHubPage");
const TeacherListPage = lazyNamed(() => import("@/routes/teachers/TeacherListPage"), "TeacherListPage");
const TeacherProfilePage = lazyNamed(() => import("@/routes/teachers/TeacherProfilePage"), "TeacherProfilePage");
const TeacherCreatePage = lazyNamed(() => import("@/routes/teachers/TeacherCreatePage"), "TeacherCreatePage");
const TeacherEditPage = lazyNamed(() => import("@/routes/teachers/TeacherEditPage"), "TeacherEditPage");
const TeacherAssignmentsPage = lazyNamed(() => import("@/routes/teachers/TeacherAssignmentsPage"), "TeacherAssignmentsPage");
const TeacherPerformancePage = lazyNamed(() => import("@/routes/teachers/TeacherPerformancePage"), "TeacherPerformancePage");
const TeacherLeavePage = lazyNamed(() => import("@/routes/teachers/TeacherLeavePage"), "TeacherLeavePage");
const TeacherAttendanceOverviewPage = lazyNamed(() => import("@/routes/teachers/TeacherAttendanceOverviewPage"), "TeacherAttendanceOverviewPage");
const ReportsOverviewPage = lazyNamed(() => import("@/routes/reports/ReportsOverviewPage"), "ReportsOverviewPage");
const ReportsLibraryPage = lazyNamed(() => import("@/routes/reports/ReportsLibraryPage"), "ReportsLibraryPage");
const RunReportPage = lazyNamed(() => import("@/routes/reports/RunReportPage"), "RunReportPage");
const ReportBuilderPage = lazyNamed(() => import("@/routes/reports/ReportBuilderPage"), "ReportBuilderPage");
const CertificatesPage = lazyNamed(() => import("@/routes/reports/CertificatesPage"), "CertificatesPage");
const MyReportsPage = lazyNamed(() => import("@/routes/reports/MyReportsPage"), "MyReportsPage");
const UsersListPage = lazyNamed(() => import("@/routes/users/UsersListPage"), "UsersListPage");
const UserDetailsPage = lazyNamed(() => import("@/routes/users/UserDetailsPage"), "UserDetailsPage");
const AddUsersPage = lazyNamed(() => import("@/routes/users/AddUsersPage"), "AddUsersPage");
const RolesPage = lazyNamed(() => import("@/routes/users/RolesPage"), "RolesPage");
const SecurityActivityPage = lazyNamed(() => import("@/routes/users/SecurityActivityPage"), "SecurityActivityPage");

/** Older addresses of settings pages and where they live now. */
const MOVED_SETTINGS: [string, string][] = [
  ["my-profile", "/settings/profile"],
  ["my-security", "/settings/security"],
  ["my-sessions", "/settings/security?field=security.sessions"],
  ["academic-year", "/settings/academic"],
  ["backup", "/settings/data"],
  ["audit-logs", "/settings/history"],
  ["users", "/users"],
  ["roles-permissions", "/users/roles"],
  ["access-control", "/users"],
  ["attendance", "/attendance/rules"],
  ["exam-grading", "/exams/grading"],
  ["fees", "/finance/settings"],
];

/** The Settings module's routes. The portals get the same pages; each person sees only their sections. */
function settingsRoutes(staff: boolean) {
  return (
    <>
      <Route path="/settings" element={<Suspense fallback={<PageSkeleton variant="dashboard" />}><SettingsHomePage /></Suspense>} />
      <Route path="/settings/:section" element={<Suspense fallback={<PageSkeleton variant="form" />}><SettingsSectionPage /></Suspense>} />
      {staff && MOVED_SETTINGS.map(([from, to]) => <Route key={from} path={`/settings/${from}`} element={<Navigate to={to} replace />} />)}
    </>
  );
}

/** Demo data signs in on the unified page; the server mode keeps its own. */
const SignIn = MOCK_AUTH ? SignInPage : LoginPage;

export default function App() {
  const { user, isLoading } = useAuth();

  // Route selection below (Student / Teacher / Admin) depends on `user.roles`
  // and `user.is_student`. Until that first load resolves, `user` is
  // undefined — matching routes against it would pick the wrong branch (e.g.
  // treat a Teacher as Admin) and the catch-all `*` route would fire a
  // premature client-side redirect that overwrites the originally-requested
  // URL. So on a hard reload, wait for the real user before deciding routes.
  if (isLoading) {
    return (
      <Routes>
        <Route path="/login" element={<SignIn />} />
        <Route
          path="*"
          element={
            <div className="grid h-screen place-items-center overflow-hidden text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          }
        />
      </Routes>
    );
  }

  const roles = user?.roles ?? [];
  const isStaff = roles.some((r) => r !== "Parent" && r !== "Student") || !!user?.is_superuser || !!user?.is_platform_admin;
  const isTeacher = !user?.is_student && roles.includes("Teacher");

  return (
    <Routes>
      <Route path="/login" element={<SignIn />} />
      {MOCK_AUTH && <Route path="/forgot-password" element={<ForgotPasswordPage />} />}
      <Route path="/session-expired" element={<SessionExpiredPage />} />
      <Route path="/link-expired" element={<LinkExpiredPage />} />
      <Route path="/link/:token" element={<LinkExpiredPage />} />
      <Route path="/maintenance" element={<MaintenancePage />} />
      {MOCK_AUTH && <Route path="/platform/login" element={<Navigate to="/login" replace />} />}
      {MOCK_AUTH && (
        <Route element={<PlatformGate />}>
          <Route element={<PlatformLayout />}>
            <Route path="/platform" element={<PlatformDashboardPage />} />
            <Route path="/platform/schools" element={<PlatformSchoolsPage />} />
            <Route path="/platform/schools/new" element={<CreateSchoolPage />} />
            <Route path="/platform/schools/:id" element={<PlatformSchoolPage />} />
            <Route path="/platform/account" element={<PlatformAccountPage />} />
            <Route path="/platform/:page" element={<PlatformSoonPage />} />
          </Route>
        </Route>
      )}
      <Route element={<ProtectedRoute />}>
       <Route element={<SchoolGate />}>
        {user?.is_student ? (
          <Route element={<StudentLayout />}>
            <Route path="/student/dashboard"   element={<SP.StudentDashboardPage />} />
            <Route path="/student/today"       element={<SP.StudentTodayPage />} />
            <Route path="/student/profile"     element={<SP.StudentProfilePage />} />
            <Route path="/student/attendance"  element={<SP.StudentAttendancePage />} />
            <Route path="/student/timetable"   element={<SP.StudentTimetablePage />} />
            <Route path="/student/assignments" element={<SP.StudentAssignmentsPage />} />
            <Route path="/student/materials"   element={<SP.StudentMaterialsPage />} />
            <Route path="/student/results"     element={<SP.StudentResultsPage />} />
            <Route path="/student/fees"        element={<SP.StudentFeesPage />} />
            <Route path="/student/notices"     element={<SP.StudentNoticesPage />} />
            <Route path="/student/messages/:conversationId?" element={<PortalMessages base="/student/messages" tabs={["All", "Unread", "Teachers", "Groups"]} />} />
            <Route path="/student/help"        element={<SP.StudentHelpPage />} />
            <Route path="/student/account"     element={<SP.StudentAccountPage />} />
            {USE_MOCKS && settingsRoutes(false)}
            <Route path="/notifications"       element={<NotificationsPage />} />
            {USE_MOCKS && <Route path="/activity" element={<ActivityPage />} />}
            <Route path="/search"              element={<SearchPage />} />
            <Route path="/404" element={<NotFoundPage />} />
            <Route path="/403" element={<ForbiddenPage />} />
            <Route path="/error" element={<ServerErrorPage />} />
            <Route path="/offline" element={<OfflinePage />} />
            <Route path="/feature-disabled" element={<FeatureDisabledPage />} />
            <Route path="/" element={<HomeRedirect />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        ) : user?.is_guardian && !isStaff ? (
          <Route element={<ParentLayout />}>
            <Route path="/parent"              element={<PP.ParentHomePage />} />
            <Route path="/parent/children/:id" element={<PP.ParentChildPage />} />
            <Route path="/parent/notices"      element={<PP.ParentNoticesPage />} />
            <Route path="/parent/messages/:conversationId?" element={<FeatureGate flag="parent.messageTeachers"><PortalMessages base="/parent/messages" tabs={["All", "Unread", "Teachers"]} /></FeatureGate>} />
            <Route path="/parent/help"         element={<PP.ParentHelpPage />} />
            <Route path="/parent/account"      element={<PP.ParentAccountPage />} />
            {USE_MOCKS && settingsRoutes(false)}
            <Route path="/notifications"       element={<NotificationsPage />} />
            {USE_MOCKS && <Route path="/activity" element={<ActivityPage />} />}
            <Route path="/404" element={<NotFoundPage />} />
            <Route path="/403" element={<ForbiddenPage />} />
            <Route path="/error" element={<ServerErrorPage />} />
            <Route path="/offline" element={<OfflinePage />} />
            <Route path="/feature-disabled" element={<FeatureDisabledPage />} />
            <Route path="/" element={<HomeRedirect />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        ) : isTeacher ? (
          <Route element={<TeacherLayout />}>
            <Route path="/teacher/dashboard"    element={<TP.TeacherDashboardPage />} />
            <Route path="/teacher/today"        element={<TP.TeacherTodayPage />} />
            <Route path="/teacher/classes"      element={<TP.TeacherClassesPage />} />
            <Route path="/teacher/timetable"    element={<TP.TeacherTimetablePage />} />
            <Route path="/teacher/lesson-plans" element={<TP.TeacherLessonPlansPage />} />
            <Route path="/teacher/materials"    element={<TP.TeacherMaterialsPage />} />
            <Route path="/teacher/assignments"  element={<TP.TeacherAssignmentsPage />} />
            <Route path="/teacher/parents"      element={<TP.TeacherParentsPage />} />
            <Route path="/teacher/notices"      element={<TP.TeacherNoticesPage />} />
            <Route path="/teacher/messages/:conversationId?" element={<PortalMessages base="/teacher/messages" tabs={["All", "Unread", "Parents", "Students", "Groups", "Staff"]} />} />
            <Route path="/teacher/help"         element={<TP.TeacherHelpPage />} />
            <Route path="/teacher/account"      element={<TP.TeacherAccountPage />} />
            {USE_MOCKS && settingsRoutes(false)}
            {/* Shared staff screens; the server scopes them to the teacher's own sections. */}
            <Route path="/attendance/daily"         element={<DailyAttendancePage />} />
            <Route path="/attendance/monthly"       element={<MonthlySheetPage />} />
            <Route path="/exams/schedule"           element={<ExamSchedulePage />} />
            <Route path="/exams/schedule/:id"       element={<ExamScheduleDetailsPage />} />
            <Route path="/exams/marks-entry"        element={<MarksEntryPage />} />
            <Route path="/notifications"            element={<NotificationsPage />} />
            {USE_MOCKS && <Route path="/activity" element={<ActivityPage />} />}
            <Route path="/search"                   element={<SearchPage />} />
            <Route path="/404" element={<NotFoundPage />} />
            <Route path="/403" element={<ForbiddenPage />} />
            <Route path="/error" element={<ServerErrorPage />} />
            <Route path="/offline" element={<OfflinePage />} />
            <Route path="/feature-disabled" element={<FeatureDisabledPage />} />
            <Route path="/" element={<HomeRedirect />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        ) : (
          <Route element={<AppLayout />}>
            {/* ── Core pages ────────────────────────────────────────── */}
            <Route path="/"           element={<HomeRedirect />} />
            <Route path="/dashboard"  element={<DashboardPage />} />
            <Route path="/students"                      element={<Suspense fallback={<PageSkeleton />}><StudentsHubPage /></Suspense>} />
            <Route path="/students/list"                 element={<Suspense fallback={<PageSkeleton variant="list" />}><StudentListPage /></Suspense>} />
            <Route path="/students/new"               element={<Suspense fallback={<PageSkeleton variant="form" />}><StudentCreatePage /></Suspense>} />
            <Route path="/students/admission-form/print" element={<PrintableAdmissionFormPage />} />
            <Route path="/students/import"               element={<Suspense fallback={<PageSkeleton variant="form" />}><StudentImportPage /></Suspense>} />
            <Route path="/students/promotion"            element={<Suspense fallback={<PageSkeleton variant="list" />}><StudentPromotionPage /></Suspense>} />
            <Route path="/students/id-cards"             element={<Suspense fallback={<PageSkeleton variant="form" />}><StudentIdCardsPage /></Suspense>} />
            <Route path="/students/:id"               element={<Suspense fallback={<PageSkeleton variant="detail" />}><StudentProfilePage /></Suspense>} />
            <Route path="/students/:id/edit"          element={<Suspense fallback={<PageSkeleton variant="form" />}><StudentEditPage /></Suspense>} />
            {/* ── Users & Access ───────────────────────────────────── */}
            <Route path="/users"                  element={<Suspense fallback={<PageSkeleton variant="list" />}><UsersListPage /></Suspense>} />
            <Route path="/users/new"              element={<Suspense fallback={<PageSkeleton variant="form" />}><AddUsersPage /></Suspense>} />
            <Route path="/users/roles/:roleId?"   element={<Suspense fallback={<PageSkeleton variant="form" />}><RolesPage /></Suspense>} />
            <Route path="/users/security"         element={<Suspense fallback={<PageSkeleton variant="dashboard" />}><SecurityActivityPage /></Suspense>} />
            <Route path="/users/:id"              element={<Suspense fallback={<PageSkeleton variant="detail" />}><UserDetailsPage /></Suspense>} />
            <Route path="/access-control"  element={<Navigate to="/users" replace />} />
            <Route path="/roles"           element={<Navigate to="/users/roles" replace />} />
            <Route path="/permissions"     element={<Navigate to="/users/roles" replace />} />

            {/* ── People ────────────────────────────────────────────── */}
            <Route path="/teachers"                          element={<Suspense fallback={<PageSkeleton />}><TeachersHubPage /></Suspense>} />
            <Route path="/teachers/list"                     element={<Suspense fallback={<PageSkeleton variant="list" />}><TeacherListPage /></Suspense>} />
            <Route path="/teachers/assignments"              element={<Suspense fallback={<PageSkeleton variant="detail" />}><TeacherAssignmentsPage /></Suspense>} />
            <Route path="/teachers/attendance"               element={<Suspense fallback={<PageSkeleton />}><TeacherAttendanceOverviewPage /></Suspense>} />
            <Route path="/teachers/leave"                    element={<Suspense fallback={<PageSkeleton />}><TeacherLeavePage /></Suspense>} />
            <Route path="/teachers/performance"              element={<Suspense fallback={<PageSkeleton />}><TeacherPerformancePage /></Suspense>} />
            <Route path="/teachers/new"                      element={<Suspense fallback={<PageSkeleton variant="form" />}><TeacherCreatePage /></Suspense>} />
            <Route path="/teachers/teacher-form/print"       element={<PrintableTeacherFormPage />} />
            <Route path="/teachers/:id"                      element={<Suspense fallback={<PageSkeleton variant="detail" />}><TeacherProfilePage /></Suspense>} />
            <Route path="/teachers/:id/edit"                 element={<Suspense fallback={<PageSkeleton variant="form" />}><TeacherEditPage /></Suspense>} />
            <Route path="/parents"                          element={<ParentsPage />} />
            <Route path="/parents/new"                      element={<ParentFormPage mode="create" />} />
            <Route path="/parents/parent-form/print"        element={<PrintableParentFormPage />} />
            <Route path="/parents/:id"                      element={<ParentDetailsPage />} />
            <Route path="/parents/:id/edit"                 element={<ParentFormPage mode="edit" />} />

            {/* ── Academics ─────────────────────────────────────────── */}
            <Route path="/classes"                         element={<ClassesPage />} />
            <Route path="/classes/new"                     element={<ClassFormPage mode="create" />} />
            <Route path="/classes/class-form/print"        element={<PrintableClassFormPage />} />
            <Route path="/classes/:id"                     element={<ClassDetailsPage />} />
            <Route path="/classes/:id/edit"                element={<ClassFormPage mode="edit" />} />
            <Route path="/subjects"                         element={<SubjectsPage />} />
            <Route path="/subjects/new"                    element={<SubjectFormPage mode="create" />} />
            <Route path="/subjects/subject-form/print"     element={<PrintableSubjectFormPage />} />
            <Route path="/subjects/:id"                    element={<SubjectDetailsPage />} />
            <Route path="/subjects/:id/edit"               element={<SubjectFormPage mode="edit" />} />
            {/* The old Class Routine is replaced by the Timetable module. */}
            <Route path="/class-routine/*"           element={<Navigate to="/timetable" replace />} />
            <Route path="/timetable"                 element={<Suspense fallback={<PageSkeleton />}><TimetableHubPage /></Suspense>} />
            <Route path="/timetable/class"           element={<Suspense fallback={<PageSkeleton />}><ClassTimetableRedirect /></Suspense>} />
            <Route path="/timetable/class/:classId/:sectionId?" element={<RequireClass permission="timetable.view"><Suspense fallback={<PageSkeleton variant="detail" />}><ClassTimetablePage /></Suspense></RequireClass>} />
            {(
              [
                ["/timetable/generate", "Generate Timetable", "Build a clash-free timetable for every class in a few seconds."],
                ["/timetable/teachers", "Teacher Timetable", "Each teacher's week, free periods and substitutions."],
                ["/timetable/master", "Master Timetable", "Every class, teacher or room on one screen."],
                ["/timetable/bell-schedule", "Bell Schedule", "Period times, breaks and special days."],
                ["/timetable/adjustments", "Daily Adjustments", "Substitutions, swaps and room changes for a day."],
                ["/timetable/rules", "Rules & Constraints", "Teacher limits, availability, subject rules and rooms."],
              ] as const
            ).map(([path, title, description]) => (
              <Route key={path} path={path} element={<ComingSoonPage icon={CalendarDays} title={title} description={description} />} />
            ))}
            <Route path="/exam"                      element={<Navigate to="/exams" replace />} />
            <Route path="/exams"                     element={<Suspense fallback={<PageSkeleton />}><ExamHubPage /></Suspense>} />
            <Route path="/exams/list"                element={<Suspense fallback={<PageSkeleton variant="list" />}><ExamsListPage /></Suspense>} />
            <Route path="/exams/new"                 element={<Suspense fallback={<PageSkeleton variant="form" />}><ExamSetupPage /></Suspense>} />
            <Route path="/exams/:examId/papers" element={<Suspense fallback={<PageSkeleton variant="list" />}><PapersBoardPage /></Suspense>} />
            <Route path="/exams/:examId/papers/:paperId" element={<Suspense fallback={<PageSkeleton variant="detail" />}><PaperReviewPage /></Suspense>} />
            <Route path="/exams/:examId/routine" element={<Suspense fallback={<PageSkeleton variant="detail" />}><RoutinePage /></Suspense>} />
            <Route path="/exams/:examId/seating" element={<Suspense fallback={<PageSkeleton variant="detail" />}><SeatingPage /></Suspense>} />
            <Route path="/exams/class-tests" element={<Suspense fallback={<PageSkeleton />}><ClassTestsPage /></Suspense>} />
            <Route path="/exams/:examId/marks" element={<Suspense fallback={<PageSkeleton variant="list" />}><MarksPage /></Suspense>} />
            <Route path="/exams/grading" element={<Suspense fallback={<PageSkeleton variant="form" />}><GradingPage /></Suspense>} />
            <Route path="/exams/:examId/results" element={<Suspense fallback={<PageSkeleton />}><ResultsPage /></Suspense>} />
            <Route path="/exams/:examId/report-cards" element={<Suspense fallback={<PageSkeleton />}><ReportCardsPage /></Suspense>} />
            <Route path="/exams/:examId/setup"       element={<Suspense fallback={<PageSkeleton variant="form" />}><ExamSetupPage /></Suspense>} />
            {/* Short routes and the old exam pages open the current exam's page. */}
            {(
              [
                ["/exams/routine", "routine"],
                ["/exams/schedule", "routine"],
                ["/exams/schedule/*", "routine"],
                ["/exams/seating", "seating"],
                ["/exams/admit-cards", "seating"],
                ["/exams/papers", "papers"],
                ["/exams/marks", "marks"],
                ["/exams/marks-entry", "marks"],
                ["/exams/results", "results"],
                ["/exams/report-cards", "report-cards"],
              ] as const
            ).map(([path, page]) => (
              <Route key={path} path={path} element={<ExamRedirect page={page} />} />
            ))}
            <Route path="/exams/grades/*"            element={<Navigate to="/exams/grading" replace />} />

            {/* ── Operations ────────────────────────────────────────── */}
            <Route path="/attendance"                                element={<Suspense fallback={<PageSkeleton />}><AttendanceHubPage /></Suspense>} />
            <Route path="/attendance/students"                       element={<Suspense fallback={<PageSkeleton variant="list" />}><StudentAttendancePage /></Suspense>} />
            {/* Attendance → Teachers is the Teacher module's attendance page (same component). */}
            <Route path="/attendance/teachers"                       element={<Suspense fallback={<PageSkeleton />}><TeacherAttendanceOverviewPage /></Suspense>} />
            <Route path="/attendance/students/:classId/:sectionId"   element={<RequireClass permission="attendance.view"><Suspense fallback={<PageSkeleton variant="detail" />}><ClassRegisterPage /></Suspense></RequireClass>} />
            <Route path="/attendance/live"                           element={<Suspense fallback={<PageSkeleton />}><LiveMonitorPage /></Suspense>} />
            <Route path="/attendance/alerts"                         element={<Suspense fallback={<PageSkeleton />}><AlertsPage /></Suspense>} />
            <Route path="/attendance/leave"                          element={<Suspense fallback={<PageSkeleton />}><StudentLeavePage /></Suspense>} />
            <Route path="/attendance/rules"                          element={<Suspense fallback={<PageSkeleton variant="form" />}><AttendanceRulesPage /></Suspense>} />
            <Route path="/attendance/reports"                        element={<Suspense fallback={<PageSkeleton />}><AttendanceReportsPage /></Suspense>} />
            {/* Old attendance screens → their new homes. */}
            <Route path="/attendance/daily"    element={<Navigate to="/attendance/students" replace />} />
            <Route path="/attendance/monthly"  element={<Navigate to="/attendance/students?view=calendar" replace />} />
            <Route path="/attendance/student"  element={<Navigate to="/attendance/students" replace />} />
            <Route path="/attendance/class"    element={<Navigate to="/attendance/students?view=table" replace />} />
            <Route path="/attendance/teacher"  element={<Navigate to="/attendance/teachers" replace />} />
            <Route path="/fees" element={<Navigate to="/finance/dues" replace />} />
            <Route
              path="/library"
              element={
                <ComingSoonPage
                  icon={BookOpen}
                  title="Library"
                  description="Book catalog, issue and return tracking, overdue management, and library membership."
                />
              }
            />
            <Route
              path="/transport"
              element={
                <ComingSoonPage
                  icon={Bus}
                  title="Transport"
                  description="Route management, vehicle allocation, student transport assignments, and driver records."
                />
              }
            />
            <Route
              path="/hostel"
              element={
                <ComingSoonPage
                  icon={Building2}
                  title="Hostel"
                  description="Room allocation, hostel fees, student residential records, and warden management."
                />
              }
            />

            {/* ── Communication ─────────────────────────────────────── */}
            <Route path="/notice"            element={<Navigate to="/notices" replace />} />
            <Route path="/notices"           element={<NoticeBoardPage />} />
            <Route path="/notices/new"       element={<NoticeFormPage mode="create" />} />
            <Route path="/notices/:id/edit"  element={<NoticeFormPage mode="edit" />} />
            <Route path="/notices/:id"       element={<NoticeDetailsPage />} />
            <Route path="/message"                       element={<Navigate to="/messages" replace />} />
            <Route path="/messages"                     element={<Navigate to="/messages/chats" replace />} />
            <Route path="/messages/chats"               element={<MessagesChatsPage />} />
            <Route path="/messages/chats/:conversationId" element={<MessagesChatsPage />} />
            <Route path="/messages/new"                 element={<MessagesChatsPage autoOpenNewChat />} />
            <Route path="/messages/groups"              element={<GroupsPage />} />
            <Route path="/messages/broadcasts"          element={<BroadcastsPage />} />
            <Route path="/messages/archived"            element={<ArchivedMessagesPage />} />
            <Route path="/messages/requests"            element={<MessageRequestsPage />} />
            <Route path="/messages/moderation"          element={<MessageModerationPage />} />
            <Route path="/messages/export"              element={<MessageExportPage />} />
            <Route path="/messages/settings"            element={<MessageSettingsPage />} />
            <Route path="/messages/inbox"                element={<Navigate to="/messages/chats" replace />} />
            <Route path="/messages/compose"              element={<Navigate to="/messages/new" replace />} />
            <Route path="/messages/sent"                 element={<Navigate to="/messages/chats" replace />} />
            <Route path="/messages/drafts"               element={<Navigate to="/messages/broadcasts" replace />} />
            <Route path="/messages/templates"            element={<Navigate to="/messages/broadcasts" replace />} />

            {/* ── Shared utility pages ──────────────────────────────── */}
            {USE_MOCKS ? (
              settingsRoutes(true)
            ) : (
              <>
              <Route path="/settings"                    element={<ServerSettingsPage />} />
              <Route path="/settings/my-profile"          element={<ServerSettingsPage />} />
              <Route path="/settings/my-security"         element={<ServerSettingsPage />} />
              <Route path="/settings/my-sessions"         element={<ServerSettingsPage />} />
              <Route path="/settings/school-profile"      element={<ServerSettingsPage />} />
              <Route path="/settings/academic-year"       element={<ServerSettingsPage />} />
              <Route path="/settings/users"               element={<ServerSettingsPage />} />
              <Route path="/settings/roles-permissions"   element={<ServerSettingsPage />} />
              <Route path="/settings/access-control"      element={<ServerSettingsPage />} />
              <Route path="/settings/security"            element={<ServerSettingsPage />} />
              <Route path="/settings/audit-logs"          element={<ServerSettingsPage />} />
              <Route path="/settings/attendance"          element={<ServerSettingsPage />} />
              <Route path="/settings/exam-grading"        element={<ServerSettingsPage />} />
              <Route path="/settings/fees"                element={<ServerSettingsPage />} />
              <Route path="/settings/notifications"       element={<ServerSettingsPage />} />
              <Route path="/settings/appearance"          element={<ServerSettingsPage />} />
              <Route path="/settings/backup"              element={<ServerSettingsPage />} />
              </>
            )}
            <Route path="/help"              element={<HelpDeskPage />} />
            <Route path="/help/tickets/new"  element={<HelpTicketCreatePage />} />
            <Route path="/help/tickets/:id"  element={<HelpTicketDetailsPage />} />
            <Route path="/search"        element={<SearchPage />} />
            <Route path="/account"              element={<Navigate to="/settings/my-profile" replace />} />
            <Route path="/account/profile"      element={<Navigate to="/settings/my-profile" replace />} />
            <Route path="/account/security"     element={<Navigate to="/settings/my-security" replace />} />
            <Route path="/account/sessions"     element={<Navigate to="/settings/my-sessions" replace />} />
            <Route path="/account/preferences"  element={<Navigate to="/settings/appearance" replace />} />
            <Route path="/account/organization" element={<Navigate to="/settings/school-profile" replace />} />
            <Route path="/account/audit-logs"   element={<Navigate to="/settings/audit-logs" replace />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            {USE_MOCKS && <Route path="/activity" element={<ActivityPage />} />}
            {USE_MOCKS && <Route path="/audit" element={<AuditLogPage />} />}

            {/* ── Fees & Finance ────────────────────────────────────── */}
            <Route path="/finance"          element={<Suspense fallback={<PageSkeleton />}><FinanceHubPage /></Suspense>} />
            <Route path="/finance/collect"  element={<Suspense fallback={<PageSkeleton variant="detail" />}><CollectFeePage /></Suspense>} />
            <Route path="/finance/payments" element={<Suspense fallback={<PageSkeleton variant="list" />}><PaymentsPage /></Suspense>} />
            <Route path="/finance/structure" element={<Suspense fallback={<PageSkeleton variant="detail" />}><FeeStructurePage /></Suspense>} />
            <Route path="/finance/assign"   element={<Suspense fallback={<PageSkeleton variant="list" />}><AssignFeesPage /></Suspense>} />
            <Route path="/finance/dues"     element={<Suspense fallback={<PageSkeleton variant="list" />}><DuesPage /></Suspense>} />
            <Route path="/finance/reconciliation" element={<Suspense fallback={<PageSkeleton variant="list" />}><ReconciliationPage /></Suspense>} />
            <Route path="/finance/expenses" element={<Suspense fallback={<PageSkeleton variant="list" />}><ExpensesPage /></Suspense>} />
            <Route path="/finance/reports"  element={<Suspense fallback={<PageSkeleton />}><FinanceReportsPage /></Suspense>} />
            <Route path="/finance/settings" element={<Suspense fallback={<PageSkeleton variant="form" />}><FinanceSettingsPage /></Suspense>} />
            {/* Reports & Analytics */}
            <Route path="/reports"                    element={<Suspense fallback={<PageSkeleton variant="dashboard" />}><ReportsOverviewPage /></Suspense>} />
            <Route path="/reports/library"            element={<Suspense fallback={<PageSkeleton variant="list" />}><ReportsLibraryPage /></Suspense>} />
            <Route path="/reports/run/:reportId"      element={<Suspense fallback={<PageSkeleton variant="detail" />}><RunReportPage /></Suspense>} />
            <Route path="/reports/builder/:savedId?"  element={<Suspense fallback={<PageSkeleton variant="form" />}><ReportBuilderPage /></Suspense>} />
            <Route path="/reports/certificates"       element={<Suspense fallback={<PageSkeleton variant="detail" />}><CertificatesPage /></Suspense>} />
            <Route path="/reports/mine"               element={<Suspense fallback={<PageSkeleton variant="list" />}><MyReportsPage /></Suspense>} />
            {/* Communication */}
            <Route path="/communication" element={<Suspense fallback={<PageSkeleton variant="dashboard" />}><CommunicationHubPage /></Suspense>} />
            <Route path="/communication/notices" element={<Suspense fallback={<PageSkeleton variant="list" />}><CommNoticesPage /></Suspense>} />
            <Route path="/communication/compose" element={<Suspense fallback={<PageSkeleton variant="form" />}><ComposePage /></Suspense>} />
            <Route path="/communication/calendar" element={<Suspense fallback={<PageSkeleton variant="dashboard" />}><SchoolCalendarPage /></Suspense>} />
            <Route path="/communication/events/:id" element={<Suspense fallback={<PageSkeleton variant="detail" />}><EventDetailsPage /></Suspense>} />
            <Route path="/communication/holidays" element={<Suspense fallback={<PageSkeleton variant="dashboard" />}><HolidaysPage /></Suspense>} />
            <Route path="/communication/inbox" element={<Suspense fallback={<PageSkeleton variant="list" />}><InboxPage /></Suspense>} />
            <Route path="/communication/campaigns" element={<Suspense fallback={<PageSkeleton variant="dashboard" />}><CampaignsPage /></Suspense>} />
            <Route path="/communication/automations" element={<Suspense fallback={<PageSkeleton variant="list" />}><AutomationsPage /></Suspense>} />
            <Route path="/communication/surveys" element={<Suspense fallback={<PageSkeleton variant="dashboard" />}><SurveysPage /></Suspense>} />
            {/* The server-backed billing screens still work by URL; the sidebar leads to Finance. */}
            <Route path="/billing"                  element={<BillingPage />} />
            <Route path="/billing/fees"              element={<BillingStudentFeesPage />} />
            <Route path="/billing/invoices"          element={<BillingInvoicesPage />} />
            <Route path="/billing/invoices/:id"      element={<BillingInvoiceDetailsPage />} />
            <Route path="/billing/payments"          element={<BillingPaymentsPage />} />
            <Route path="/billing/expenses"          element={<BillingExpensesPage />} />
            <Route path="/billing/payroll"           element={<BillingPayrollPage />} />
            <Route path="/billing/vendors"           element={<BillingVendorsPage />} />
            <Route path="/billing/reports"           element={<BillingReportsPage />} />
            <Route path="/billing/settings"          element={<BillingSettingsPage />} />
            <Route path="/billing/receipts/:id"      element={<BillingReceiptDetailsPage />} />
            <Route path="/404" element={<NotFoundPage />} />
            <Route path="/403" element={<ForbiddenPage />} />
            <Route path="/error" element={<ServerErrorPage />} />
            <Route path="/offline" element={<OfflinePage />} />
            <Route path="/feature-disabled" element={<FeatureDisabledPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        )}
       </Route>
      </Route>
      <Route path="*" element={<Navigate to={isTeacher ? "/teacher/today" : "/dashboard"} replace />} />
    </Routes>
  );
}
