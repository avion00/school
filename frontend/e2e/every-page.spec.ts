/**
 * Every screen opens without crashing: each role's routes, plus the detail pages
 * of real records. Catches broken lazy chunks, render errors and pages that throw
 * on real API data.
 */
import { apiGet, expectNoErrorBoundary, settle, signIn, test, type Role } from "./fixtures";

const STAFF_ROUTES = [
  "/dashboard", "/students", "/students/list", "/students/new", "/students/import", "/students/promotion",
  "/students/id-cards", "/students/admission-form/print",
  "/teachers", "/teachers/list", "/teachers/new", "/teachers/assignments", "/teachers/attendance", "/teachers/leave",
  "/teachers/performance",
  // Teacher pages run on the mock store for now, so detail pages use a mock id.
  "/teachers/t002", "/teachers/t002?tab=classes", "/teachers/t002?tab=timetable", "/teachers/t002?tab=attendance",
  "/teachers/t002?tab=performance", "/teachers/t002?tab=leave", "/teachers/t002?tab=documents", "/teachers/t002/edit",
  "/parents", "/parents/new",
  "/classes", "/classes/new", "/subjects", "/subjects/new",
  "/class-routine",
  "/timetable", "/timetable/class", "/timetable/class/c8/c8-A", "/timetable/class/c8/c8-A?mode=edit", "/timetable/generate", "/timetable/teachers",
  "/timetable/master", "/timetable/bell-schedule", "/timetable/adjustments", "/timetable/rules",
  "/exams", "/exams/list", "/exams/list?tab=archived", "/exams/list?tab=class-tests", "/exams/new", "/exams/ex-t2/setup",
  "/exams/ex-t2/setup?step=1&class=c10", "/exams/ex-t2/setup?step=3", "/exams/ex-t2/setup?step=4", "/exams/class-tests", "/exams/grading",
  "/exams/ex-t2/routine", "/exams/ex-t2/seating", "/exams/ex-t2/papers", "/exams/ex-t2/marks", "/exams/ex-t1/results", "/exams/ex-t1/report-cards",
  "/exams/schedule", "/exams/grades", "/exams/marks-entry", "/exams/results", "/exams/report-cards", "/exams/admit-cards",
  "/attendance", "/attendance/students", "/attendance/students?view=table", "/attendance/students?view=calendar",
  "/attendance/students/c8/A", "/attendance/teachers", "/attendance/live", "/attendance/alerts", "/attendance/leave",
  "/attendance/reports", "/attendance/rules", "/attendance/rules?section=notifications",
  "/notices", "/notices/new", "/notifications",
  "/messages/chats", "/messages/groups", "/messages/broadcasts", "/messages/archived", "/messages/requests",
  "/messages/moderation", "/messages/export", "/messages/settings",
  "/billing", "/billing/fees", "/billing/invoices", "/billing/payments", "/billing/expenses", "/billing/payroll",
  "/billing/vendors", "/billing/reports", "/billing/settings",
  "/finance", "/finance/structure", "/finance/assign", "/finance/collect", "/finance/payments", "/finance/dues",
  "/finance/reconciliation", "/finance/expenses", "/finance/reports", "/finance/settings",
  "/help", "/help/tickets/new", "/search",
  "/settings/my-profile", "/settings/my-security", "/settings/my-sessions", "/settings/school-profile",
  "/settings/academic-year", "/settings/users", "/settings/roles-permissions", "/settings/security",
  "/settings/audit-logs", "/settings/attendance", "/settings/exam-grading", "/settings/fees",
  "/settings/notifications", "/settings/appearance",
];

const PORTAL_ROUTES: Record<Exclude<Role, "principal" | "accountant">, string[]> = {
  teacher: [
    "/teacher/dashboard", "/teacher/today", "/teacher/classes", "/teacher/timetable", "/teacher/lesson-plans",
    "/teacher/materials", "/teacher/assignments", "/teacher/parents", "/teacher/notices", "/teacher/messages",
    "/teacher/help", "/teacher/account", "/attendance/daily", "/attendance/monthly", "/exams/schedule",
    "/exams/marks-entry", "/notifications",
  ],
  student: [
    "/student/dashboard", "/student/today", "/student/profile", "/student/attendance", "/student/timetable",
    "/student/assignments", "/student/materials", "/student/results", "/student/fees", "/student/notices",
    "/student/messages", "/student/help", "/student/account", "/notifications",
  ],
  parent: ["/parent", "/parent/notices", "/parent/messages", "/parent/help", "/parent/account", "/notifications"],
};

async function visitAll(page: import("@playwright/test").Page, routes: string[]) {
  for (const route of routes) {
    await test.step(route, async () => {
      await page.goto(route);
      await settle(page);
      await expectNoErrorBoundary(page);
    });
  }
}

test("staff: every screen opens", async ({ page, crashes }) => {
  test.setTimeout(15 * 60_000);
  void crashes;
  await signIn(page, "principal");
  await visitAll(page, STAFF_ROUTES);
});

test("staff: detail pages of real records open", async ({ page, crashes }) => {
  test.setTimeout(10 * 60_000);
  void crashes;
  await signIn(page, "principal");
  type Page<T> = { results: T[] };
  const first = async (path: string) => (await apiGet<Page<{ id: string }>>(page, path, { page_size: 1 })).results[0]?.id;
  const routes: string[] = [];
  const add = (id: string | undefined, ...templates: string[]) => {
    if (id) routes.push(...templates.map((t) => t.replace(":id", id)));
  };
  add(await first("/students/"), "/students/:id", "/students/:id?tab=attendance", "/students/:id?tab=results",
    "/students/:id?tab=fees", "/students/:id?tab=documents", "/students/:id?tab=activity", "/students/:id/edit",
    "/students/id-cards?ids=:id", "/students/promotion?ids=:id");
  add(await first("/guardians/"), "/parents/:id", "/parents/:id/edit");
  add(await first("/academics/class-levels/"), "/classes/:id", "/classes/:id/edit");
  add(await first("/academics/subjects/"), "/subjects/:id", "/subjects/:id/edit");
  add(await first("/fees/invoices/"), "/billing/invoices/:id");
  add(await first("/notices/"), "/notices/:id");
  add(await first("/helpdesk/tickets/"), "/help/tickets/:id");
  add(await first("/exams/exam-subjects/"), "/exams/schedule/:id");
  test.expect(routes.length).toBeGreaterThan(5);
  await visitAll(page, routes);
});

for (const role of ["teacher", "student", "parent"] as const) {
  test(`${role} portal: every screen opens`, async ({ page, crashes }) => {
    test.setTimeout(10 * 60_000);
    void crashes;
    await signIn(page, role);
    await visitAll(page, PORTAL_ROUTES[role]);
  });
}
