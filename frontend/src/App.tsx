import {
  BookOpen,
  Building2,
  Bus,
  Loader2,
} from "lucide-react";
import { Navigate, Route, Routes } from "react-router-dom";

import { RequireClass } from "@/components/access/RequirePermission";
import { AppLayout } from "@/components/AppLayout";
import { HomeRedirect } from "@/components/HomeRedirect";
import { LegacyStudentRedirect } from "@/components/student/LegacyStudentRedirect";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { StudentLayout } from "@/components/StudentLayout";
import { TeacherLayout } from "@/components/TeacherLayout";
import { ParentLayout } from "@/components/ParentLayout";
import { useAuth } from "@/lib/auth";
import { lazyModule, lazyNamed } from "@/lib/lazyRoute";
import { registerRoutes } from "@/lib/routePreload";
import { ComingSoonPage } from "@/routes/ComingSoonPage";
import { AttendanceRulesRedirect } from "@/routes/attendance/AttendanceRulesRedirect";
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
const LegalPage = lazyNamed(() => import("@/routes/legal/LegalPage"), "LegalPage");
const PlatformDashboardPage = lazyNamed(() => import("@/routes/platform/PlatformPages"), "PlatformDashboardPage");
const PlatformSchoolsPage = lazyNamed(() => import("@/routes/platform/PlatformPages"), "PlatformSchoolsPage");
const PlatformSchoolPage = lazyNamed(() => import("@/routes/platform/PlatformPages"), "PlatformSchoolPage");
const PlatformSoonPage = lazyNamed(() => import("@/routes/platform/PlatformPages"), "PlatformSoonPage");
const PlatformAccountPage = lazyNamed(() => import("@/routes/platform/PlatformAccountPage"), "PlatformAccountPage");
const CreateSchoolPage = lazyNamed(() => import("@/routes/platform/CreateSchoolPage"), "CreateSchoolPage");
const PlatformStudentsPage = lazyNamed(() => import("@/routes/platform/PlatformPeoplePages"), "PlatformStudentsPage");
const PlatformTeachersPage = lazyNamed(() => import("@/routes/platform/PlatformPeoplePages"), "PlatformTeachersPage");
const PlatformParentsPage = lazyNamed(() => import("@/routes/platform/PlatformPeoplePages"), "PlatformParentsPage");
const PlatformUsersPage = lazyNamed(() => import("@/routes/platform/PlatformPeoplePages"), "PlatformUsersPage");
const PlatformSupportPage = lazyNamed(() => import("@/routes/platform/PlatformSupportPages"), "PlatformSupportPage");
const PlatformSupportTicketPage = lazyNamed(() => import("@/routes/platform/PlatformSupportPages"), "PlatformSupportTicketPage");
const BillingOverviewPage = lazyNamed(() => import("@/routes/platform/billing/BillingOverviewPage"), "BillingOverviewPage");
const PlansPage = lazyNamed(() => import("@/routes/platform/billing/PlansPage"), "PlansPage");
const PlanEditorPage = lazyNamed(() => import("@/routes/platform/billing/PlanEditorPage"), "PlanEditorPage");
const SubscriptionsPage = lazyNamed(() => import("@/routes/platform/billing/SubscriptionsPage"), "SubscriptionsPage");
const SubscriptionDetailPage = lazyNamed(() => import("@/routes/platform/billing/SubscriptionDetailPage"), "SubscriptionDetailPage");
const InvoicesPage = lazyNamed(() => import("@/routes/platform/billing/InvoicesPage"), "InvoicesPage");
const InvoiceDetailPage = lazyNamed(() => import("@/routes/platform/billing/InvoiceDetailPage"), "InvoiceDetailPage");
const PlatformPaymentsPage = lazyNamed(() => import("@/routes/platform/billing/PaymentsPage"), "PaymentsPage");
const BillingSoonPage = lazyNamed(() => import("@/routes/platform/billing/BillingSoonPage"), "BillingSoonPage");
const PlatformSettingsHomePage = lazyNamed(() => import("@/routes/platform/settings/PlatformSettingsHomePage"), "PlatformSettingsHomePage");
const PlatformSettingsSectionPage = lazyNamed(() => import("@/routes/platform/settings/PlatformSettingsSectionPage"), "PlatformSettingsSectionPage");
const SP = lazyModule(() => import("@/portals/StudentPortal"));
// The student app (/s/*) on demo data.
const StudentHomePage = lazyNamed(() => import("@/routes/student-app/StudentHomePage"), "StudentHomePage");
const StudentTimetableApp = lazyNamed(() => import("@/routes/student-app/StudentTimetablePage"), "StudentTimetablePage");
const StudentIdPage = lazyNamed(() => import("@/routes/student-app/StudentProfilePage"), "StudentProfilePage");
const StudentMorePage = lazyNamed(() => import("@/routes/student-app/StudentMorePages"), "StudentMorePage");
const StudentNotificationsPage = lazyNamed(() => import("@/routes/student-app/StudentMorePages"), "StudentNotificationsPage");
const StudentSettingsPage = lazyNamed(() => import("@/routes/student-app/StudentMorePages"), "StudentSettingsPage");
const StudentFallbackPage = lazyNamed(() => import("@/routes/student-app/StudentMorePages"), "StudentFallbackPage");
const StudentHomeworkPage = lazyNamed(() => import("@/routes/student-app/StudentHomeworkPage"), "StudentHomeworkPage");
const StudentHomeworkDetailPage = lazyNamed(() => import("@/routes/student-app/StudentHomeworkDetailPage"), "StudentHomeworkDetailPage");
const StudentHomeworkSubmitPage = lazyNamed(() => import("@/routes/student-app/StudentHomeworkSubmitPage"), "StudentHomeworkSubmitPage");
const StudentResultsPage = lazyNamed(() => import("@/routes/student-app/StudentResultsPage"), "StudentResultsPage");
const StudentResultDetailPage = lazyNamed(() => import("@/routes/student-app/StudentResultDetailPage"), "StudentResultDetailPage");
const StudentSubjectResultPage = lazyNamed(() => import("@/routes/student-app/StudentSubjectResultPage"), "StudentSubjectResultPage");
const StudentReportCardPage = lazyNamed(() => import("@/routes/student-app/StudentReportCardPage"), "StudentReportCardPage");
const StudentExamsPage = lazyNamed(() => import("@/routes/student-app/StudentExamsPage"), "StudentExamsPage");
const StudentAttendanceApp = lazyNamed(() => import("@/routes/student-app/StudentAttendancePage"), "StudentAttendancePage");
const StudentNoticesApp = lazyNamed(() => import("@/routes/student-app/StudentNoticesPage"), "StudentNoticesPage");
const StudentSearchPage = lazyNamed(() => import("@/routes/student-app/StudentSearchPage"), "StudentSearchPage");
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
const ServerHelpDeskPage = lazyNamed(() => import("@/routes/HelpDeskPage"), "HelpDeskPage");
const HelpTicketCreatePage = lazyNamed(() => import("@/routes/HelpTicketCreatePage"), "HelpTicketCreatePage");
const HelpTicketDetailsPage = lazyNamed(() => import("@/routes/HelpTicketDetailsPage"), "HelpTicketDetailsPage");
const HelpPage = lazyNamed(() => import("@/routes/help/HelpPage"), "HelpPage");
const HelpTicketPage = lazyNamed(() => import("@/routes/help/HelpTicketPage"), "HelpTicketPage");
// Demo data has the notification centre; a server keeps its own inbox page.
const NotificationsPage = USE_MOCKS
  ? lazyNamed(() => import("@/routes/NotificationsPage"), "NotificationsPage")
  : lazyNamed(() => import("@/routes/ServerNotificationsPage"), "ServerNotificationsPage");
const SearchPage = lazyNamed(() => import("@/routes/SearchPage"), "SearchPage");
const ActivityPage = lazyNamed(() => import("@/routes/ActivityPage"), "ActivityPage");
const AuditLogPage = lazyNamed(() => import("@/routes/AuditLogPage"), "AuditLogPage");
// Server mode keeps the screens wired to the backend; demo data uses the Settings module.
const ServerSettingsPage = lazyNamed(() => import("@/routes/SettingsPage"), "SettingsPage");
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
// Parents: the old server pages (routes/ParentDetailsPage, ParentFormPage) return with the profile in Part 2.
const ParentsOverviewPage = lazyNamed(() => import("@/routes/parents/ParentsOverviewPage"), "ParentsOverviewPage");
const ParentListPage = lazyNamed(() => import("@/routes/parents/ParentListPage"), "ParentListPage");
const ParentsComingNextPage = lazyNamed(() => import("@/routes/parents/ParentsComingNextPage"), "ParentsComingNextPage");
const VisitsPage = lazyNamed(() => import("@/routes/parents/VisitsPage"), "VisitsPage");
const VolunteersPage = lazyNamed(() => import("@/routes/parents/VolunteersPage"), "VolunteersPage");
const AidPage = lazyNamed(() => import("@/routes/parents/AidPage"), "AidPage");
const MeetingsPage = lazyNamed(() => import("@/routes/parents/MeetingsPage"), "MeetingsPage");
const AidApplicationPage = lazyNamed(() => import("@/routes/parents/AidApplicationPage"), "AidApplicationPage");
const PrintableParentFormPage = lazyNamed(() => import("@/routes/PrintableParentFormPage"), "PrintableParentFormPage");
const TimetableHubPage = lazyNamed(() => import("@/routes/timetable/TimetableHubPage"), "TimetableHubPage");
const ClassTimetablePage = lazyNamed(() => import("@/routes/timetable/ClassTimetablePage"), "ClassTimetablePage");
const ClassTimetableRedirect = lazyNamed(() => import("@/routes/timetable/ClassTimetablePage"), "ClassTimetableRedirect");
const GenerateTimetablePage = lazyNamed(() => import("@/routes/timetable/GenerateTimetablePage"), "GenerateTimetablePage");
const AdjustmentsPage = lazyNamed(() => import("@/routes/timetable/AdjustmentsPage"), "AdjustmentsPage");
const TeacherTimetablePage = lazyNamed(() => import("@/routes/timetable/TeacherTimetablePage"), "TeacherTimetablePage");
const BellSchedulePage = lazyNamed(() => import("@/routes/timetable/BellSchedulePage"), "BellSchedulePage");
const MasterTimetablePage = lazyNamed(() => import("@/routes/timetable/MasterTimetablePage"), "MasterTimetablePage");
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
const AllClassesPage = lazyNamed(() => import("@/routes/academics/AllClassesPage"), "AllClassesPage");
const ClassDetailPage = lazyNamed(() => import("@/routes/academics/ClassDetailPage"), "ClassDetailPage");
const SectionDetailPage = lazyNamed(() => import("@/routes/academics/SectionDetailPage"), "SectionDetailPage");
const SubjectsCurriculumPage = lazyNamed(() => import("@/routes/academics/SubjectsCurriculumPage"), "SubjectsCurriculumPage");
const SyllabusPage = lazyNamed(() => import("@/routes/academics/SyllabusPage"), "SyllabusPage");
const HousesPage = lazyNamed(() => import("@/routes/academics/HousesPage"), "HousesPage");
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
const LetterTemplatesPage = lazyNamed(() => import("@/routes/reports/LetterTemplatesPage"), "LetterTemplatesPage");
const LetterTemplateEditorPage = lazyNamed(() => import("@/routes/reports/LetterTemplateEditorPage"), "LetterTemplateEditorPage");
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
  ["exam-grading", "/exams/grading"],
  ["fees", "/finance/settings"],
];

/** The Settings module's routes. The portals get the same pages; each person sees only their sections. */
function settingsRoutes(staff: boolean) {
  return (
    <>
      <Route path="/settings" element={<SettingsSectionPage />} />
      <Route path="/settings/:section" element={<SettingsSectionPage />} />
      <Route path="/settings/:section/:sub" element={<SettingsSectionPage />} />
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
        <Route path="/legal/:doc" element={<LegalPage />} />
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

  const routes = (
    <>
      <Route path="/login" element={<SignIn />} />
      {MOCK_AUTH && <Route path="/forgot-password" element={<ForgotPasswordPage />} />}
      <Route path="/legal/:doc" element={<LegalPage />} />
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
            <Route path="/platform/students" element={<PlatformStudentsPage />} />
            <Route path="/platform/teachers" element={<PlatformTeachersPage />} />
            <Route path="/platform/parents" element={<PlatformParentsPage />} />
            <Route path="/platform/users" element={<PlatformUsersPage />} />
            <Route path="/platform/account" element={<PlatformAccountPage />} />
            <Route path="/platform/support" element={<PlatformSupportPage />} />
            <Route path="/platform/support/:schoolId/:id" element={<PlatformSupportTicketPage />} />
            <Route path="/platform/billing" element={<BillingOverviewPage />} />
            <Route path="/platform/billing/plans" element={<PlansPage />} />
            <Route path="/platform/billing/plans/:id" element={<PlanEditorPage />} />
            <Route path="/platform/billing/subscriptions" element={<SubscriptionsPage />} />
            <Route path="/platform/billing/subscriptions/:id" element={<SubscriptionDetailPage />} />
            <Route path="/platform/billing/invoices" element={<InvoicesPage />} />
            <Route path="/platform/billing/invoices/:id" element={<InvoiceDetailPage />} />
            <Route path="/platform/billing/payments" element={<PlatformPaymentsPage />} />
            <Route path="/platform/billing/dunning" element={<BillingSoonPage />} />
            <Route path="/platform/billing/coupons" element={<BillingSoonPage />} />
            <Route path="/platform/billing/settings" element={<BillingSoonPage />} />
            <Route path="/platform/settings" element={<PlatformSettingsHomePage />} />
            <Route path="/platform/settings/:section" element={<PlatformSettingsSectionPage />} />
            <Route path="/platform/:page" element={<PlatformSoonPage />} />
          </Route>
        </Route>
      )}
      <Route element={<ProtectedRoute />}>
       <Route element={<SchoolGate />}>
        {user?.is_student ? (
          <Route element={<StudentLayout />}>
            {USE_MOCKS && <Route path="/student"               element={<StudentHomePage />} />}
            {USE_MOCKS && <Route path="/student/timetable"     element={<FeatureGate flag="student.timetable"><StudentTimetableApp /></FeatureGate>} />}
            {USE_MOCKS && <Route path="/student/homework"      element={<FeatureGate flag="student.homework"><StudentHomeworkPage /></FeatureGate>} />}
            {USE_MOCKS && <Route path="/student/homework/:id"  element={<FeatureGate flag="student.homework"><StudentHomeworkDetailPage /></FeatureGate>} />}
            {USE_MOCKS && <Route path="/student/homework/:id/submit" element={<FeatureGate flag="student.homework"><StudentHomeworkSubmitPage /></FeatureGate>} />}
            {USE_MOCKS && <Route path="/student/results"       element={<FeatureGate flag="student.results"><StudentResultsPage /></FeatureGate>} />}
            {USE_MOCKS && <Route path="/student/results/:examId" element={<FeatureGate flag="student.results"><StudentResultDetailPage /></FeatureGate>} />}
            {USE_MOCKS && <Route path="/student/results/:examId/report-card" element={<FeatureGate flag="student.results"><StudentReportCardPage /></FeatureGate>} />}
            {USE_MOCKS && <Route path="/student/results/:examId/:subjectId" element={<FeatureGate flag="student.results"><StudentSubjectResultPage /></FeatureGate>} />}
            {USE_MOCKS && <Route path="/student/exams"         element={<StudentExamsPage />} />}
            {USE_MOCKS && <Route path="/student/attendance"    element={<FeatureGate flag="student.attendance"><StudentAttendanceApp /></FeatureGate>} />}
            {USE_MOCKS && <Route path="/student/notices"       element={<FeatureGate flag="student.notices"><StudentNoticesApp /></FeatureGate>} />}
            {USE_MOCKS && <Route path="/student/search"        element={<StudentSearchPage />} />}
            {USE_MOCKS && <Route path="/student/more"          element={<StudentMorePage />} />}
            {USE_MOCKS && <Route path="/student/profile"       element={<StudentIdPage />} />}
            {USE_MOCKS && <Route path="/student/notifications" element={<StudentNotificationsPage />} />}
            {USE_MOCKS && <Route path="/student/settings"      element={<StudentSettingsPage />} />}
            {!USE_MOCKS && <Route path="/student/dashboard"   element={<SP.StudentDashboardPage />} />}
            {!USE_MOCKS && <Route path="/student/today"       element={<SP.StudentTodayPage />} />}
            {!USE_MOCKS && <Route path="/student/profile"     element={<SP.StudentProfilePage />} />}
            {!USE_MOCKS && <Route path="/student/attendance"  element={<SP.StudentAttendancePage />} />}
            {!USE_MOCKS && <Route path="/student/timetable"   element={<SP.StudentTimetablePage />} />}
            {!USE_MOCKS && <Route path="/student/assignments" element={<SP.StudentAssignmentsPage />} />}
            {!USE_MOCKS && <Route path="/student/materials"   element={<SP.StudentMaterialsPage />} />}
            {!USE_MOCKS && <Route path="/student/results"     element={<SP.StudentResultsPage />} />}
            {!USE_MOCKS && <Route path="/student/fees"        element={<SP.StudentFeesPage />} />}
            {!USE_MOCKS && <Route path="/student/notices"     element={<SP.StudentNoticesPage />} />}
            {!USE_MOCKS && <Route path="/student/messages/:conversationId?" element={<PortalMessages base="/student/messages" tabs={["All", "Unread", "Teachers", "Groups"]} />} />}
            {!USE_MOCKS && <Route path="/student/help"        element={<SP.StudentHelpPage />} />}
            {!USE_MOCKS && <Route path="/student/account"     element={<SP.StudentAccountPage />} />}
            <Route path="/s/*"                 element={<LegacyStudentRedirect />} />
            {USE_MOCKS && <Route path="/student/dashboard"   element={<Navigate to="/student" replace />} />}
            {USE_MOCKS && <Route path="/student/today"       element={<Navigate to="/student" replace />} />}
            {USE_MOCKS && <Route path="/student/assignments" element={<Navigate to="/student/homework" replace />} />}
            {USE_MOCKS && <Route path="/student/account"     element={<Navigate to="/student/settings" replace />} />}
            {!USE_MOCKS && <Route path="/student"            element={<Navigate to="/student/dashboard" replace />} />}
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
            <Route path="*" element={USE_MOCKS ? <StudentFallbackPage /> : <NotFoundPage />} />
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
            <Route path="/academics/classes"         element={<AllClassesPage />} />
            <Route path="/academics/classes/:classId" element={<ClassDetailPage />} />
            <Route path="/academics/classes/:classId/sections/:sectionId" element={<RequireClass permission="academics.view"><SectionDetailPage /></RequireClass>} />
            <Route path="/academics/syllabus"        element={<SyllabusPage />} />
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
            <Route path="/students"                      element={<StudentsHubPage />} />
            <Route path="/students/list"                 element={<StudentListPage />} />
            <Route path="/students/new"               element={<StudentCreatePage />} />
            <Route path="/students/admission-form/print" element={<PrintableAdmissionFormPage />} />
            <Route path="/students/import"               element={<StudentImportPage />} />
            <Route path="/students/promotion"            element={<StudentPromotionPage />} />
            <Route path="/students/id-cards"             element={<StudentIdCardsPage />} />
            <Route path="/students/:id"               element={<StudentProfilePage />} />
            <Route path="/students/:id/edit"          element={<StudentEditPage />} />
            {/* ── Users & Access ───────────────────────────────────── */}
            <Route path="/users"                  element={<UsersListPage />} />
            <Route path="/users/new"              element={<AddUsersPage />} />
            <Route path="/users/roles/:roleId?"   element={<RolesPage />} />
            <Route path="/users/security"         element={<SecurityActivityPage />} />
            <Route path="/users/:id"              element={<UserDetailsPage />} />
            <Route path="/access-control"  element={<Navigate to="/users" replace />} />
            <Route path="/roles"           element={<Navigate to="/users/roles" replace />} />
            <Route path="/permissions"     element={<Navigate to="/users/roles" replace />} />

            {/* ── People ────────────────────────────────────────────── */}
            <Route path="/teachers"                          element={<TeachersHubPage />} />
            <Route path="/teachers/list"                     element={<TeacherListPage />} />
            <Route path="/teachers/assignments"              element={<TeacherAssignmentsPage />} />
            <Route path="/teachers/attendance"               element={<Navigate to="/attendance/teachers" replace />} />
            <Route path="/teachers/leave"                    element={<TeacherLeavePage />} />
            <Route path="/teachers/performance"              element={<TeacherPerformancePage />} />
            <Route path="/teachers/new"                      element={<TeacherCreatePage />} />
            <Route path="/teachers/teacher-form/print"       element={<PrintableTeacherFormPage />} />
            <Route path="/teachers/:id"                      element={<TeacherProfilePage />} />
            <Route path="/teachers/:id/edit"                 element={<TeacherEditPage />} />
            <Route path="/parents"                          element={<ParentsOverviewPage />} />
            <Route path="/parents/list"                     element={<ParentListPage />} />
            <Route path="/parents/parent-form/print"        element={<PrintableParentFormPage />} />
            <Route path="/parents/visits"                   element={<VisitsPage />} />
            <Route path="/parents/volunteers"               element={<VolunteersPage />} />
            <Route path="/parents/aid"                      element={<AidPage />} />
            <Route path="/parents/aid/:id"                  element={<AidApplicationPage />} />
            <Route path="/parents/meetings"                 element={<MeetingsPage />} />
            {/* Removed pages: old links land on the Parents overview instead of a "profile". */}
            {["families", "consents", "pickup", "requests", "engagement", "committees", "app-preview"].map((p) => (
              <Route key={p} path={`/parents/${p}`} element={<Navigate to="/parents" replace />} />
            ))}
            {["links", "new", ":id", ":id/edit"].map((p) => (
              <Route key={p} path={`/parents/${p}`} element={<ParentsComingNextPage />} />
            ))}

            {/* ── Academics ─────────────────────────────────────────── */}
            <Route path="/academics"                 element={<Navigate to="/academics/classes" replace />} />
            <Route path="/academics/classes"         element={<AllClassesPage />} />
            <Route path="/academics/classes/:classId" element={<ClassDetailPage />} />
            <Route path="/academics/classes/:classId/sections/:sectionId" element={<RequireClass permission="academics.view"><SectionDetailPage /></RequireClass>} />
            <Route path="/academics/subjects"        element={<SubjectsCurriculumPage />} />
            <Route path="/academics/syllabus"        element={<SyllabusPage />} />
            <Route path="/academics/houses"          element={<HousesPage />} />
            {/* The old Classes and Subjects pages now live in Academics. */}
            <Route path="/classes/*"                 element={<Navigate to="/academics/classes" replace />} />
            <Route path="/subjects/*"                element={<Navigate to="/academics/subjects" replace />} />
            {/* The old Class Routine is replaced by the Timetable module. */}
            <Route path="/class-routine/*"           element={<Navigate to="/timetable" replace />} />
            <Route path="/timetable"                 element={<TimetableHubPage />} />
            <Route path="/timetable/class"           element={<ClassTimetableRedirect />} />
            <Route path="/timetable/generate"        element={<GenerateTimetablePage />} />
            <Route path="/timetable/adjustments"     element={<AdjustmentsPage />} />
            <Route path="/timetable/teachers"        element={<TeacherTimetablePage />} />
            <Route path="/timetable/master"          element={<MasterTimetablePage />} />
            <Route path="/timetable/bell-schedule"   element={<BellSchedulePage />} />
            <Route path="/timetable/class/:classId/:sectionId?" element={<RequireClass permission="timetable.view"><ClassTimetablePage /></RequireClass>} />
            <Route path="/timetable/rules"           element={<Navigate to="/settings/timetable/teachers-classes" replace />} />
            <Route path="/exam"                      element={<Navigate to="/exams" replace />} />
            <Route path="/exams"                     element={<ExamHubPage />} />
            <Route path="/exams/list"                element={<ExamsListPage />} />
            <Route path="/exams/new"                 element={<ExamSetupPage />} />
            <Route path="/exams/:examId/papers" element={<PapersBoardPage />} />
            <Route path="/exams/:examId/papers/:paperId" element={<PaperReviewPage />} />
            <Route path="/exams/:examId/routine" element={<RoutinePage />} />
            <Route path="/exams/:examId/seating" element={<SeatingPage />} />
            <Route path="/exams/class-tests" element={<ClassTestsPage />} />
            <Route path="/exams/:examId/marks" element={<MarksPage />} />
            <Route path="/exams/grading" element={<GradingPage />} />
            <Route path="/exams/:examId/results" element={<ResultsPage />} />
            <Route path="/exams/:examId/report-cards" element={<ReportCardsPage />} />
            <Route path="/exams/:examId/setup"       element={<ExamSetupPage />} />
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
            <Route path="/attendance"                                element={<AttendanceHubPage />} />
            <Route path="/attendance/students"                       element={<StudentAttendancePage />} />
            {/* Attendance → Teachers is the Teacher module's attendance page (same component). */}
            <Route path="/attendance/teachers"                       element={<TeacherAttendanceOverviewPage />} />
            <Route path="/attendance/students/:classId/:sectionId"   element={<RequireClass permission="attendance.view"><ClassRegisterPage /></RequireClass>} />
            <Route path="/attendance/live"                           element={<LiveMonitorPage />} />
            <Route path="/attendance/alerts"                         element={<AlertsPage />} />
            <Route path="/attendance/leave"                          element={<StudentLeavePage />} />
            <Route path="/attendance/rules"                          element={<AttendanceRulesRedirect />} />
            <Route path="/attendance/reports"                        element={<AttendanceReportsPage />} />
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
            <Route path="/help"              element={USE_MOCKS ? <HelpPage /> : <ServerHelpDeskPage />} />
            <Route path="/help/tickets/new"  element={USE_MOCKS ? <Navigate to="/help?log=1" replace /> : <HelpTicketCreatePage />} />
            <Route path="/help/tickets/:id"  element={USE_MOCKS ? <HelpTicketPage /> : <HelpTicketDetailsPage />} />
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
            <Route path="/finance"          element={<FinanceHubPage />} />
            <Route path="/finance/collect"  element={<CollectFeePage />} />
            <Route path="/finance/payments" element={<PaymentsPage />} />
            <Route path="/finance/structure" element={<FeeStructurePage />} />
            <Route path="/finance/assign"   element={<AssignFeesPage />} />
            <Route path="/finance/dues"     element={<DuesPage />} />
            <Route path="/finance/reconciliation" element={<ReconciliationPage />} />
            <Route path="/finance/expenses" element={<ExpensesPage />} />
            <Route path="/finance/reports"  element={<FinanceReportsPage />} />
            <Route path="/finance/settings" element={<FinanceSettingsPage />} />
            {/* Reports & Analytics */}
            <Route path="/reports"                    element={<ReportsOverviewPage />} />
            <Route path="/reports/library"            element={<ReportsLibraryPage />} />
            <Route path="/reports/run/:reportId"      element={<RunReportPage />} />
            <Route path="/reports/builder/:savedId?"  element={<ReportBuilderPage />} />
            <Route path="/reports/certificates"       element={<CertificatesPage />} />
            <Route path="/reports/templates"          element={<LetterTemplatesPage />} />
            <Route path="/reports/templates/:id"      element={<LetterTemplateEditorPage />} />
            <Route path="/reports/mine"               element={<MyReportsPage />} />
            {/* Communication */}
            <Route path="/communication" element={<CommunicationHubPage />} />
            <Route path="/communication/notices" element={<CommNoticesPage />} />
            <Route path="/communication/compose" element={<ComposePage />} />
            <Route path="/communication/calendar" element={<SchoolCalendarPage />} />
            <Route path="/communication/events/:id" element={<EventDetailsPage />} />
            <Route path="/communication/holidays" element={<HolidaysPage />} />
            <Route path="/communication/inbox" element={<InboxPage />} />
            <Route path="/communication/campaigns" element={<CampaignsPage />} />
            <Route path="/communication/automations" element={<AutomationsPage />} />
            <Route path="/communication/surveys" element={<SurveysPage />} />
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
    </>
  );
  // The same table tells the preloader which code each address needs.
  registerRoutes(routes.props.children);

  return <Routes>{routes.props.children}</Routes>;
}
