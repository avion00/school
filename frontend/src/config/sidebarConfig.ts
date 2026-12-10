import {
  Bell,
  BellRing,
  BookOpen,
  Award,
  BarChart2,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  ChartColumn,
  CircleHelp,
  CircleUser,
  ClipboardList,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Flag,
  FolderOpen,
  GraduationCap,
  HandCoins,
  HeartHandshake,
  Layers,
  LayoutDashboard,
  Library,
  Lock,
  LogOut,
  Megaphone,
  MessageSquare,
  NotebookPen,
  PenLine,
  Radio,
  Receipt,
  Repeat2,
  Settings,
  SlidersHorizontal,
  ShieldCheck,
  Table2,
  TrendingDown,
  TrendingUp,
  UserCheck,
  UserPlus,
  UserRound,
  UserCog,
  Users,
  UsersRound,
  Wallet,
  Wand2,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Permission code required to see the item (see lib/auth hasPermission). */
  perm?: string;
  /** Where the item leads for someone who can't open `to` (e.g. a parent: the list, not the overview). */
  fallback?: string;
  /** "logout" renders a sign-out button instead of a link. */
  kind?: "link" | "logout";
  /** Extra paths that should highlight this item (beats the longest-prefix rule), e.g. detail pages. */
  activeOn?: RegExp;
  children?: Omit<NavItem, "children">[];
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/**
 * All role-based sidebar configs in one place. The admin nav has four short
 * groups; every admin route stays reachable, deeper pages sit under
 * expandable items. One admin tree serves every staff
 * role: PortalLayout hides what the current user can't open, using the same
 * table as the route guard (lib/access/routes).
 */

export const schoolAdminSidebar: NavGroup[] = [
  {
    label: "Menu",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    ],
  },
  {
    label: "People",
    items: [
      {
        to: "/students", label: "Students", icon: GraduationCap,
        children: [
          { to: "/students",           label: "Overview",     icon: LayoutDashboard },
          // Profile and edit pages belong to the list.
          { to: "/students/list",      label: "All Students", icon: Users, activeOn: /^\/students\/(?!list$|new$|import$|promotion$|id-cards$|admission-form)[^/]+(\/edit)?$/ },
          { to: "/students/new",       label: "Add Student",  icon: UserPlus },
          { to: "/students/import",    label: "Bulk Import",  icon: FileSpreadsheet },
          { to: "/students/promotion", label: "Promotion",    icon: TrendingUp },
          { to: "/students/id-cards",  label: "ID Cards",     icon: CreditCard },
        ],
      },
      {
        to: "/teachers", label: "Teachers", icon: Users,
        children: [
          { to: "/teachers",             label: "Overview",     icon: LayoutDashboard },
          // Profile, edit and add pages belong to the list.
          { to: "/teachers/list",        label: "All Teachers", icon: Users, activeOn: /^\/teachers\/(?!list$|assignments|attendance|leave|performance|teacher-form)[^/]+(\/edit)?$/ },
          { to: "/teachers/assignments", label: "Assignments",  icon: ClipboardList },
          { to: "/teachers/attendance",  label: "Attendance",   icon: CalendarCheck },
          { to: "/teachers/leave",       label: "Leave",        icon: CalendarClock },
          { to: "/teachers/performance", label: "Performance",  icon: Award },
        ],
      },
      {
        to: "/parents", label: "Parents", icon: UserRound,
        children: [
          { to: "/parents",            label: "Overview",          icon: LayoutDashboard },
          // Profile, edit and add pages belong to the list.
          { to: "/parents/list",       label: "All Parents",       icon: Users, activeOn: /^\/parents\/(?!list$|links|meetings|visits|volunteers|aid)[^/]+(\/edit)?$/ },
          { to: "/parents/meetings",   label: "Meetings",          icon: CalendarDays },
          { to: "/parents/visits",     label: "Visits & Appointments", icon: CalendarClock },
          { to: "/parents/volunteers", label: "Volunteers & Skills",   icon: HeartHandshake },
          { to: "/parents/aid",        label: "Financial Aid",         icon: HandCoins },
        ],
      },
    ],
  },
  {
    label: "Academics",
    items: [
      {
        to: "/academics/classes", label: "Classes", icon: Layers,
        children: [
          { to: "/academics/classes",  label: "All Classes",           icon: Layers },
          { to: "/academics/subjects", label: "Subjects", icon: FileText },
          { to: "/academics/syllabus", label: "Syllabus",              icon: BookOpen },
          { to: "/academics/houses",   label: "Houses",                icon: Flag },
        ],
      },
      {
        to: "/timetable", label: "Timetable", icon: CalendarDays,
        children: [
          { to: "/timetable",               label: "Overview",          icon: LayoutDashboard, activeOn: /^\/timetable\/generate$/ },
          { to: "/timetable/class",         label: "Class Timetable",   icon: Layers },
          { to: "/timetable/teachers",      label: "Teacher Timetable", icon: Users },
          { to: "/timetable/master",        label: "Master View",       icon: Table2 },
          { to: "/timetable/bell-schedule", label: "Bell Schedule",     icon: BellRing },
          { to: "/timetable/adjustments",   label: "Adjustments",       icon: Repeat2 },
          { to: "/timetable/rules",         label: "Rules",             icon: SlidersHorizontal },
        ],
      },
      {
        to: "/attendance", label: "Attendance", icon: CalendarCheck,
        children: [
          { to: "/attendance",          label: "Overview",       icon: LayoutDashboard },
          // Class registers (/attendance/students/:classId/:section) belong to Students by prefix.
          { to: "/attendance/students", label: "Students",       icon: GraduationCap },
          { to: "/attendance/teachers", label: "Teachers",       icon: Users },
          { to: "/attendance/live",     label: "Live Monitor",   icon: Radio },
          { to: "/attendance/alerts",   label: "Alerts",         icon: Bell },
          { to: "/attendance/leave",    label: "Leave Requests", icon: CalendarClock },
          { to: "/attendance/reports",  label: "Reports",        icon: BarChart2 },
          { to: "/attendance/rules",    label: "Rules",          icon: SlidersHorizontal },
        ],
      },
      {
        to: "/exams", label: "Exams & Results", icon: ClipboardList,
        children: [
          { to: "/exams",              label: "Overview",        icon: LayoutDashboard },
          // Exam setup pages belong to Exams; an exam's pages to their section.
          { to: "/exams/list",         label: "Exams",           icon: ClipboardList, activeOn: /^\/exams\/(new|[^/]+\/setup)$/ },
          { to: "/exams/class-tests",  label: "Class Tests",     icon: CalendarCheck },
          { to: "/exams/routine",      label: "Routine",         icon: CalendarDays, activeOn: /^\/exams\/[^/]+\/(routine|seating)$/ },
          { to: "/exams/papers",       label: "Question Papers", icon: FileText, activeOn: /^\/exams\/[^/]+\/papers(\/[^/]+)?$/ },
          { to: "/exams/marks",        label: "Marks",           icon: PenLine, activeOn: /^\/exams\/[^/]+\/marks$/ },
          { to: "/exams/grading",      label: "Grading",         icon: Award },
          { to: "/exams/results",      label: "Results",         icon: BarChart2, activeOn: /^\/exams\/[^/]+\/results$/ },
          { to: "/exams/report-cards", label: "Report Cards",    icon: CreditCard, activeOn: /^\/exams\/[^/]+\/report-cards$/ },
        ],
      },
    ],
  },
  {
    label: "Management",
    items: [
      {
        to: "/finance", label: "Fees & Finance", icon: Wallet,
        children: [
          { to: "/finance",                label: "Overview",       icon: LayoutDashboard },
          { to: "/finance/structure",      label: "Fee Structure",  icon: Layers },
          { to: "/finance/assign",         label: "Assign Fees",    icon: UserCheck },
          { to: "/finance/collect",        label: "Collect Fee",    icon: HandCoins },
          { to: "/finance/payments",       label: "Payments",       icon: Receipt },
          { to: "/finance/dues",           label: "Dues",           icon: BellRing },
          { to: "/finance/reconciliation", label: "Reconciliation", icon: Repeat2 },
          { to: "/finance/expenses",       label: "Expenses",       icon: TrendingDown },
          { to: "/finance/reports",        label: "Reports",        icon: BarChart2 },
          { to: "/finance/settings",       label: "Settings",       icon: Settings },
        ],
      },
      {
        to: "/communication", label: "Communication", icon: MessageSquare,
        children: [
          { to: "/communication",             label: "Overview",    icon: LayoutDashboard },
          { to: "/communication/notices",     label: "Notices",     icon: Megaphone },
          { to: "/communication/compose",     label: "Compose",     icon: PenLine },
          // Event details belong to the calendar.
          { to: "/communication/calendar",    label: "Calendar",    icon: CalendarDays, activeOn: /^\/communication\/events\/[^/]+$/ },
          { to: "/communication/holidays",    label: "Holidays",    icon: CalendarClock },
          { to: "/communication/inbox",       label: "Inbox",       icon: MessageSquare },
          { to: "/communication/campaigns",   label: "Campaigns",   icon: Radio },
          { to: "/communication/automations", label: "Automations", icon: Wand2 },
          { to: "/communication/surveys",     label: "Surveys",     icon: ClipboardList },
        ],
      },
      {
        // Open to staff: the library and the tabs show only what each role may see.
        to: "/reports", label: "Reports & Analytics", icon: ChartColumn,
        children: [
          { to: "/reports",         label: "Overview",        icon: LayoutDashboard },
          // Running, building and certificates all start from the library.
          { to: "/reports/library", label: "Reports Library", icon: Library, activeOn: /^\/reports\/(run|builder|certificates)(\/|$)/ },
          { to: "/reports/mine",    label: "My Reports",      icon: FolderOpen },
        ],
      },
      {
        to: "/users", label: "Users & Access", icon: UserCog,
        children: [
          // User details and "Add Users" belong to the list.
          { to: "/users",          label: "Users",               icon: Users,       activeOn: /^\/users\/(?!roles|security)[^/]+$/ },
          { to: "/users/roles",    label: "Roles & Permissions", icon: ShieldCheck },
          { to: "/users/security", label: "Security & Activity", icon: Lock },
        ],
      },
    ],
  },
  {
    label: "Support",
    items: [
      { to: "/help", label: "Help", icon: CircleHelp },
      // One entry: the module has its own grouped navigation.
      { to: "/settings", label: "Settings", icon: Settings },
      { to: "/logout", label: "Logout", icon: LogOut, kind: "logout" },
    ],
  },
];

/** Same nav tree as School Admin — permission gating already narrows it per-user. */
export const adminSidebar: NavGroup[] = schoolAdminSidebar;

/**
 * Student workspace nav — deliberately excludes any admin/teacher tooling
 * (mark attendance, marks entry, class/student/parent management, access
 * control, payroll, all-school finance/reports). Every route lives under
 * /student/* so it never collides with the shared admin routes.
 */
export const studentSidebar: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { to: "/student/today",     label: "Today",     icon: CalendarClock },
      { to: "/student/dashboard", label: "Dashboard", icon: LayoutDashboard },
    ],
  },
  {
    label: "My School",
    items: [
      { to: "/student/profile",    label: "My Profile",    icon: UserRound },
      { to: "/student/attendance", label: "My Attendance", icon: CalendarCheck },
      { to: "/student/timetable",  label: "My Timetable",  icon: CalendarDays },
      { to: "/student/fees",       label: "Fees",          icon: Wallet },
    ],
  },
  {
    label: "Learning",
    items: [
      { to: "/student/assignments", label: "Homework & Assignments", icon: ClipboardList },
      { to: "/student/materials",   label: "Learning Materials",     icon: FolderOpen },
      { to: "/student/results",     label: "Results",                icon: Award },
    ],
  },
  {
    label: "Communication",
    items: [
      { to: "/student/messages", label: "Messages",    icon: MessageSquare },
      { to: "/student/notices",  label: "Notices",     icon: Megaphone },
      { to: "/student/help",     label: "Help Center", icon: CircleHelp },
    ],
  },
  {
    label: "Account",
    items: [{ to: "/student/account", label: "My Account", icon: CircleUser }],
  },
];

/**
 * Teacher workspace nav. Attendance, marks and the exam schedule reuse the
 * staff screens, which the server scopes to the teacher's own sections.
 */
export const teacherSidebar: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { to: "/teacher/today",     label: "Today",     icon: CalendarClock },
      { to: "/teacher/dashboard", label: "Dashboard", icon: LayoutDashboard },
    ],
  },
  {
    label: "My Teaching",
    items: [
      { to: "/teacher/classes",      label: "My Classes",   icon: Layers },
      { to: "/teacher/timetable",    label: "Timetable",    icon: CalendarDays },
      { to: "/teacher/lesson-plans", label: "Lesson Plans", icon: NotebookPen },
      { to: "/teacher/materials",    label: "Materials",    icon: FolderOpen },
      { to: "/academics/classes",    label: "Classes & Sections", icon: Layers },
      { to: "/academics/syllabus",   label: "Syllabus",     icon: BookOpen },
    ],
  },
  {
    label: "Attendance",
    items: [
      { to: "/attendance/daily",   label: "Mark Attendance", icon: CalendarCheck },
      { to: "/attendance/monthly", label: "Monthly Sheet",   icon: BarChart2 },
    ],
  },
  {
    label: "Academics",
    items: [
      { to: "/teacher/assignments", label: "Homework & Assignments", icon: ClipboardList },
      { to: "/exams/marks-entry",   label: "Marks Entry",            icon: Award },
      { to: "/exams/schedule",      label: "Exam Schedule",          icon: CalendarDays },
    ],
  },
  {
    label: "Communication",
    items: [
      { to: "/teacher/messages", label: "Messages",             icon: MessageSquare },
      { to: "/teacher/parents",  label: "Parent Communication", icon: UsersRound },
      { to: "/teacher/notices",  label: "Notices",              icon: Megaphone },
    ],
  },
  {
    label: "Account",
    items: [
      { to: "/teacher/account", label: "My Account", icon: UserRound },
      { to: "/teacher/help",    label: "Help",       icon: CircleHelp },
    ],
  },
];

/** Guardian portal nav: their children, school notices, messages and help. */
export const parentSidebar: NavGroup[] = [
  {
    label: "Overview",
    items: [{ to: "/parent", label: "My Children", icon: Users }],
  },
  {
    label: "Communication",
    items: [
      { to: "/parent/messages", label: "Messages",    icon: MessageSquare },
      { to: "/parent/notices",  label: "Notices",     icon: Megaphone },
      { to: "/parent/help",     label: "Help Center", icon: CircleHelp },
    ],
  },
  {
    label: "Account",
    items: [{ to: "/parent/account", label: "My Account", icon: CircleUser }],
  },
];
