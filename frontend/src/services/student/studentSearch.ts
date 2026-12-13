/**
 * Search in the student app: only the signed-in student's own things (their
 * homework, the notices sent to them, their subjects, exams and results) and
 * the app's pages. Never other students or staff records.
 */
import { homeworkService } from "@/services/homeworkService";
import { studentAppService } from "@/services/student/studentApp";
import { studentExamService } from "@/services/student/studentExams";

export type StudentSearchGroup = "homework" | "notices" | "subjects" | "exams" | "pages";

export interface StudentSearchHit {
  id: string;
  group: StudentSearchGroup;
  title: string;
  subtitle: string;
  to: string;
}

export const normalise = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Every word of the query starts a word of the text (or is inside it, for 3+ letters). */
export function matches(text: string, query: string): boolean {
  const words = normalise(text).split(/[^\p{L}\p{N}]+/u);
  const hay = normalise(text);
  return normalise(query)
    .split(" ")
    .filter(Boolean)
    .every((q) => words.some((w) => w.startsWith(q)) || (q.length >= 3 && hay.includes(q)));
}

const PAGES: StudentSearchHit[] = [
  { id: "page:home", group: "pages", title: "Home", subtitle: "Today at a glance", to: "/student" },
  { id: "page:timetable", group: "pages", title: "Timetable", subtitle: "Today and this week", to: "/student/timetable" },
  { id: "page:homework", group: "pages", title: "Homework", subtitle: "To do, submitted, checked", to: "/student/homework" },
  { id: "page:results", group: "pages", title: "Results", subtitle: "Report cards", to: "/student/results" },
  { id: "page:exams", group: "pages", title: "Exams", subtitle: "Routine, seat, admit card", to: "/student/exams" },
  { id: "page:attendance", group: "pages", title: "Attendance", subtitle: "My days this year", to: "/student/attendance" },
  { id: "page:notices", group: "pages", title: "Notices & Events", subtitle: "From school", to: "/student/notices" },
  { id: "page:profile", group: "pages", title: "My ID & Profile", subtitle: "Digital ID card", to: "/student/profile" },
  { id: "page:settings", group: "pages", title: "Settings", subtitle: "Password, alerts, language", to: "/student/settings" },
];

export async function searchMine(query: string, allowed: Partial<Record<string, boolean>> = {}): Promise<StudentSearchHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const on = (k: keyof typeof allowed) => allowed[k] !== false;
  const [homework, notices, week, exams, results] = await Promise.all([
    on("homework") ? homeworkService.listMine().catch(() => []) : [],
    on("notices") ? studentAppService.notices().catch(() => []) : [],
    studentAppService.classWeek().catch(() => null),
    on("exams") ? studentExamService.exams().catch(() => []) : [],
    on("results") ? studentExamService.results().catch(() => []) : [],
  ]);
  const hits: StudentSearchHit[] = [];
  for (const h of homework) if (matches(`${h.homework.title} ${h.subject.name}`, q)) hits.push({ id: `hw:${h.homework.id}`, group: "homework", title: h.homework.title, subtitle: h.subject.name, to: `/student/homework/${h.homework.id}` });
  for (const n of notices) if (matches(`${n.title} ${n.body}`, q)) hits.push({ id: `notice:${n.id}`, group: "notices", title: n.title, subtitle: "Notice", to: "/student/notices" });
  const subjects = new Map((week?.subjectCounts ?? []).map((x) => [x.subject.id, x.subject]));
  for (const s of subjects.values()) if (matches(s.name, q)) hits.push({ id: `subject:${s.id}`, group: "subjects", title: s.name, subtitle: "Subject · timetable and homework", to: `/student/homework?subject=${s.id}` });
  for (const p of exams) {
    if (matches(p.exam.name, q)) hits.push({ id: `exam:${p.exam.id}`, group: "exams", title: p.exam.name, subtitle: "Routine and admit card", to: "/student/exams" });
    for (const d of p.days) if (matches(`${d.subject} exam`, q)) hits.push({ id: `exam:${p.exam.id}:${d.date}:${d.subjectId}`, group: "exams", title: `${d.subject} exam`, subtitle: p.exam.name, to: "/student/exams#routine" });
  }
  // Published results only (the service never returns others): the exam, its report card, and each subject's result.
  const usable = results.filter((r) => r.result.result !== "withheld");
  for (const r of results) if (matches(`${r.examName} result`, q)) hits.push({ id: `result:${r.examId}`, group: "exams", title: `${r.examName} result`, subtitle: "Result", to: `/student/results/${r.examId}` });
  for (const r of usable) if (matches(`${r.examName} report card`, q) || matches("report card", q)) hits.push({ id: `report:${r.examId}`, group: "exams", title: `${r.examName} report card`, subtitle: "View, print or save as PDF", to: `/student/results/${r.examId}/report-card` });
  const latest = usable[usable.length - 1];
  if (latest)
    for (const x of latest.result.subjects) {
      const name = subjects.get(x.subjectId)?.name ?? x.subjectId;
      if (matches(`${name} result marks`, q)) hits.push({ id: `subject-result:${latest.examId}:${x.subjectId}`, group: "subjects", title: `${name} result`, subtitle: `${latest.examName} · marks, chapters, practice`, to: `/student/results/${latest.examId}/${x.subjectId}` });
    }
  for (const p of PAGES) if (on(p.id.slice(5) as keyof typeof allowed) && matches(`${p.title} ${p.subtitle}`, q)) hits.push(p);
  return hits;
}
