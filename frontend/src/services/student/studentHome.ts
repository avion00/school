/**
 * Everything the student Home shows, gathered in one call (one skeleton, one
 * offline copy). Own records only: each part comes from the module's own
 * scoped service; switched-off features come back as null.
 */
import { isoDay, parseIsoDay, shift } from "@/lib/dates";
import type { HomeData, HomeTest } from "@/lib/student/home";
import { examShort, getSubjectStrengths } from "@/lib/student/results";
import { houseData } from "@/services/academicsFacts";
import { attendanceService } from "@/services/attendanceService";
import { db as commDb } from "@/services/commStore";
import { getExamFacts } from "@/services/examService";
import { holidaysInRange, isSchoolDay } from "@/services/holidayService";
import { homeworkService, subjectInfo } from "@/services/homeworkService";
import { studentAppService } from "@/services/student/studentApp";
import { commOffsetWeeks, moveDate } from "@/services/student/studentDates";
import { studentExamService } from "@/services/student/studentExams";

export interface HomeParts {
  homework: boolean;
  attendance: boolean;
  results: boolean;
  notices: boolean;
}

const addDays = (iso: string, n: number) => isoDay(shift(parseIsoDay(iso), { days: n }));

async function home(date: string, parts: HomeParts): Promise<HomeData | null> {
  const me = await studentAppService.me();
  if (!me) return null;
  const [day, nextDay, homework, plans, summaries, agenda, notices, month, own] = await Promise.all([
    studentAppService.day(date),
    studentAppService.nextSchoolDay(date),
    parts.homework ? homeworkService.listMine().catch(() => null) : Promise.resolve(null),
    studentExamService.exams().catch(() => []),
    parts.results ? studentExamService.results().catch(() => []) : Promise.resolve([]),
    studentAppService.agenda(date, addDays(date, 34)).catch(() => []),
    parts.notices ? studentAppService.notices().catch(() => []) : Promise.resolve([]),
    parts.attendance ? attendanceService.getOwnMonth(me.id, date.slice(0, 7)).catch(() => null) : Promise.resolve(null),
    parts.attendance ? attendanceService.getOwnAttendance(me.id).catch(() => null) : Promise.resolve(null),
  ]);

  // The holiday (or day off) today falls in.
  const h = holidaysInRange(date, date).find((x) => x.appliesTo !== "staff") ?? null;
  const holiday = h ? { name: h.name, from: h.from, to: h.to } : day?.closed ? { name: day.reason ?? "No school", from: date, to: date } : null;

  // Class tests for my section, released to students, from today.
  const tests: HomeTest[] = getExamFacts()
    .upcoming(date, addDays(date, 30))
    .filter((x) => x.examId === null && "sectionId" in x && x.sectionId === me.sectionId)
    .map((x) => {
      const s = subjectInfo(x.subjectId);
      return { id: x.id, subjectId: x.subjectId, subject: s.name, colorIndex: s.colorIndex, topic: x.topic || `${s.name} test`, date: x.date, start: x.start };
    });

  // Events that need a parent's permission and haven't got it yet.
  const off = commOffsetWeeks(date);
  const consents = commDb()
    .events.filter((e) => e.consent?.required && commDb().consentUnsigned.get(e.id)?.includes(me.id))
    .map((e) => ({ id: e.id, title: e.title, date: moveDate(e.start, off) }))
    .filter((e) => e.date >= date && isSchoolDay(e.date));

  // My papers today (exam day), with my seat once it's out.
  const examToday = plans.flatMap((p) => p.days.filter((d) => d.date === date).map((d) => ({ subject: d.subject, start: d.start, end: d.end, room: d.seat?.room ?? null, seat: d.seat?.seat ?? null })));

  const next = plans.find((p) => p.exam.startDate >= date) ?? null;
  const chapters = next?.syllabus.flatMap((x) => x.chapters) ?? [];

  // Results: published only (the service never returns others).
  // Strongest and needs-practice come from the Results selectors, so Home and Results agree.
  let results: HomeData["results"] = null;
  if (parts.results && summaries.length) {
    const latest = summaries[summaries.length - 1];
    const [detail, facts] = await Promise.all([studentExamService.result(latest.examId).catch(() => null), studentExamService.facts().catch(() => null)]);
    const strengths = facts ? getSubjectStrengths(facts) : null;
    const usable = summaries.filter((r) => r.result.result !== "withheld");
    results = {
      exams: usable.map((r) => ({ examId: r.examId, name: facts ? examShort({ name: r.examName, startDate: r.startDate, sessionId: facts.exams.find((e) => e.id === r.examId)?.sessionId ?? "" }, facts.exams.find((e) => e.id === latest.examId)?.sessionId) : r.examName, gpa: r.result.gpa, percentage: r.result.percentage, grade: r.result.grade })),
      previousGpa: detail?.previous?.result.gpa ?? detail?.lastYearGpa ?? null,
      previousName: detail?.previous ? detail.previous.examName : detail?.lastYearGpa != null ? "Last year's Final" : null,
      strongest: strengths?.strongest?.name ?? detail?.strongest[0] ?? null,
      weakest: strengths?.needsPractice?.name ?? null,
    };
  }

  // The class teacher's latest note to my class (pinned first).
  const ct = me.classTeacher;
  const fromTeacher = notices.filter((n) => (ct && n.author === ct.name) || n.author === `Class Teacher ${me.label}`).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.publishAt.localeCompare(a.publishAt))[0];
  const teacherNote = fromTeacher ? { name: ct?.name ?? fromTeacher.author, photoUrl: ct?.photoUrl ?? null, title: fromTeacher.title, body: fromTeacher.body, at: fromTeacher.publishAt } : null;

  // House standings this year.
  const hd = houseData();
  const houses = me.house
    ? hd.houses.map((x) => ({ id: x.id, name: x.name, color: x.colorToken, points: hd.points.filter((p) => p.houseId === x.id).reduce((n, p) => n + p.points, 0), mine: x.id === me.house!.id }))
    : null;

  return {
    date,
    day,
    nextDay,
    holiday,
    homework,
    consents,
    tests,
    agenda,
    examToday,
    attendance: parts.attendance ? { today: own, termPct: month?.term.pct ?? null } : null,
    results,
    exam: next ? { id: next.exam.id, name: next.exam.name, startDate: next.exam.startDate, syllabusPct: chapters.length ? Math.round((chapters.filter((c) => c.covered).length / chapters.length) * 100) : null, admitReady: next.admitReady } : null,
    teacherNote,
    houses,
  };
}

export const studentHomeService = { home };
