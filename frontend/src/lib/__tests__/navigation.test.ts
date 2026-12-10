import { describe, expect, it } from "vitest";

import { schoolAdminSidebar } from "@/config/sidebarConfig";
import { activeHref } from "@/lib/navigation";

describe("activeHref", () => {
  it("highlights the Teachers sub-page for each route", () => {
    expect(activeHref("/teachers", schoolAdminSidebar)).toBe("/teachers");
    expect(activeHref("/teachers/list", schoolAdminSidebar)).toBe("/teachers/list");
    expect(activeHref("/teachers/assignments", schoolAdminSidebar)).toBe("/teachers/assignments");
    expect(activeHref("/teachers/leave", schoolAdminSidebar)).toBe("/teachers/leave");
  });

  it("puts profile, edit and add pages under All Teachers", () => {
    expect(activeHref("/teachers/t002", schoolAdminSidebar)).toBe("/teachers/list");
    expect(activeHref("/teachers/t002/edit", schoolAdminSidebar)).toBe("/teachers/list");
    expect(activeHref("/teachers/new", schoolAdminSidebar)).toBe("/teachers/list");
  });

  it("highlights the Attendance sub-page for each route, registers under Students", () => {
    expect(activeHref("/attendance", schoolAdminSidebar)).toBe("/attendance");
    expect(activeHref("/attendance/students", schoolAdminSidebar)).toBe("/attendance/students");
    expect(activeHref("/attendance/students/c8/A", schoolAdminSidebar)).toBe("/attendance/students");
    expect(activeHref("/attendance/teachers", schoolAdminSidebar)).toBe("/attendance/teachers");
    expect(activeHref("/attendance/rules", schoolAdminSidebar)).toBe("/attendance/rules");
  });

  it("highlights the Timetable sub-page; class timetables belong to Class Timetable", () => {
    expect(activeHref("/timetable", schoolAdminSidebar)).toBe("/timetable");
    expect(activeHref("/timetable/class/c8/c8-A", schoolAdminSidebar)).toBe("/timetable/class");
    expect(activeHref("/timetable/teachers", schoolAdminSidebar)).toBe("/timetable/teachers");
    expect(activeHref("/timetable/rules", schoolAdminSidebar)).toBe("/timetable/rules");
  });

  it("puts an exam's pages under their Exams sub-page", () => {
    expect(activeHref("/exams", schoolAdminSidebar)).toBe("/exams");
    expect(activeHref("/exams/list", schoolAdminSidebar)).toBe("/exams/list");
    expect(activeHref("/exams/new", schoolAdminSidebar)).toBe("/exams/list");
    expect(activeHref("/exams/ex-t2/setup", schoolAdminSidebar)).toBe("/exams/list");
    expect(activeHref("/exams/ex-t2/papers/pp-1", schoolAdminSidebar)).toBe("/exams/papers");
    expect(activeHref("/exams/ex-t2/seating", schoolAdminSidebar)).toBe("/exams/routine");
    expect(activeHref("/exams/grading", schoolAdminSidebar)).toBe("/exams/grading");
  });

  it("highlights the parents pages", () => {
    expect(activeHref("/parents", schoolAdminSidebar)).toBe("/parents");
    expect(activeHref("/parents/list", schoolAdminSidebar)).toBe("/parents/list");
    expect(activeHref("/parents/par-stu-0001", schoolAdminSidebar)).toBe("/parents/list");
    expect(activeHref("/parents/par-stu-0001/edit", schoolAdminSidebar)).toBe("/parents/list");
    expect(activeHref("/parents/visits", schoolAdminSidebar)).toBe("/parents/visits");
    expect(activeHref("/parents/volunteers", schoolAdminSidebar)).toBe("/parents/volunteers");
    expect(activeHref("/parents/aid", schoolAdminSidebar)).toBe("/parents/aid");
    expect(activeHref("/parents/aid/aid-0001", schoolAdminSidebar)).toBe("/parents/aid");
  });

  it("keeps the longest-prefix rule elsewhere", () => {
    expect(activeHref("/students/abc", schoolAdminSidebar)).toBe("/students/list");
    expect(activeHref("/students/import", schoolAdminSidebar)).toBe("/students/import");
    expect(activeHref("/finance/payments", schoolAdminSidebar)).toBe("/finance/payments");
  });
});
