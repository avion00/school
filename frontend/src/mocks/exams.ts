/**
 * Exam seed, built on the shared stores' data (staff, sections, subjects,
 * teaching assignments, rosters, holidays, rooms): a 2026–27-style session
 * with First Terminal (published), Second Terminal (papers stage, routine
 * published, seating in progress) and Final (planned), last session's exams
 * (archived), class tests, papers, marks, grading and report cards.
 * Every date is relative to `now`.
 */
import { stampTenant } from "@/lib/tenancy/guard";
import { seedProfile, seedSection } from "@/mocks/schools";
import { bsYear, isoDay, parseIsoDay, shift } from "@/lib/dates";
import { DESCRIPTIVE_BANDS, NEB_BANDS } from "@/lib/exams/grading";
import { assignInvigilators } from "@/lib/exams/invigilation";
import { detectAnomalies } from "@/lib/exams/marksValidation";
import { hashSeed, mulberry32 } from "@/lib/exams/random";
import { generateRoutine } from "@/lib/exams/routine";
import { generateSeating } from "@/lib/exams/seating";
import { toSchoolDate } from "@/lib/exams/examClock";
import type { RosterStudent } from "@/types/attendance";
import type {
  Chapter,
  ClassTest,
  Difficulty,
  Exam,
  ExamNotification,
  ExamRoom,
  ExamRules,
  ExamSession,
  ExamSubjectSetup,
  GradingSettings,
  InvigilationDuty,
  MarksEntry,
  MarksFlag,
  MarksSheet,
  PaperComment,
  PaperContent,
  PaperQuestion,
  PaperSection,
  PaperStatus,
  QuestionPaper,
  ReportCard,
  ReportCardSettings,
  RoutineEntry,
  RoutineRules,
  SeatAssignment,
  SeatingRules,
  TestPolicy,
} from "@/types/exam";
import { siblingKeyOf } from "@/services/parentsStore";

export interface ExamSeedInput {
  now: Date;
  sections: { id: string; classId: string; grade: number; short: string; className: string; section: string }[];
  subjects: { id: string; name: string; department: string }[];
  teachers: { id: string; name: string; fullName: string; photoUrl: string | null; department: string; active: boolean }[];
  assignments: { sectionId: string; subjectId: string; teacherId: string | null }[];
  approvedLeaves: { teacherId: string; from: string; to: string }[];
  students: RosterStudent[];
  /** The student app's demo class and student (8A), seeded to match the Results designs. */
  demo?: { sectionId: string; studentId: string } | null;
  holidays: { from: string; to: string }[];
  rooms: { id: string; name: string; type: string }[];
}

export interface ExamSeed {
  sessions: ExamSession[];
  exams: Exam[];
  setups: ExamSubjectSetup[];
  papers: QuestionPaper[];
  chapters: Chapter[];
  pastQuestions: { subjectId: string; grade: number; source: string; text: string }[];
  routine: RoutineEntry[];
  routineRules: RoutineRules;
  rooms: ExamRoom[];
  seats: SeatAssignment[];
  duties: InvigilationDuty[];
  seatingRules: SeatingRules;
  marks: MarksEntry[];
  sheets: MarksSheet[];
  flags: MarksFlag[];
  /** Last session's final %, per "studentId|subjectId" (anomaly history). */
  previous: Record<string, number>;
  grading: GradingSettings;
  classTests: ClassTest[];
  policy: TestPolicy;
  reportCards: ReportCard[];
  reportSettings: ReportCardSettings;
  notifications: ExamNotification[];
  specialNeeds: string[];
}

/** The subjects written in terminal exams (Health & PE is assessed in class). */
export const EXAM_SUBJECTS = ["english", "nepali", "math", "science", "social", "computer"] as const;
export const HARD_SUBJECTS = ["math", "science", "english"];

const DEFAULT_RULES: ExamRules = { separatePass: true, includeClassTests: true, graceMarks: 0, lockAfterDays: 3 };

/** Full marks by class and subject (NEB-style: 75 + 25 practical, Math 100, Computer 50 + 50). */
export function defaultSetup(examId: string, classId: string, grade: number, subjectId: string): ExamSubjectSetup {
  let theoryFM = 75;
  let practicalFM = 25;
  if (grade <= 3) {
    theoryFM = 50;
    practicalFM = 0;
  } else if (subjectId === "math") {
    theoryFM = 100;
    practicalFM = 0;
  } else if (subjectId === "computer") {
    theoryFM = 50;
    practicalFM = 50;
  }
  const pass = (fm: number) => Math.ceil(fm * 0.35);
  return { examId, classId, subjectId, theoryFM, practicalFM, passTheory: pass(theoryFM), passPractical: practicalFM ? pass(practicalFM) : 0, duration: grade <= 3 ? 90 : 180, included: true };
}

/* ── Dates ────────────────────────────────────────────────────────────── */

const iso = (d: Date) => isoDay(d);
const add = (date: string, days: number) => iso(shift(parseIsoDay(date), { days }));
const isSaturday = (date: string) => parseIsoDay(date).getDay() === 6;

function examDays(start: string, count: number, holidays: { from: string; to: string }[]): string[] {
  const out: string[] = [];
  for (let d = start; out.length < count; d = add(d, 1)) {
    if (isSaturday(d) || holidays.some((h) => h.from <= d && d <= h.to)) continue;
    out.push(d);
  }
  return out;
}

const nextSchoolDay = (date: string) => (isSaturday(date) ? add(date, 1) : date);

/* ── Syllabus & question bank ─────────────────────────────────────────── */

const CHAPTERS: Record<string, [string, number][]> = {
  math: [["Algebra", 28], ["Geometry", 24], ["Statistics", 16], ["Trigonometry", 20], ["Probability", 12]],
  science: [["Physics", 30], ["Chemistry", 30], ["Biology", 25], ["Environment", 15]],
  english: [["Reading", 30], ["Writing", 30], ["Grammar", 25], ["Literature", 15]],
  nepali: [["पठन", 30], ["लेखन", 30], ["व्याकरण", 25], ["साहित्य", 15]],
  social: [["History", 25], ["Geography", 25], ["Civics", 25], ["Economics", 25]],
  computer: [["Fundamentals", 25], ["Programming", 35], ["Networks", 20], ["Office Tools", 20]],
};

const chapterId = (subjectId: string, name: string) => `${subjectId}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || hashSeed(name).toString(36)}`;

function buildChapters(): Chapter[] {
  return Object.entries(CHAPTERS).flatMap(([subjectId, list]) => list.map(([name, target]) => ({ id: chapterId(subjectId, name), subjectId, grade: 0, name, target })));
}

const STEMS: Record<string, string[]> = {
  math: ["Solve for x: {n}x + {m} = {k}.", "Find the value of the expression when x = {n}.", "Factorize: x² − {k}.", "Find the area of a circle with radius {n} cm.", "Find the mean of {n}, {m} and {k}.", "If sin θ = 3/5, find cos θ.", "Find the probability of getting a {n} on a die.", "Prove that the angles of a triangle add up to 180°."],
  science: ["Define {topic} with an example.", "Explain how {topic} affects daily life.", "Draw a labelled diagram related to {topic}.", "Differentiate between two terms in {topic}.", "Describe an experiment on {topic}."],
  english: ["Read the passage and answer: what is the main idea?", "Write a letter to your friend about {topic}.", "Change the sentence into passive voice.", "Write a short story beginning with the given line.", "Summarise the poem in your own words."],
  nepali: ["दिइएको अनुच्छेद पढी प्रश्नको उत्तर लेख्नुहोस्।", "{topic} सम्बन्धी निबन्ध लेख्नुहोस्।", "वाक्यलाई कर्मवाच्यमा बदल्नुहोस्।", "कविताको भावार्थ लेख्नुहोस्।"],
  social: ["Explain the importance of {topic} in Nepal.", "Describe two features of {topic}.", "Locate the given places on the map.", "Write a short note on {topic}."],
  computer: ["Define {topic}.", "Write a program to add two numbers.", "Explain two types of networks.", "Differentiate between RAM and ROM.", "Write the steps to create a table in a spreadsheet."],
};

/** Groups for a theory paper of `fm` marks (sum = fm). */
function layout(fm: number): { title: string; count: number; each: number }[] {
  if (fm >= 100) return [{ title: "Group A", count: 10, each: 1 }, { title: "Group B", count: 5, each: 2 }, { title: "Group C", count: 10, each: 4 }, { title: "Group D", count: 5, each: 8 }];
  if (fm >= 75) return [{ title: "Group A", count: 10, each: 1 }, { title: "Group B", count: 5, each: 2 }, { title: "Group C", count: 5, each: 5 }, { title: "Group D", count: 3, each: 10 }];
  return [{ title: "Group A", count: 10, each: 1 }, { title: "Group B", count: 5, each: 2 }, { title: "Group C", count: 5, each: 4 }, { title: "Group D", count: 1, each: 10 }];
}

const DIFF: Difficulty[] = ["easy", "easy", "medium", "medium", "medium", "hard"];

export function generateContent(input: { school: string; exam: string; grade: number; subjectId: string; subjectName: string; fm: number; passMarks: number; time: string; seed: string }): PaperContent {
  const rand = mulberry32(hashSeed(input.seed));
  const chapters = CHAPTERS[input.subjectId] ?? [["General", 100]];
  const stems = STEMS[input.subjectId] ?? ["Answer the question about {topic}."];
  let n = 0;
  const sections: PaperSection[] = layout(input.fm).map((g, gi) => ({
    id: `g${gi}`,
    title: g.title,
    marksEach: g.each,
    questions: Array.from({ length: g.count }, (): PaperQuestion => {
      n++;
      const [chapter] = chapters[Math.floor(rand() * chapters.length)];
      const text = stems[Math.floor(rand() * stems.length)]
        .replace("{topic}", chapter.toLowerCase())
        .replace("{n}", String(2 + Math.floor(rand() * 8)))
        .replace("{m}", String(3 + Math.floor(rand() * 9)))
        .replace("{k}", String(10 + Math.floor(rand() * 40)));
      return { id: `q${n}`, number: n, text, marks: g.each, chapterId: chapterId(input.subjectId, chapter), difficulty: gi === 0 ? "easy" : DIFF[Math.floor(rand() * DIFF.length)], type: g.each >= 8 ? "long" : g.each >= 4 ? "long" : "short" };
    }),
  }));
  return { header: { school: input.school, exam: input.exam, classLabel: `Class ${input.grade}`, subject: input.subjectName, fullMarks: input.fm, passMarks: input.passMarks, time: input.time }, sections };
}

/**
 * Class 10 Mathematics, as in the design. v1 had Q5 outside the syllabus; v2
 * replaced it (the checker still doubts its chapter). Q12 carries 3 marks in a
 * 2-mark group, while the paper still totals 100.
 */
function class10Math(exam: string, version: 1 | 2): PaperContent {
  const alg = chapterId("math", "Algebra");
  const geo = chapterId("math", "Geometry");
  const stat = chapterId("math", "Statistics");
  const trig = chapterId("math", "Trigonometry");
  const prob = chapterId("math", "Probability");
  const q = (number: number, text: string, marks: number, chapter: string, difficulty: Difficulty, type: PaperQuestion["type"] = marks >= 4 ? "long" : "short"): PaperQuestion => ({ id: `q${number}`, number, text, marks, chapterId: chapter, difficulty, type });
  const groupA = [
    q(1, "Find the value of x² − 3x + 2 if x = 1.", 1, alg, "easy"),
    q(2, "Solve: 2x + 3 = 11.", 1, alg, "easy"),
    q(3, "What is the slope of the line y = 2x + 1?", 1, geo, "easy"),
    q(4, "Factorize: x² − 9.", 1, alg, "easy"),
    version === 1
      ? q(5, "Find the derivative of x³ with respect to x.", 1, "math-calculus", "easy")
      : q(5, "Simplify: (a² + b²) / (a + b) when a = b = 1.", 1, "math-rational-expressions", "easy"),
    q(6, "Find the square root of 144.", 1, alg, "easy"),
    q(7, "If P(A) = 0.3, find P(Ā).", 1, prob, "easy"),
    q(8, "Solve for x: 3x + 5 = 14.", 1, alg, "easy"),
    q(9, "Find the area of a circle with radius 7 cm.", 1, geo, "easy"),
    q(10, "Convert 2 hours 30 minutes into minutes.", 1, stat, "easy"),
  ];
  const groupB = [
    q(11, "Solve: x² − 4x − 5 = 0.", 2, alg, "medium"),
    q(12, "Find the value of sin²θ + cos²θ.", 3, trig, "medium"),
    q(13, "If a : b = 2 : 3, find (a + b) : b.", 2, alg, "medium"),
    q(14, "Prove that the sum of interior angles of a triangle is 180°.", 2, geo, "medium", "proof"),
    q(15, "Find the volume of a cube with side 5 cm.", 2, geo, "medium"),
  ];
  const groupC = [
    q(16, "Solve the simultaneous equations 3x + 2y = 12 and x − y = 1.", 4, alg, "easy"),
    q(17, "The sum of two numbers is 15 and their product is 56. Find the numbers.", 4, alg, "easy"),
    q(18, "Find the 12th term of the arithmetic series 5, 9, 13, …", 4, alg, "easy"),
    q(19, "A cylinder has radius 7 cm and height 10 cm. Find its total surface area.", 4, geo, "easy"),
    q(20, "Find the median of 12, 18, 11, 20, 16, 14 and 19.", 4, stat, "easy"),
    q(21, "Find the mean of the data: 5, 8, 12, 15 with frequencies 2, 5, 6, 3.", 4, stat, "medium"),
    q(22, "A ladder 10 m long rests against a wall at 60° to the ground. How high does it reach?", 4, trig, "hard"),
    q(23, "From a point 20 m from a tree, the angle of elevation of its top is 45°. Find the height.", 4, trig, "hard"),
    q(24, "Show that (1 − cos²A) / sin A = sin A.", 4, trig, "hard"),
    q(25, "If tan θ = 3/4, find the value of sin θ + cos θ.", 4, trig, "hard"),
    q(26, "Two dice are thrown together. Find the probability that the total is 7.", 4, prob, "hard"),
  ];
  const groupD = [
    q(27, "A rectangular field is 12 m longer than it is wide and has an area of 640 m². Find its dimensions.", 7, alg, "medium"),
    q(28, "Prove that angles in the same segment of a circle are equal, and verify it with a drawing.", 7, geo, "medium", "proof"),
    q(29, "Construct a triangle equal in area to a quadrilateral with sides 5 cm, 6 cm, 4.5 cm and 5.5 cm.", 7, geo, "medium"),
    q(30, "Draw a cumulative frequency curve for the given marks and read the median from it.", 7, stat, "medium"),
    q(31, "A bag holds 4 red and 6 blue balls. Two are drawn without replacement. Find P(both red).", 7, prob, "medium"),
  ];
  return {
    header: { school: seedProfile().schoolName, exam, classLabel: "Class 10", subject: "Mathematics", fullMarks: 100, passMarks: 35, time: "3 hrs" },
    sections: [
      { id: "g0", title: "Group A", marksEach: 1, questions: groupA },
      { id: "g1", title: "Group B", marksEach: 2, questions: groupB },
      { id: "g2", title: "Group C", marksEach: 4, questions: groupC },
      { id: "g3", title: "Group D", marksEach: 7, questions: groupD },
    ],
  };
}

/* ── Seed ─────────────────────────────────────────────────────────────── */

export function createExamSeed(input: ExamSeedInput): ExamSeed {
  const today = iso(input.now);
  const rand = mulberry32(hashSeed(`exams-${today.slice(0, 7)}`));
  const teacherBy = new Map(input.teachers.map((t) => [t.id, t]));
  const subjectName = new Map(input.subjects.map((s) => [s.id, s.name]));
  const classIds = [...new Set(input.sections.map((s) => s.classId))].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  const gradeOf = (classId: string) => Number(classId.slice(1));
  const sectionsOf = (classId: string) => input.sections.filter((s) => s.classId === classId);
  const ago = (days: number, hours = 0) => shift(input.now, { days: -days, hours: -hours }).toISOString();

  // Session: April → March around today.
  const y = input.now.getMonth() >= 3 ? input.now.getFullYear() : input.now.getFullYear() - 1;
  const sessionName = (year: number) => `${year}–${String((year + 1) % 100).padStart(2, "0")}`;
  const sessions: ExamSession[] = [
    { id: `ses-${y}`, name: sessionName(y), start: `${y}-04-01`, end: `${y + 1}-03-31`, current: true },
    { id: `ses-${y - 1}`, name: sessionName(y - 1), start: `${y - 1}-04-01`, end: `${y}-03-31`, current: false },
  ];
  const sessionId = sessions[0].id;

  /* Exams: First Terminal about four months ago, Second in 13 days, Final ~100 days after. */
  const t2Start = nextSchoolDay(add(today, 13));
  const t2Days = examDays(t2Start, 10, input.holidays);
  const t1Days = examDays(nextSchoolDay(add(today, -134)), 10, input.holidays);
  const finalDays = examDays(nextSchoolDay(add(t2Start, 98)), 10, input.holidays);
  const exam = (id: string, name: string, days: string[], weightage: number, extra: Partial<Exam>): Exam => ({
    id,
    sessionId,
    name,
    type: "terminal",
    startDate: days[0],
    endDate: days[days.length - 1],
    classIds,
    status: "planned",
    weightage,
    rules: { ...DEFAULT_RULES },
    papersDeadline: add(days[0], -10),
    startTime: "10:00",
    endTime: "13:00",
    shift: "day",
    routinePublishedAt: null,
    seatingConfirmedAt: null,
    marksLockedAt: null,
    resultsPublishedAt: null,
    resultsScheduledFor: null,
    createdAt: ago(200),
    setupStep: 4,
    ...extra,
  });
  const t1 = exam("ex-t1", "First Terminal Exam", t1Days, 20, {
    status: "results-published",
    routinePublishedAt: ago(150),
    seatingConfirmedAt: ago(140),
    marksLockedAt: add(t1Days[t1Days.length - 1], 3) + "T17:00:00.000Z",
    resultsPublishedAt: ago(110),
    createdAt: ago(170),
  });
  const t2 = exam("ex-t2", "Second Terminal Exam", t2Days, 30, { status: "in-preparation", routinePublishedAt: ago(2), createdAt: ago(40), papersDeadline: add(today, 3) });
  const fin = exam("ex-final", "Final Exam", finalDays, 40, { status: "planned", endDate: add(finalDays[0], 12), createdAt: ago(10), setupStep: 0 });
  // Last session (archived): copy source for "Copy from last year".
  const last = (id: string, name: string, src: Exam): Exam => ({
    ...src,
    id,
    name,
    sessionId: sessions[1].id,
    startDate: add(src.startDate, -364),
    endDate: add(src.endDate, -364),
    papersDeadline: add(src.papersDeadline, -364),
    status: "archived",
    routinePublishedAt: ago(500),
    seatingConfirmedAt: ago(495),
    marksLockedAt: ago(470),
    // Out about two weeks after the exam ended (never in the future).
    resultsPublishedAt: add(src.endDate, -364 + 14) < today ? `${add(src.endDate, -364 + 14)}T10:00:00.000Z` : ago(460),
    createdAt: ago(520),
  });
  const exams = [t1, t2, fin, last("ex-p1", "First Terminal Exam", t1), last("ex-p2", "Second Terminal Exam", t2), last("ex-p3", "Final Exam", fin)];

  /* Subject setup for every exam. */
  // The Final isn't set up yet.
  const setups: ExamSubjectSetup[] = exams.filter((e) => e.id !== fin.id).flatMap((e) => e.classIds.flatMap((c) => EXAM_SUBJECTS.map((s) => defaultSetup(e.id, c, gradeOf(c), s))));

  /* Paper setters: the teacher who teaches the subject in the class's first section. */
  const setterFor = (classId: string, subjectId: string) => {
    for (const sec of sectionsOf(classId)) {
      const a = input.assignments.find((x) => x.sectionId === sec.id && x.subjectId === subjectId && x.teacherId);
      if (a?.teacherId) return a.teacherId;
    }
    return null;
  };

  /* Second Terminal papers, as on the board: 46 approved (4 of them practical),
     6 in review, 4 redo, 4 drafting and 4 not started = 64. */
  const chapters = buildChapters();
  const papers: QuestionPaper[] = [];
  const order = classIds.flatMap((c) => EXAM_SUBJECTS.map((s) => ({ c, s })));
  const openPapers = new Map<string, PaperStatus>();
  const open = (status: PaperStatus, list: string[]) => list.forEach((k) => openPapers.set(k, status));
  open("not-started", ["c8|math", "c9|science", "c10|english", "c10|nepali"]);
  open("drafting", ["c7|math", "c8|science", "c9|computer", "c10|computer"]);
  open("submitted", ["c10|math", "c6|english", "c7|nepali", "c8|english", "c9|social", "c10|science"]);
  open("redo", ["c7|science", "c9|math", "c6|computer", "c7|english"]);
  /** Past their deadline (1 day). */
  const overdue = new Set(["c8|math", "c7|science", "c9|math"]);
  /** Approved most recently (hours ago): the top of the Approved column. */
  const recent: Record<string, number> = { "c9|english": 6, "c8|social": 9 };
  const sharma = { id: "principal", name: seedProfile().principal.name, photoUrl: null };
  const yesterday = add(today, -1);
  const stampAt = (date: string, time: string) => new Date(`${date}T${time}:00`).toISOString();
  const examTitle = `Second Terminal Examination ${bsYear(t2.startDate)}`;
  order.forEach(({ c, s }, i) => {
    const key = `${c}|${s}`;
    const status: PaperStatus = openPapers.get(key) ?? "approved";
    const setterId = setterFor(c, s);
    const setter = setterId ? teacherBy.get(setterId) : undefined;
    const setup = setups.find((x) => x.examId === t2.id && x.classId === c && x.subjectId === s);
    const fm = setup?.theoryFM ?? 75;
    const grade = gradeOf(c);
    const base = {
      school: seedProfile().schoolName,
      exam: examTitle,
      grade,
      subjectId: s,
      subjectName: subjectName.get(s) ?? s,
      fm,
      passMarks: setup?.passTheory ?? 27,
      time: grade <= 3 ? "1.5 hrs" : "3 hrs",
      seed: `${t2.id}-${c}-${s}`,
    };
    const isC10Math = key === "c10|math";
    const v1 = isC10Math ? class10Math(examTitle, 1) : generateContent(base);
    const v2 = isC10Math ? class10Math(examTitle, 2) : v1;
    // A second submitted paper whose total doesn't match its full marks.
    if (key === "c9|social") v1.sections[1].questions[0].marks += 1;
    const hasContent = status !== "not-started";
    const version = isC10Math ? 2 : status === "redo" ? 1 : status === "not-started" ? 0 : 1;
    const comments: PaperComment[] = isC10Math
      ? [
          {
            id: "cm-1",
            questionId: "q5",
            author: sharma,
            text: "Please replace Q5 with a Chapter 4 question.",
            at: stampAt(yesterday, "15:12"),
            resolved: true,
            replies: [{ id: "cm-1-r1", author: { id: setter?.id ?? "t", name: setter?.fullName ?? "Setter", photoUrl: setter?.photoUrl ?? null }, text: "Updated in v2 ✓", at: stampAt(yesterday, "16:25") }],
          },
        ]
      : status === "redo"
        ? [{ id: `cm-${i}`, questionId: "q5", author: sharma, text: "Q5 is out of the syllabus — please replace it.", at: ago(2), resolved: false, replies: [] }]
        : [];
    const approvedAt = recent[key] ? ago(0, recent[key]) : ago(5 + (i % 6));
    // Always before whatever happened to the paper next (approval, redo request).
    const submittedAt = ago((status === "approved" ? 11 : status === "redo" ? 3 : 2) + (i % 5));
    const setterName = setter?.fullName ?? "Setter";
    papers.push({
      id: `pp-${t2.id}-${c}-${s}`,
      examId: t2.id,
      classId: c,
      subjectId: s,
      setterId,
      deadline: overdue.has(key) ? yesterday : t2.papersDeadline,
      status,
      version,
      pages: isC10Math ? 3 : fm >= 75 ? 4 : 3,
      content: hasContent ? (isC10Math ? v2 : v1) : null,
      versions: isC10Math
        ? [
            { version: 1, content: v1, at: ago(3), note: "First submission" },
            { version: 2, content: v2, at: stampAt(yesterday, "16:30"), note: "Replaced Q5" },
          ]
        : hasContent && status !== "drafting"
          ? [{ version: 1, content: v1, at: submittedAt, note: "First submission" }]
          : [],
      answerKey: status === "approved" || status === "submitted",
      comments,
      // Newest first, like every event the services add.
      history: [
        ...(status === "approved" ? [{ id: `h-${i}-3`, at: approvedAt, by: sharma.name, text: "Approved" }] : []),
        ...(status === "redo" ? [{ id: `h-${i}-3`, at: ago(2), by: sharma.name, text: "Redo requested" }] : []),
        ...(isC10Math
          ? [
              { id: `h-${i}-2b`, at: stampAt(yesterday, "16:30"), by: setterName, text: "Submitted v2" },
              { id: `h-${i}-2`, at: ago(3), by: setterName, text: "Submitted v1" },
            ]
          : hasContent && status !== "drafting"
            ? [{ id: `h-${i}-2`, at: submittedAt, by: setterName, text: "Submitted v1" }]
            : []),
        { id: `h-${i}-1`, at: ago(30), by: "System", text: `Assigned to ${setter?.fullName ?? "—"}` },
      ],
      locked: status === "approved",
      remindedAt: null,
    });
  });
  /* Separate Computer practical papers (50 practical marks) for classes 7–10. */
  for (const c of classIds.filter((x) => gradeOf(x) >= 7)) {
    const setup = setups.find((x) => x.examId === t2.id && x.classId === c && x.subjectId === "computer");
    if (!setup?.practicalFM) continue;
    const content = generateContent({ school: seedProfile().schoolName, exam: examTitle, grade: gradeOf(c), subjectId: "computer", subjectName: "Computer (Practical)", fm: setup.practicalFM, passMarks: setup.passPractical, time: "3 hrs", seed: `${t2.id}-${c}-practical` });
    papers.push({
      id: `pp-${t2.id}-${c}-computer-practical`,
      examId: t2.id,
      classId: c,
      subjectId: "computer",
      isPractical: true,
      setterId: setterFor(c, "computer"),
      deadline: t2.papersDeadline,
      status: "approved",
      version: 1,
      pages: 3,
      content,
      versions: [{ version: 1, content, at: ago(8), note: "First submission" }],
      answerKey: true,
      comments: [],
      history: [{ id: `h-${c}-practical`, at: ago(7), by: sharma.name, text: "Approved" }],
      locked: true,
      remindedAt: null,
    });
  }
  // First Terminal papers: all approved and locked (history).
  for (const { c, s } of order) {
    papers.push({ id: `pp-${t1.id}-${c}-${s}`, examId: t1.id, classId: c, subjectId: s, setterId: setterFor(c, s), deadline: t1.papersDeadline, status: "approved", version: 1, pages: 4, content: null, versions: [], answerKey: true, comments: [], history: [], locked: true, remindedAt: null });
  }

  const pastQuestions = [
    { subjectId: "math", grade: 10, source: "2024 Final Q9", text: "Prove that the sum of the interior angles of a triangle is 180°." },
    { subjectId: "math", grade: 10, source: "2024 Second Terminal Q3", text: "Find the slope of the line joining (1, 2) and (3, 6)." },
    { subjectId: "science", grade: 9, source: "2024 Final Q4", text: "Describe an experiment on physics." },
  ];

  /* Routine (both terminal exams; Second Terminal is published). */
  const routineRules: RoutineRules = { gapDays: 2, hardSubjects: HARD_SUBJECTS };
  const practicalOf = (examId: string, classId: string) => papers.filter((p) => p.examId === examId && p.classId === classId && p.isPractical).map((p) => ({ subjectId: p.subjectId, isPractical: true }));
  const routineFor = (e: Exam, days: string[]) =>
    generateRoutine({ examId: e.id, days, classes: e.classIds.map((classId) => ({ classId, subjects: [...EXAM_SUBJECTS.map((subjectId) => ({ subjectId, isPractical: false })), ...practicalOf(e.id, classId)] })), rules: routineRules, start: e.startTime, end: e.endTime });
  const routine = [...routineFor(t1, t1Days), ...routineFor(t2, t2Days)];

  /* Rooms: the school's classrooms, 6 × 6 desks. */
  const rooms: ExamRoom[] = input.rooms
    .filter((r) => r.type === "classroom")
    .map((r) => ({ id: r.id, name: r.name.replace(/^R-/, "Room "), rows: 6, cols: 6, floor: Number(r.name.match(/\d/)?.[0] ?? 1) }))
    .sort((a, b) => a.name.localeCompare(b.name));

  /* Seating for every Second Terminal day; a few students need the ground floor. */
  const seatingRules: SeatingRules = { mixClasses: true, gapSeat: false, separateSiblings: true, groundFloorSpecialNeeds: true };
  const specialNeeds = input.students.filter((_, i) => i % 211 === 17).map((s) => s.id);
  const studentsByClass = new Map<string, RosterStudent[]>();
  for (const st of input.students) {
    const classId = input.sections.find((x) => x.id === st.sectionId)?.classId;
    if (classId) studentsByClass.set(classId, [...(studentsByClass.get(classId) ?? []), st]);
  }
  const seats: SeatAssignment[] = [];
  const duties: InvigilationDuty[] = [];
  const onLeave = (teacherId: string, date: string) => input.approvedLeaves.some((l) => l.teacherId === teacherId && l.from <= date && date <= l.to);
  const subjectsOfTeacher = new Map<string, string[]>();
  for (const a of input.assignments) if (a.teacherId) subjectsOfTeacher.set(a.teacherId, [...new Set([...(subjectsOfTeacher.get(a.teacherId) ?? []), a.subjectId])]);
  const candidates = input.teachers.filter((t) => t.active).map((t) => ({ id: t.id, name: t.name, subjectIds: subjectsOfTeacher.get(t.id) ?? [], unavailable: (d: string) => onLeave(t.id, d) }));
  const dutySlots: { date: string; roomId: string; subjectIds: string[] }[] = [];
  for (const date of t2Days) {
    const writing = routine.filter((r) => r.examId === t2.id && r.date === date);
    const pool = writing.flatMap((r) => (studentsByClass.get(r.classId) ?? []).map((st) => ({ id: st.id, classId: r.classId, siblingKey: siblingKeyOf(st.id), specialNeeds: specialNeeds.includes(st.id) })));
    const plan = generateSeating(pool, rooms, seatingRules, hashSeed(`${t2.id}-${date}`));
    for (const s of plan.seats) seats.push({ examId: t2.id, date, roomId: s.roomId, row: s.row, col: s.col, studentId: s.studentId, classId: s.classId });
    const used = [...new Set(plan.seats.map((s) => s.roomId))];
    for (const roomId of used) {
      const inRoom = new Set(plan.seats.filter((s) => s.roomId === roomId).map((s) => s.classId));
      dutySlots.push({ date, roomId, subjectIds: writing.filter((r) => inRoom.has(r.classId)).map((r) => r.subjectId) });
    }
  }
  // The first exam day has 4 rooms without an invigilator yet ("in progress").
  const firstDay = t2Days[0];
  let skipped = 0;
  const assigned = assignInvigilators(dutySlots, candidates, (slot) => {
    if (slot.date === firstDay && skipped < 4 && hashSeed(slot.roomId) % 3 === 0) {
      skipped++;
      return true;
    }
    return false;
  });
  assigned.forEach((d, i) => duties.push({ id: `duty-${i + 1}`, examId: t2.id, date: d.date, roomId: d.roomId, teacherId: d.teacherId, source: "auto" }));

  /* First Terminal marks for every student, with last session's final as history. */
  const marks: MarksEntry[] = [];
  const abilityOf = new Map<string, number>();
  const previous: Record<string, number> = {};
  for (const st of input.students) {
    const sec = input.sections.find((x) => x.id === st.sectionId);
    if (!sec) continue;
    const r = mulberry32(hashSeed(`marks-${st.id}`));
    // Ability ~ 0.68 ± 0.16: most pass, about 6% fail a subject.
    // A few high achievers (about one in fourteen) on top of the bell curve.
    // The curve is tuned so First Terminal gives the school's headline figures
    // (94.2% pass, GPA 3.12); Class 8A keeps its own, which the promotion design uses.
    const [base, spread] = seedProfile().pinned && st.sectionId === "c8-A" ? [0.67, 0.26] : [0.6475, 0.2392];
    const ability = hashSeed(`ace-${st.id}`) % 13 === 0 ? 0.91 + r() * 0.07 : Math.min(0.97, Math.max(0.28, base + (r() + r() + r() - 1.5) * spread));
    for (const subjectId of EXAM_SUBJECTS) {
      const setup = defaultSetup(t1.id, sec.classId, sec.grade, subjectId);
      // Class 9 found the First Terminal's Mathematics hard (the AI summary picks it up).
      const dip = subjectId === "math" && sec.grade === 9 ? 0.1 : 0;
      const pct = Math.min(0.99, Math.max(0.12, ability - dip + (r() - 0.5) * 0.18));
      const absent = r() < 0.004;
      const theory = absent ? null : Math.round(setup.theoryFM * pct);
      const practical = absent || !setup.practicalFM ? null : Math.round(setup.practicalFM * Math.min(1, 0.72 + pct * 0.25));
      marks.push({ examId: t1.id, studentId: st.id, sectionId: st.sectionId, subjectId, theory, practical, absent });
      abilityOf.set(st.id, ability);
      // Weaker students did worse still in last session's final, so this exam shows a gain.
      previous[`${st.id}|${subjectId}`] = Math.round(Math.min(98, Math.max(15, (ability + (r() - 0.5) * 0.1 - (ability < 0.58 ? 0.1 : 0)) * 100)));
    }
  }
  // The four design anomalies.
  const pickStudent = (sectionId: string, k = 0) => input.students.filter((s) => s.sectionId === sectionId)[k];
  const setMark = (studentId: string | undefined, subjectId: string, theory: number, practical?: number) => {
    const m = marks.find((x) => x.examId === t1.id && x.studentId === studentId && x.subjectId === subjectId);
    if (m) Object.assign(m, { theory, absent: false, ...(practical !== undefined ? { practical } : {}) });
  };
  const jump = pickStudent(seedSection("c9-B"), 2);
  setMark(jump?.id, "math", 98);
  if (jump) previous[`${jump.id}|math`] = 41;
  const typo = pickStudent(seedSection("c9-B"), 5);
  setMark(typo?.id, "math", 98);
  if (typo) previous[`${typo.id}|math`] = 88;
  const over = pickStudent("c10-A", 1);
  setMark(over?.id, "science", 70, 28);
  for (const st of input.students.filter((s) => s.sectionId === "c8-A")) setMark(st.id, "english", 72, 24);
  const setupMap = new Map(EXAM_SUBJECTS.map((s) => [s, { theoryFM: s === "math" ? 100 : s === "computer" ? 50 : 75, practicalFM: s === "math" ? 0 : s === "computer" ? 50 : 25 }]));
  const raw = detectAnomalies({ entries: marks.filter((m) => m.examId === t1.id && Number(m.sectionId.slice(1, m.sectionId.indexOf("-"))) >= 4), setups: setupMap, previous: new Map(Object.entries(previous)) });
  const designed = [
    raw.find((f) => f.studentId === jump?.id && f.subjectId === "math"),
    raw.find((f) => f.studentId === over?.id && f.subjectId === "science"),
    raw.find((f) => f.sectionId === "c8-A" && f.subjectId === "english" && f.studentId === null),
    raw.find((f) => f.studentId === typo?.id && f.subjectId === "math"),
  ].filter((f): f is NonNullable<typeof f> => Boolean(f));
  const flags: MarksFlag[] = designed.map((f, i) => ({ ...f, id: `flag-${i + 1}`, resolved: false }));

  /* The demo student (8A), as in the Results designs: First Terminal GPA 3.40 with
     Science strongest and Mathematics to practise; last year's Final GPA 3.20.
     English keeps the class-wide 72 / 24 (a designed anomaly). Set after the
     anomaly check, so the admin flags don't change. */
  const demo = input.demo ? input.students.find((st) => st.id === input.demo!.studentId && st.sectionId === input.demo!.sectionId) : undefined;
  if (demo) {
    const plan: [string, number, number | undefined, number][] = [
      ["nepali", 58, 21, 76],
      ["math", 64, undefined, 69],
      ["science", 73, 25, 89],
      ["social", 57, 21, 75],
      ["computer", 35, 42, 69],
    ];
    for (const [subjectId, theory, practical, before] of plan) {
      setMark(demo.id, subjectId, theory, practical);
      previous[`${demo.id}|${subjectId}`] = before;
    }
    previous[`${demo.id}|english`] = 88;
  }

  /* Last session's Final, as marks: each student's subject % from `previous`, split
     into theory and practical. Results come from the grading engine like any exam. */
  const lastFinal = exams.find((e) => e.id === "ex-p3");
  if (lastFinal)
    for (const st of input.students) {
      const sec = input.sections.find((x) => x.id === st.sectionId);
      if (!sec) continue;
      for (const subjectId of EXAM_SUBJECTS) {
        const pct = previous[`${st.id}|${subjectId}`];
        if (pct === undefined) continue;
        const setup = defaultSetup(lastFinal.id, sec.classId, sec.grade, subjectId);
        const full = setup.theoryFM + (setup.practicalFM || 0);
        const total = Math.round((pct / 100) * full);
        const practical = setup.practicalFM ? Math.min(setup.practicalFM, total, Math.round(setup.practicalFM * Math.min(1, 0.72 + (pct / 100) * 0.25))) : null;
        const theory = Math.max(0, Math.min(setup.theoryFM, total - (practical ?? 0)));
        marks.push({ examId: lastFinal.id, studentId: st.id, sectionId: st.sectionId, subjectId, theory, practical, absent: false });
      }
    }

  /* First Terminal marks sheets: mostly approved; in classes 6–10 some are only
     verified or entered (the post-result re-check), plus the flagged ones. */
  const checkStatus = (sectionId: string, grade: number, subjectId: string): MarksSheet["status"] => {
    if (flags.some((f) => f.sectionId === sectionId && f.subjectId === subjectId)) return "entered";
    if (grade < 6) return "approved";
    const r = hashSeed(`sheet:${sectionId}:${subjectId}`) % 100;
    return r < 58 ? "approved" : r < 82 ? "verified" : "entered";
  };
  const sheets: MarksSheet[] = input.sections.flatMap((sec) =>
    EXAM_SUBJECTS.map((subjectId) => ({
      examId: t1.id,
      sectionId: sec.id,
      subjectId,
      status: checkStatus(sec.id, sec.grade, subjectId),
      teacherId: input.assignments.find((a) => a.sectionId === sec.id && a.subjectId === subjectId)?.teacherId ?? null,
      submittedAt: add(t1Days[t1Days.length - 1], 2) + "T11:00:00.000Z",
      note: null,
    })),
  );

  /* Grading. */
  const grading: GradingSettings = {
    schemes: [
      { id: "scheme-letter", name: "Letter Grade (GPA)", type: "letter-gpa", bands: NEB_BANDS.map((b) => ({ ...b })), appliesTo: classIds.filter((c) => gradeOf(c) >= 4) },
      { id: "scheme-descriptive", name: "Descriptive (no GPA)", type: "descriptive", bands: DESCRIPTIVE_BANDS.map((b) => ({ ...b })), appliesTo: classIds.filter((c) => gradeOf(c) <= 3) },
    ],
    pass: { separate: true, failIfAnySubjectFails: true, absentIsFail: true, graceMarks: 0 },
    weights: [
      { id: t1.id, label: "First Terminal", pct: 20 },
      { id: t2.id, label: "Second Terminal", pct: 30 },
      { id: fin.id, label: "Final", pct: 40 },
      { id: "class-tests", label: "Class Tests", pct: 10 },
    ],
    ranking: { by: "gpa", scope: "section", rankFailed: false },
    remarks: { mode: "ai" },
  };

  /* Class tests this month (classes 5–10): 46 in all. 9A and 8B have one every
     day this week; three teachers have missed some; five wait for approval. */
  const policy: TestPolicy = { weeklyPerSubject: 1, monthlyWhen: "last-week", weeklyMax: 20, monthlyMax: 50, countsTowardFinal: true, finalPct: 10, needsApproval: true, maxPerClassPerDay: 2 };
  const TESTS_THIS_MONTH = 46;
  const classTests: ClassTest[] = [];
  const monthStart = `${today.slice(0, 7)}-01`;
  const monthDays: string[] = [];
  for (let d = monthStart; d.slice(0, 7) === today.slice(0, 7); d = add(d, 1)) if (!isSaturday(d)) monthDays.push(d);
  const weekStartDay = add(today, -parseIsoDay(today).getDay());
  // Earlier weeks of the month (this week is laid out by hand below).
  const earlier = monthDays.filter((d) => d < weekStartDay);
  const pastDays = earlier.length ? earlier : monthDays.filter((d) => d < today);
  const thisWeek = Array.from({ length: 6 }, (_, i) => add(weekStartDay, i));
  const upper = input.sections.filter((x) => x.grade >= 5);
  const teacherOf = (sectionId: string, subjectId: string) => input.assignments.find((a) => a.sectionId === sectionId && a.subjectId === subjectId)?.teacherId ?? null;
  const perDay = new Map<string, number>();
  const addTest = (sectionId: string, subjectId: string, date: string, kind: ClassTest["kind"], approval: ClassTest["approval"] = "approved") => {
    const k = `${sectionId}|${date}`;
    if ((perDay.get(k) ?? 0) >= policy.maxPerClassPerDay) return null;
    perDay.set(k, (perDay.get(k) ?? 0) + 1);
    const list = CHAPTERS[subjectId] ?? [["Chapter", 0]];
    const test: ClassTest = {
      id: `ct-${classTests.length + 1}`,
      sessionId,
      kind,
      teacherId: teacherOf(sectionId, subjectId) ?? setterFor(sectionId.split("-")[0], subjectId),
      sectionId,
      subjectId,
      date,
      maxMarks: kind === "monthly" ? policy.monthlyMax : policy.weeklyMax,
      topic: `${list[Math.floor(rand() * list.length)][0]} test`,
      approval,
      aiNote: null,
      avgScore: null,
    };
    classTests.push(test);
    return test;
  };
  const b8 = seedSection("c8-B");
  const week: Record<string, string[]> = { "c9-A": ["math", "english", "science", "math", "nepali", "science"], [b8]: ["science", "math", "english", "science", "math"] };
  for (const [sectionId, list] of Object.entries(week)) list.forEach((subjectId, i) => addTest(sectionId, subjectId, thisWeek[i], (sectionId === "c9-A" ? i === 2 || i === 5 : i === 0) ? "monthly" : "weekly"));
  // 9A has a second test on Wednesday (the daily maximum the policy allows).
  addTest("c9-A", "social", thisWeek[3], "weekly");
  // Waiting for approval.
  addTest(b8, "computer", thisWeek[5], "weekly", "pending");
  const noted = addTest(seedSection("c7-C"), "english", thisWeek[4], "weekly", "pending");
  if (noted) noted.aiNote = "Same topic tested last week — consider Chapter 6";
  addTest("c6-A", "math", thisWeek[5], "weekly", "pending");
  addTest(seedSection("c5-B"), "social", add(weekStartDay, 7), "monthly", "pending");
  addTest(b8, "science", add(weekStartDay, 7), "monthly", "pending");
  // 8A (the student app's demo class) has two tests coming up this week and next.
  // The holidays are school dates; in demo mode the exam calendar runs on another date.
  const closed = (d: string) => { const s = toSchoolDate(d); return input.holidays.some((h) => h.from <= s && s <= h.to); };
  const ahead = (days: number) => Array.from({ length: 30 }, (_, i) => add(today, days + i)).find((d) => !isSaturday(d) && !closed(d)) ?? null;
  const soon = [ahead(2), ahead(4)];
  if (soon[0]) addTest("c8-A", "math", soon[0], "weekly");
  if (soon[1] && soon[1] !== soon[0]) addTest("c8-A", "science", soon[1], "weekly");
  /* Three teachers behind schedule: five tests due so far, some not held. */
  const behind: { name: string; done: number }[] = [
    { name: "Sita Gurung", done: 4 },
    { name: "Rajan Thapa", done: 2 },
    { name: "Anita Karki", done: 1 },
  ];
  const behindIds = new Map<string, number>();
  behind.forEach((b, bi) => {
    const teacher = input.teachers.find((t) => t.fullName === b.name && input.assignments.some((a) => a.teacherId === t.id));
    const id = teacher?.id ?? input.assignments.filter((a) => a.teacherId)[bi * 7]?.teacherId;
    if (!id) return;
    behindIds.set(id, b.done);
    const own = input.assignments.filter((a) => a.teacherId === id && (EXAM_SUBJECTS as readonly string[]).includes(a.subjectId));
    for (let k = 0; own.length && classTests.filter((t) => t.teacherId === id && t.date < today).length < 5 && k < 60; k++) {
      const a = own[k % own.length];
      const test = addTest(a.sectionId, a.subjectId, pastDays[(k * 3 + bi) % pastDays.length], "weekly");
      if (test) test.teacherId = id;
    }
  });
  // Everyone else fills the rest of the month.
  for (let k = 0; classTests.length < TESTS_THIS_MONTH && k < 600; k++) {
    const sec = upper[(k * 5) % upper.length];
    if (week[sec.id]) continue;
    const subjectId = EXAM_SUBJECTS[(k * 7) % EXAM_SUBJECTS.length];
    const teacherId = teacherOf(sec.id, subjectId);
    if (teacherId && behindIds.has(teacherId)) continue;
    addTest(sec.id, subjectId, pastDays[(k * 11) % pastDays.length], "weekly");
  }
  // Marked tests: scores around a 72% average; the three teachers' latest ones are still not held.
  const spread = [0, 7, -6, 3, -4, 9, -9, 0];
  const heldBy = new Map<string, number>();
  let scored = 0;
  // Newest first, so a teacher who is behind has held the recent ones.
  for (const t of classTests.filter((x) => x.date < today && x.approval === "approved").sort((a, b) => b.date.localeCompare(a.date))) {
    const limit = t.teacherId ? behindIds.get(t.teacherId) : undefined;
    if (limit !== undefined && t.teacherId) {
      const held = heldBy.get(t.teacherId) ?? 0;
      if (held >= limit) continue;
      heldBy.set(t.teacherId, held + 1);
    }
    t.avgScore = 72 + spread[scored++ % spread.length];
  }

  /* The demo class's marked tests earlier this session (before this month, so the
     admin month views don't change): topics are Class 8 chapters, which the student
     app turns into chapter-wise performance. The demo student's marks are fixed. */
  const demoTests: [string, string, ClassTest["kind"], number, number, number][] = [
    // subject, topic, kind, days ago, class average %, demo student's marks
    ["math", "Triangles and quadrilaterals test", "weekly", 95, 74, 18],
    ["math", "Factorisation test", "weekly", 80, 72, 16],
    ["science", "Heat and light test", "monthly", 70, 71, 42],
    ["math", "Linear equations test", "monthly", 60, 66, 28],
    ["computer", "Variables and loops test", "weekly", 55, 76, 18],
    ["nepali", "पदवर्ग test", "weekly", 50, 70, 15],
    ["english", "Tenses test", "weekly", 45, 75, 16],
    ["math", "Quadratic equations test", "weekly", 38, 62, 10],
    ["social", "Map work test", "weekly", 30, 73, 17],
    ["math", "Circle theorems test", "weekly", 26, 68, 14],
  ];
  const before = (days: number) => {
    let d = add(today, -days);
    if (d >= monthStart) d = add(monthStart, -2);
    while (isSaturday(d) || closed(d)) d = add(d, -1);
    return d;
  };
  const demoTestScores = new Map<string, number>();
  if (input.demo && input.sections.some((x) => x.id === input.demo!.sectionId))
    for (const [subjectId, topic, kind, days, avg, mine] of demoTests) {
      const sectionId = input.demo.sectionId;
      const test: ClassTest = {
        id: `ct-${classTests.length + 1}`,
        sessionId,
        kind,
        teacherId: teacherOf(sectionId, subjectId),
        sectionId,
        subjectId,
        date: before(days),
        maxMarks: kind === "monthly" ? policy.monthlyMax : policy.weeklyMax,
        topic,
        approval: "approved",
        aiNote: null,
        avgScore: avg,
      };
      classTests.push(test);
      demoTestScores.set(test.id, mine);
    }
  // Every marked test keeps each student's marks, spread around the class average by ability.
  const bySection = new Map<string, RosterStudent[]>();
  for (const st of input.students) bySection.set(st.sectionId, [...(bySection.get(st.sectionId) ?? []), st]);
  for (const t of classTests) {
    if (t.avgScore === null) continue;
    const rr = mulberry32(hashSeed(`ct-scores-${t.id}`));
    const scores: Record<string, number> = {};
    for (const st of bySection.get(t.sectionId) ?? []) {
      const pct = Math.min(1, Math.max(0.2, t.avgScore / 100 + ((abilityOf.get(st.id) ?? 0.67) - 0.67) * 0.8 + (rr() - 0.5) * 0.12));
      scores[st.id] = Math.round(pct * t.maxMarks);
    }
    const mine = demoTestScores.get(t.id);
    if (mine !== undefined && input.demo) scores[input.demo.studentId] = mine;
    t.scores = scores;
  }

  /* Report cards for First Terminal: AI-drafted remarks, a few still pending. */
  const reportCards: ReportCard[] = input.students.map((st, i) => ({ examId: t1.id, studentId: st.id, remark: "", remarkSource: i % 23 === 4 ? "none" : "ai", status: i % 23 === 4 ? "remarks-pending" : "generated" }));
  const reportSettings: ReportCardSettings = { template: "modern", showRank: true, showAttendance: true, showChart: true, showQr: true, remarksMode: "ai", paperSize: "A4" };

  const notifications: ExamNotification[] = [
    { id: "en-1", at: ago(2), audience: "parents", message: "Second Terminal routine published" },
    { id: "en-2", at: ago(110), audience: "parents", message: "First Terminal results published" },
  ];

  const school = seedProfile();
  for (const rows of [sessions, exams, setups, papers, routine, rooms, seats, duties, marks, sheets, flags, classTests, reportCards, notifications]) stampTenant<object>(rows, school.schoolId);
  const seed: ExamSeed = {
    sessions,
    exams,
    setups,
    papers,
    chapters,
    pastQuestions,
    routine,
    routineRules,
    rooms,
    seats,
    duties,
    seatingRules,
    marks,
    sheets,
    flags,
    previous,
    grading,
    classTests,
    policy,
    reportCards,
    reportSettings,
    notifications,
    specialNeeds,
  };
  if (!school.empty) return seed;
  // A new school keeps the structure (sessions, grading, policies) but has no exams yet.
  return { ...seed, exams: [], setups: [], papers: [], pastQuestions: [], routine: [], seats: [], duties: [], marks: [], sheets: [], flags: [], previous: {}, classTests: [], reportCards: [], notifications: [], specialNeeds: [] };
}
