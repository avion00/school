/**
 * Pages a person can start on after signing in. Each belongs to one app shell:
 * the staff app or a teacher, student or parent app.
 */
export type AppTree = "staff" | "teacher" | "student" | "parent";

export interface HomePage {
  to: string;
  label: string;
  tree: AppTree;
}

const page = (tree: AppTree, to: string, label: string): HomePage => ({ tree, to, label });

export const HOME_PAGES: HomePage[] = [
  page("staff", "/dashboard", "Dashboard"),
  page("staff", "/students", "Students overview"),
  page("staff", "/students/list", "Student list"),
  page("staff", "/teachers", "Teachers overview"),
  page("staff", "/attendance", "Attendance overview"),
  page("staff", "/attendance/students", "Attendance · Students"),
  page("staff", "/timetable", "Timetable overview"),
  page("staff", "/timetable/teachers", "Teacher Timetable"),
  page("staff", "/exams", "Exams overview"),
  page("staff", "/finance", "Finance overview"),
  page("staff", "/finance/collect", "Collect Fee"),
  page("staff", "/communication", "Communication overview"),
  page("staff", "/communication/inbox", "Inbox"),
  page("staff", "/reports", "Reports overview"),
  page("staff", "/users", "Users & Access"),
  page("teacher", "/teacher/today", "Teacher app · Today"),
  page("teacher", "/teacher/dashboard", "Teacher app · Dashboard"),
  page("teacher", "/teacher/timetable", "Teacher app · Timetable"),
  page("teacher", "/attendance/daily", "Teacher app · Mark Attendance"),
  page("student", "/student/today", "Student app · Today"),
  page("student", "/student/dashboard", "Student app · Dashboard"),
  page("student", "/student/timetable", "Student app · Timetable"),
  page("student", "/student/results", "Student app · Results"),
  page("parent", "/parent", "Parent app · My Children"),
  page("parent", "/parent/notices", "Parent app · Notices"),
  page("parent", "/parent/messages", "Parent app · Messages"),
];

export const DEFAULT_HOME: Record<AppTree, string> = { staff: "/dashboard", teacher: "/teacher/today", student: "/student/dashboard", parent: "/parent" };

/** The pages a role can start on (`canOpen` answers for the staff app's permissions). */
export function homePagesFor(roleIds: string[], canOpen: (path: string) => boolean): HomePage[] {
  const only = (tree: AppTree) => HOME_PAGES.filter((p) => p.tree === tree);
  if (roleIds.every((r) => r === "parent")) return only("parent");
  if (roleIds.every((r) => r === "student")) return only("student");
  const staff = only("staff").filter((p) => canOpen(p.to));
  return roleIds.some((r) => r === "teacher" || r === "class-teacher") ? [...staff, ...only("teacher")] : staff;
}

/** Where to land: the saved page if it exists in this app and is allowed, else the app's own start. */
export function landingFor(saved: string, tree: AppTree, canOpen: (path: string) => boolean): string {
  const valid = HOME_PAGES.some((p) => p.tree === tree && p.to === saved) && (tree !== "staff" || canOpen(saved));
  if (valid) return saved;
  return tree !== "staff" || canOpen(DEFAULT_HOME.staff) ? DEFAULT_HOME[tree] : (HOME_PAGES.find((p) => p.tree === "staff" && canOpen(p.to))?.to ?? "/settings/profile");
}
