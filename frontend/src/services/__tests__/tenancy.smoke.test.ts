/** Every school (and a freshly created one) can build every module and answer its reads. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { switchTenant, withTenant } from "@/lib/tenancy/context";
import { EVEREST_ID, HIMALAYAN_ID, SUNRISE_ID } from "@/lib/tenancy/ids";
import { findForeign } from "@/lib/tenancy/guard";
import { SEED_TEMPLATES_FOR_SCHOOLS } from "@/mocks/platform";
import { academicsHousesService, academicsSyllabusService } from "@/services/academicsLearningService";
import { academicsService } from "@/services/academicsService";
import { accessService } from "@/services/accessService";
import { attendanceService } from "@/services/attendanceService";
import { auditLogService } from "@/services/auditLogService";
import { calendarService } from "@/services/calendarService";
import { getDashboardStats, getFeeCollectionProgress, getNextExam, getTeachersToday } from "@/services/dashboard";
import { examService } from "@/services/examService";
import { financeService } from "@/services/financeService";
import { holidayService } from "@/services/holidayService";
import { inboxService } from "@/services/inboxService";
import { messagingService } from "@/services/messagingService";
import { noticeService } from "@/services/noticeService";
import { addSchool, platformState } from "@/services/platform/platformStore";
import { reportService } from "@/services/reportService";
import { settingsService } from "@/services/settingsService";
import { setupService } from "@/services/setupService";
import { studentService } from "@/services/student";
import { surveyService } from "@/services/surveyService";
import { teacherService } from "@/services/teacherService";
import { templateService } from "@/services/templateService";
import { timetableService } from "@/services/timetableService";

const NEW_ID = "sch_freshsmoke";

beforeAll(() => {
  addSchool(
    { ...platformState().schools[0], id: NEW_ID, slug: "fresh", code: "FRE09", name: "Fresh Valley School", shortName: "Fresh" },
    { schoolId: NEW_ID, adminName: "Anu Newadmin", adminEmail: "anu@fresh.edu.np", adminPhone: "9811111111", templates: SEED_TEMPLATES_FOR_SCHOOLS },
  );
});

afterAll(() => switchTenant(SUNRISE_ID));

type Call = [name: string, run: () => unknown];

const reads: Call[] = [
  ["academics.classes", () => academicsService.getClasses()],
  ["academics.sections", () => academicsService.getSections()],
  ["academics.issues", () => academicsService.getIssues()],
  ["academics.subjects", () => academicsService.getSubjects()],
  ["academics.curriculum", () => academicsService.getCurriculum()],
  ["academics.audience", () => academicsService.getAudienceGroups()],
  ["academics.syllabus", () => academicsSyllabusService.getMatrix()],
  ["academics.houses", () => academicsHousesService.getHouses()],
  ["students.overview", () => studentService.getOverview("all" as never, undefined)],
  ["students.stats", () => studentService.getStats()],
  ["students.list", () => studentService.getStudents({ page: 1, pageSize: 10, tab: "all" } as never)],
  ["students.options", () => studentService.getAcademicOptions()],
  ["teachers.overview", () => teacherService.getTeacherOverview()],
  ["teachers.stats", () => teacherService.getTeacherStats()],
  ["teachers.formOptions", () => teacherService.getTeacherFormOptions()],
  ["teachers.assignments", () => teacherService.getAssignments()],
  ["teachers.leave", () => teacherService.getLeaveOverview()],
  ["teachers.performance", () => teacherService.getPerformance("term2" as never)],
  ["attendance.overview", () => attendanceService.getAttendanceOverview("today" as never)],
  ["attendance.sections", () => attendanceService.getSections()],
  ["attendance.live", () => attendanceService.getLiveOverview()],
  ["attendance.alerts", () => attendanceService.getAlertsOverview()],
  ["attendance.leave", () => attendanceService.getLeaveStats()],
  ["attendance.atRisk", () => attendanceService.getAtRiskStudents()],
  ["timetable.overview", () => timetableService.getOverview("2025-11-26")],
  ["timetable.reference", () => timetableService.getReference()],
  ["exams.hub", () => examService.getHub()],
  ["exams.list", () => examService.getExams({ sessionId: "", search: "", status: "all", type: "all" } as never)],
  ["exams.tests", () => examService.getClassTests()],
  ["finance.hub", () => financeService.getHub()],
  ["finance.dues", () => financeService.getDuesSummary()],
  ["finance.structure", () => financeService.getStructure()],
  ["finance.cashDay", () => financeService.getCashDay()],
  ["finance.reconciliation", () => financeService.getReconciliation()],
  ["messaging.overview", () => messagingService.getOverview()],
  ["messaging.credits", () => messagingService.getCredits()],
  ["notices.list", () => noticeService.list({} as never)],
  ["inbox.counts", () => inboxService.counts()],
  ["calendar.upcoming", () => calendarService.upcoming()],
  ["holidays.kpis", () => holidayService.kpis("ay-2025" as never)],
  ["surveys.list", () => surveyService.list()],
  ["templates.list", () => templateService.list()],
  ["reports.overview", () => reportService.getOverview({} as never)],
  ["reports.reference", () => reportService.getReference()],
  ["reports.certificates", () => reportService.getCertificateOverview()],
  ["reports.library", () => reportService.getLibrary()],
  ["users.stats", () => accessService.getStats()],
  ["users.roles", () => accessService.getRoles()],
  ["users.security", () => accessService.getSecurityOverview({} as never)],
  ["audit.page", () => auditLogService.getPage({ page: 1, pageSize: 10 } as never)],
  ["settings.resolved", () => settingsService.getResolved("school.name" as never)],
  ["setup.status", () => setupService.getStatus()],
  ["dashboard.stats", () => getDashboardStats()],
  ["dashboard.teachers", () => getTeachersToday()],
  ["dashboard.exam", () => getNextExam()],
  ["dashboard.fees", () => getFeeCollectionProgress()],
];

describe.each([SUNRISE_ID, HIMALAYAN_ID, EVEREST_ID, NEW_ID])("reads in %s", (school) => {
  it("answers every module without errors or other schools' records", async () => {
    const results = await Promise.all(
      reads.map(async ([name, run]) => {
        try {
          const value = await withTenant(school, () => run() as Promise<unknown>);
          const foreign = findForeign(value, school);
          return foreign ? `${name}: record of ${foreign}` : null;
        } catch (error) {
          return `${name}: ${error instanceof Error ? error.message : String(error)}`;
        }
      }),
    );
    expect(results.filter(Boolean)).toEqual([]);
  }, 120_000);
});
