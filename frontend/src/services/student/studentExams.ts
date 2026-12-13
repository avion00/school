/**
 * The student app's exams and results: always the signed-in student's own.
 * Published results and routines only; admit cards once seating is confirmed
 * (or "Contact the office" when the school holds them for dues: never an amount).
 */
import { toSchoolDate } from "@/lib/exams/examClock";
import type { ResultsFacts } from "@/lib/student/results";
import { currentSubject } from "@/services/accessSession";
import { getStudentExamFacts, type StudentExamPlan } from "@/services/examService";
import { hasDues } from "@/services/feeStatusService";
import { readSetting } from "@/services/settingsStore";
import { mockRequest, QUICK_DELAY } from "@/services/source";
import type { ReportCardData, ReportCardSettings, StudentResult, SubjectRefLite } from "@/types/exam";

export type { StudentExamPlan };

export interface MyResultSummary {
  examId: string;
  examName: string;
  startDate: string;
  endDate: string;
  result: StudentResult;
  /** GPA (or %) change from the previous published exam; null for the first. */
  change: { gpa: number | null; percentage: number } | null;
}

export interface MyResultDetail extends MyResultSummary {
  subjects: SubjectRefLite[];
  previous: { examName: string; result: StudentResult } | null;
  /** Last session's Final as a GPA (when there is no earlier exam this year to compare with). */
  lastYearGpa: number | null;
  /** Per-subject % to compare with: the previous exam, else last year's Final. */
  compare: { label: string; bySubject: Record<string, number> } | null;
  strongest: string[];
  needsPractice: string[];
  showRank: boolean;
  remark: string | null;
  classTests: MyClassTest[];
  reportCard: boolean;
}

export interface MyClassTest {
  id: string;
  date: string;
  subjectId: string;
  subject: string;
  topic: string;
  maxMarks: number;
  kind: string;
  classAvg: number | null;
  /** My marks, once released. */
  marks: number | null;
}

export interface MyExamPlan extends StudentExamPlan {
  /** The school holds admit cards for unpaid fees, and this student has some. */
  admitHeld: boolean;
}

const myId = () => currentSubject().links?.studentId ?? null;
const req = <T,>(build: () => T, empty: T) => mockRequest(build, empty, QUICK_DELAY);

function summaries(): MyResultSummary[] {
  const id = myId();
  if (!id) return [];
  const list = getStudentExamFacts(id).results();
  return list.map((x, i) => {
    const prev = i > 0 ? list[i - 1].result : null;
    const withheld = x.result.result === "withheld";
    return {
      examId: x.exam.id,
      examName: x.exam.name,
      startDate: x.exam.startDate,
      endDate: x.exam.endDate,
      result: withheld ? { ...x.result, subjects: [], total: 0, percentage: 0, gpa: null, grade: "", rank: null } : x.result,
      change: prev && !withheld && prev.result !== "withheld" ? { gpa: x.result.gpa !== null && prev.gpa !== null ? Math.round((x.result.gpa - prev.gpa) * 100) / 100 : null, percentage: Math.round((x.result.percentage - prev.percentage) * 10) / 10 } : null,
    };
  });
}

function detail(examId: string): MyResultDetail | null {
  const id = myId();
  if (!id) return null;
  const facts = getStudentExamFacts(id);
  const all = summaries();
  const i = all.findIndex((x) => x.examId === examId);
  if (i < 0) return null;
  const me = all[i];
  const prev = i > 0 ? all[i - 1] : null;
  const subjects = facts.subjects();
  const name = (sid: string) => subjects.find((x) => x.id === sid)?.name ?? sid;
  const sorted = [...me.result.subjects].filter((x) => !x.absent).sort((a, b) => b.percentage - a.percentage);
  const card = me.result.result === "withheld" ? null : facts.reportCard(examId);
  const settings = facts.reportSettings();
  const earlier = prev && prev.result.result !== "withheld" ? prev : null;
  const lastYear = facts.lastYear(me.result.subjects.map((x) => x.subjectId)).filter((x) => x.percentage !== null);
  const compare = earlier
    ? { label: earlier.examName, bySubject: Object.fromEntries(earlier.result.subjects.map((x) => [x.subjectId, x.percentage])) }
    : lastYear.length
      ? { label: "Last year's Final", bySubject: Object.fromEntries(lastYear.map((x) => [x.subjectId, x.percentage as number])) }
      : null;
  return {
    ...me,
    subjects,
    previous: earlier ? { examName: earlier.examName, result: earlier.result } : null,
    compare,
    lastYearGpa: earlier ? null : facts.lastYearGpa(me.result.subjects.map((x) => x.subjectId)),
    strongest: sorted.slice(0, 2).filter((x) => x.percentage >= 60).map((x) => name(x.subjectId)),
    needsPractice: sorted.slice(-2).filter((x) => x.percentage < 75 || !x.passed).map((x) => name(x.subjectId)).reverse(),
    showRank: settings.showRank,
    remark: card?.remark || null,
    classTests: facts.classTests(),
    reportCard: !!card,
  };
}

function plans(): MyExamPlan[] {
  const id = myId();
  if (!id) return [];
  const held = readSetting("roles.studentAdmitHoldDues") && hasDues(id);
  return getStudentExamFacts(id)
    .upcoming()
    .map((p) => ({ ...p, admitHeld: held && p.admitReady, admitCard: held ? null : p.admitCard }));
}

function reportCard(examId: string): { data: ReportCardData; settings: ReportCardSettings } | null {
  const id = myId();
  if (!id) return null;
  const facts = getStudentExamFacts(id);
  const data = facts.reportCard(examId);
  // Exam dates on the student's calendar (as everywhere in the student app).
  return data ? { data: { ...data, exam: { ...data.exam, startDate: toSchoolDate(data.exam.startDate), endDate: toSchoolDate(data.exam.endDate) } }, settings: facts.reportSettings() } : null;
}

/**
 * Everything the Results pages need, in one read: published results only (an
 * unpublished exam appears as a name and dates, never marks), my own marks,
 * and my section's aggregates.
 */
function resultsFacts(): ResultsFacts | null {
  const id = myId();
  if (!id) return null;
  const facts = getStudentExamFacts(id);
  const published = facts.results();
  const subjectIds = [...new Set(published.flatMap((x) => x.result.subjects.map((y) => y.subjectId)))];
  return {
    today: toSchoolDate(facts.today()),
    // Named from the student's calendar (the exam store may run on its own demo date).
    sessions: facts.sessions().map((x) => {
      const start = toSchoolDate(x.start);
      const y = Number(start.slice(0, 4)) - (Number(start.slice(5, 7)) < 3 ? 1 : 0);
      return { id: x.id, name: `${y}–${String((y + 1) % 100).padStart(2, "0")}`, current: x.current };
    }),
    exams: facts.terminalExams(),
    results: published.map((x) => {
      const withheld = x.result.result === "withheld";
      const card = withheld ? null : facts.reportCard(x.exam.id);
      return {
        examId: x.exam.id,
        publishedAt: toSchoolDate((x.exam.resultsPublishedAt ?? x.exam.endDate).slice(0, 10)),
        result: withheld ? { ...x.result, subjects: [], total: 0, percentage: 0, gpa: null, rank: null, failedSubjects: [] } : x.result,
        remark: card?.remark || null,
        reportCard: !!card,
        section: withheld ? null : facts.sectionStats(x.exam.id),
        fullMarks: facts.fullMarks(x.exam.id),
      };
    }),
    subjects: facts.subjects(),
    teachers: facts.teachers(),
    classTeacher: facts.classTeacher(),
    chapters: Object.fromEntries(subjectIds.map((sid) => [sid, facts.chapters(sid)])),
    classTests: facts.classTests(),
    upcomingTests: facts.upcomingTests(),
    reportShowRank: facts.reportSettings().showRank,
  };
}

export const studentExamService = {
  results: () => req(summaries, []),
  facts: () => req(resultsFacts, null),
  result: (examId: string) => req(() => detail(examId), null),
  reportCard: (examId: string) => req(() => reportCard(examId), null),
  exams: () => req(plans, []),
  classTests: () => req(() => (myId() ? getStudentExamFacts(myId()!).classTests() : []), []),
};
