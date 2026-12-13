/**
 * Mock homework: a full three weeks plus next week for the demo class (8A),
 * a lighter set for every other class with a daily register. Pure: the store
 * passes in the classes, subjects, students and chapters.
 */
import { isoDay } from "@/lib/dates";
import { FRACTIONS_PAGES, genericPages, pageFile, type SamplePage } from "@/mocks/homeworkPages";
import { rngFor } from "@/mocks/students";
import type { Homework, HomeworkFile, Submission, SubmissionType } from "@/types/homework";

export interface HomeworkSeedSection {
  id: string;
  classId: string;
  grade: number;
  subjects: { subjectId: string; teacherId: string | null }[];
  studentIds: string[];
}

export interface HomeworkSeedInput {
  now: Date;
  sections: HomeworkSeedSection[];
  /** The demo class and student, seeded with every state the app shows. */
  demo: { sectionId: string; studentId: string } | null;
  chapters: (classId: string, subjectId: string) => { id: string; title: string }[];
  teacherName: (id: string | null) => string;
}

const TASKS: Record<string, { title: string; instructions: string; type: SubmissionType; marks: number | null }[]> = {
  math: [
    { title: "Exercise 5.1: linear equations", instructions: "Solve questions 1 to 12 in your copy. Show every step, then take a clear photo of each page.", type: "photo", marks: 10 },
    { title: "Word problems on percentages", instructions: "Answer the 8 word problems on page 74. Write the formula you used for each one.", type: "photo", marks: 10 },
    { title: "Graph of y = 2x + 1", instructions: "Draw the graph on graph paper for x from −3 to 3. Label both axes.", type: "photo", marks: 5 },
    { title: "Mental maths practice", instructions: "Practise the 20 quick sums on the worksheet with a timer. No need to hand anything in: mark it done when you finish.", type: "none", marks: null },
  ],
  science: [
    { title: "Label the parts of a flower", instructions: "Draw a flower and label the petal, sepal, stamen, pistil and ovary. Colour it neatly.", type: "photo", marks: 10 },
    { title: "Lab report: acids and bases", instructions: "Write up today's litmus test: aim, materials, method, observations and conclusion. Upload it as a PDF or Word file.", type: "file", marks: 20 },
    { title: "Why do we see lightning before thunder?", instructions: "Explain in 80–120 words, in your own words.", type: "text", marks: 5 },
  ],
  english: [
    { title: "Essay: A day I will never forget", instructions: "Write about 250 words. Plan with a beginning, middle and end. Check spelling before you submit.", type: "text", marks: 10 },
    { title: "Reading: The Gift of the Magi", instructions: "Read the story and answer questions 1–6 at the end of the chapter.", type: "photo", marks: 10 },
    { title: "Ten new words", instructions: "Find ten new words from this week's reading. Write each with its meaning and a sentence of your own.", type: "text", marks: 5 },
  ],
  nepali: [
    { title: "निबन्ध: मेरो गाउँ", instructions: "२०० शब्दमा निबन्ध लेख्नुहोस्। सफा अक्षरमा लेखेर फोटो पठाउनुहोस्।", type: "photo", marks: 10 },
    { title: "व्याकरण अभ्यास: काल", instructions: "पाठ्यपुस्तकको अभ्यास ५ का प्रश्नहरू हल गर्नुहोस्।", type: "photo", marks: 10 },
  ],
  social: [
    { title: "Map work: provinces of Nepal", instructions: "On a blank map, mark the seven provinces and their capitals.", type: "photo", marks: 10 },
    { title: "Project: local festival", instructions: "Make a short report (2 pages) on a festival in your area: when, how and why it is celebrated. Upload a PDF.", type: "file", marks: 20 },
  ],
  computer: [
    { title: "Spreadsheet: class budget", instructions: "Make a simple budget in a spreadsheet with SUM and AVERAGE formulas. Upload the file.", type: "file", marks: 10 },
    { title: "Parts of a computer", instructions: "List the input, output and storage devices you use at home or school.", type: "text", marks: 5 },
  ],
  hpe: [
    { title: "Daily stretching log", instructions: "Stretch for 10 minutes every morning this week. Mark it done on Friday.", type: "none", marks: null },
    { title: "Balanced diet chart", instructions: "Draw a chart of one day's balanced meals for your family.", type: "photo", marks: 5 },
  ],
};

const FALLBACK = [
  { title: "Chapter questions", instructions: "Answer the questions at the end of the chapter in your copy.", type: "photo" as SubmissionType, marks: 10 },
  { title: "Short answer", instructions: "Answer in 60–100 words.", type: "text" as SubmissionType, marks: 5 },
];

const FEEDBACK_GOOD = ["Well done, neat and correct.", "Excellent work. Keep it up!", "Good effort. Your steps are clear.", "Very good. Nice handwriting."];
const FEEDBACK_OK = ["Good try. Check question 5 again.", "Some answers need more detail.", "Please show your working next time.", "Correct ideas, but write more neatly."];
const RETURN_NOTES = "Questions 4 and 7 are not finished. Please complete them and send a new photo.";

const at = (now: Date, days: number, hh: number, mm = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hh, mm).toISOString();
/** Saturday is the weekly day off: nothing is due or set on it. */
const schoolDay = (now: Date, days: number) => {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return d.getDay() === 6 ? days - 1 : days;
};

function sampleFile(name: string, type: string): HomeworkFile {
  return { id: `f-${name}`, name, type, size: 180_000 + (name.length * 9_731) % 400_000, url: null };
}

function taskFor(subjectId: string, i: number) {
  const list = TASKS[subjectId] ?? FALLBACK;
  return list[i % list.length];
}

/** The demo class: 25 homework items, each with a planned state for the demo student. */
const DEMO_PLAN: { day: number; due: number; plan: "checked" | "returned" | "overdue-open" | "overdue-closed" | "submitted" | "late" | "todo" | "checked-late" }[] = [
  { day: -21, due: -19, plan: "checked" },
  { day: -20, due: -18, plan: "checked" },
  { day: -19, due: -17, plan: "checked-late" },
  { day: -18, due: -15, plan: "checked" },
  { day: -17, due: -14, plan: "checked" },
  { day: -15, due: -13, plan: "checked" },
  { day: -14, due: -12, plan: "overdue-closed" },
  { day: -13, due: -11, plan: "checked" },
  { day: -12, due: -10, plan: "checked" },
  { day: -11, due: -8, plan: "checked" },
  { day: -10, due: -7, plan: "returned" },
  { day: -8, due: -6, plan: "checked" },
  { day: -7, due: -5, plan: "checked" },
  { day: -6, due: -4, plan: "late" },
  { day: -5, due: -3, plan: "submitted" },
  { day: -4, due: -2, plan: "overdue-open" },
  { day: -3, due: -1, plan: "submitted" },
  { day: -2, due: -1, plan: "submitted" },
  { day: -2, due: 0, plan: "todo" },
  { day: -1, due: 0, plan: "todo" },
  { day: -1, due: 1, plan: "todo" },
  { day: 0, due: 3, plan: "todo" },
  { day: 0, due: 4, plan: "todo" },
  { day: 0, due: 5, plan: "todo" },
  { day: 0, due: 6, plan: "todo" },
];

/**
 * The demo student's story, matching the designs: what each planned item is
 * about. Keyed by the index in DEMO_PLAN. `mark` is the demo student's mark
 * out of 10 for checked work.
 */
interface StoryItem {
  subjectId: string;
  title: string;
  instructions: string;
  type: SubmissionType;
  marks: number | null;
  /** Days from today the work is due (moves the due date). */
  dueIn?: number;
  chapter?: RegExp;
  attachments?: HomeworkFile[];
  mark?: number;
  feedback?: string;
  note?: string;
  pages?: SamplePage[];
}

const FRACTION_STEPS = "Solve the questions in your copy. Show every step and simplify each answer.";

const STORY: Record<number, StoryItem> = {
  0: { subjectId: "math", title: "Exercise 1.3 — Sets", instructions: "Questions 1–8. Draw a Venn diagram for 6 and 7.", type: "photo", marks: 10, mark: 8, chapter: /set/i },
  3: { subjectId: "math", title: "Exercise 2.1 — Integers", instructions: "Questions 1–12 on page 31.", type: "photo", marks: 10, mark: 9, chapter: /integer|number/i },
  5: { subjectId: "math", title: "Exercise 2.4 — Rational numbers", instructions: "Questions 1–10. Show them on a number line where asked.", type: "photo", marks: 10, mark: 7, chapter: /rational|number/i },
  8: { subjectId: "math", title: "Exercise 3.2 — Ratio and proportion", instructions: "Word problems 1–8 on page 52.", type: "photo", marks: 10, mark: 10, chapter: /ratio|proportion/i },
  9: { subjectId: "math", title: "Exercise 3.5 — Percentages", instructions: "Questions 1–10. Write the formula you used for each.", type: "photo", marks: 10, mark: 8, chapter: /percent/i },
  10: {
    subjectId: "nepali",
    title: "व्याकरण अभ्यास: काल",
    instructions: "पाठ्यपुस्तकको अभ्यास ५ का प्रश्नहरू हल गर्नुहोस्। प्रत्येक वाक्यको काल पहिचान गर्नुहोस्।",
    type: "photo",
    marks: 10,
    dueIn: 1,
    feedback: "प्रश्न ४ र ७ अपूरा छन्। पूरा गरेर फेरि फोटो पठाउनुहोस्।",
  },
  12: {
    subjectId: "math",
    title: "Exercise 4.1 — Fractions",
    instructions: `Questions 1–8 on page 63. ${FRACTION_STEPS}`,
    type: "photo",
    marks: 10,
    mark: 9,
    chapter: /fraction/i,
    feedback: "Very neat work! Check Q7 again — you forgot to simplify the final answer. Keep practising mixed fractions.",
    note: "Q7 was difficult.",
    pages: FRACTIONS_PAGES,
  },
  15: { subjectId: "science", title: "Why do we see lightning before thunder?", instructions: "Explain in 80–120 words, in your own words. Use the idea of the speed of light and the speed of sound.", type: "text", marks: 5, chapter: /sound|light/i },
  18: {
    subjectId: "social",
    title: "Map work: provinces of Nepal",
    instructions: "Draw the map of Nepal and mark all 7 provinces with their capitals.\nUse different colours for each province and add a legend.",
    type: "photo",
    marks: 10,
    chapter: /federal|province|nepal/i,
    attachments: [
      { id: "f-nepal-outline", name: "Nepal_outline_map.pdf", type: "application/pdf", size: 240 * 1024, url: null },
      { ...pageFile("legend", { heading: "Legend", lines: ["Koshi — Biratnagar", "Madhesh — Janakpur", "Bagmati — Hetauda", "Gandaki — Pokhara"] }), name: "Example_legend.jpg", size: 120 * 1024 },
    ],
  },
  19: { subjectId: "math", title: "Exercise 4.2 — Fractions (Q1–Q10)", instructions: `Questions 1–10 on page 66. ${FRACTION_STEPS}`, type: "photo", marks: 10, dueIn: 1, chapter: /fraction/i },
  22: { subjectId: "english", title: "Write a letter to your friend about Tihar", instructions: "Write an informal letter (150–200 words) telling a friend how your family celebrated Tihar. Use the letter format from Unit 6.", type: "text", marks: 10 },
};

export function createHomeworkSeed(input: HomeworkSeedInput): { homework: Homework[]; submissions: Submission[] } {
  const { now } = input;
  const homework: Homework[] = [];
  const submissions: Submission[] = [];
  let seq = 0;

  const make = (sec: HomeworkSeedSection, k: number, day: number, due: number): Homework | null => {
    const subj = sec.subjects[k % sec.subjects.length];
    if (!subj) return null;
    const task = taskFor(subj.subjectId, Math.floor(k / sec.subjects.length) + k);
    const chapters = input.chapters(sec.classId, subj.subjectId);
    const chapter = chapters.length ? chapters[(k * 3) % chapters.length] : null;
    const set = schoolDay(now, day);
    const dueDay = Math.max(set, schoolDay(now, due));
    const allowLate = k % 3 !== 1;
    const hw: Homework = {
      id: `hw-${sec.id}-${++seq}`,
      classId: sec.classId,
      sectionIds: [sec.id],
      subjectId: subj.subjectId,
      teacherId: subj.teacherId,
      title: task.title,
      instructions: task.instructions,
      attachments: k % 4 === 0 ? [sampleFile(`${task.title.slice(0, 18).trim().replace(/\W+/g, "-")}-worksheet.pdf`, "application/pdf")] : [],
      chapterId: chapter?.id ?? null,
      assignedAt: at(now, set, 7, 5 + (k % 4) * 10),
      dueAt: at(now, dueDay, 17),
      submissionType: task.type,
      maxMarks: task.marks,
      allowLate,
      lateUntil: allowLate ? at(now, dueDay + 3, 17) : null,
      status: "published",
    };
    homework.push(hw);
    return hw;
  };

  const submission = (hw: Homework, studentId: string, status: Submission["status"], rand: () => number, lateDays = 0): Submission => {
    const due = new Date(hw.dueAt);
    const sent = new Date(due.getTime() + (lateDays > 0 ? lateDays * 86_400_000 - 3_600_000 * 5 : -3_600_000 * (2 + Math.floor(rand() * 30))));
    const checked = status === "checked" || status === "returned";
    const marks = checked && hw.maxMarks !== null && status === "checked" ? Math.max(1, Math.round(hw.maxMarks * (0.55 + rand() * 0.45))) : null;
    const good = marks !== null && hw.maxMarks ? marks / hw.maxMarks >= 0.8 : rand() > 0.5;
    const files =
      hw.submissionType === "photo"
        ? [sampleFile(`page-1-${hw.id}.jpg`, "image/jpeg"), sampleFile(`page-2-${hw.id}.jpg`, "image/jpeg")]
        : hw.submissionType === "file"
          ? [sampleFile(`${hw.title.slice(0, 16).trim().replace(/\W+/g, "-")}.pdf`, "application/pdf")]
          : [];
    return {
      id: `sub-${hw.id}-${studentId}`,
      homeworkId: hw.id,
      studentId,
      status,
      text: hw.submissionType === "text" ? "My answer is written here. I have explained it in my own words and checked the spelling." : null,
      files,
      submittedAt: sent.toISOString(),
      marks,
      feedback: status === "returned" ? RETURN_NOTES : checked ? (good ? FEEDBACK_GOOD : FEEDBACK_OK)[Math.floor(rand() * 4)] : null,
      checkedAt: checked ? new Date(due.getTime() + 86_400_000 * (1 + Math.floor(rand() * 2))).toISOString() : null,
      checkedBy: checked ? input.teacherName(hw.teacherId) : null,
      attempts: 1,
    };
  };

  /** Classmates: most hand in on time; older work is checked. */
  const classmates = (hw: Homework, ids: string[]) => {
    const dueIn = (new Date(hw.dueAt).getTime() - now.getTime()) / 86_400_000;
    for (const id of ids) {
      const rand = rngFor(`hw-${hw.id}-${id}`);
      const roll = rand();
      if (dueIn > 0 && roll > 0.35) continue; // not yet
      if (roll > 0.93) continue; // missing
      const late = roll > 0.85 ? 1 : 0;
      const status: Submission["status"] = dueIn < -3 ? (roll > 0.9 ? "returned" : "checked") : late ? "late" : "submitted";
      submissions.push(submission(hw, id, status, rand, late));
    }
  };

  for (const sec of input.sections) {
    const isDemo = input.demo?.sectionId === sec.id;
    if (isDemo && input.demo) {
      DEMO_PLAN.forEach((p, k) => {
        const hw = make(sec, k, p.day, p.due);
        if (!hw) return;
        const story = STORY[k];
        if (story) {
          const subj = sec.subjects.find((x) => x.subjectId === story.subjectId);
          if (subj) {
            const chapters = input.chapters(sec.classId, story.subjectId);
            const chapter = (story.chapter && chapters.find((c) => story.chapter!.test(c.title))) ?? chapters[0] ?? null;
            Object.assign(hw, { subjectId: story.subjectId, teacherId: subj.teacherId, title: story.title, instructions: story.instructions, submissionType: story.type, maxMarks: story.marks, chapterId: chapter?.id ?? null, attachments: story.attachments ?? [] });
            if (story.dueIn !== undefined) {
              const dueDay = schoolDay(now, story.dueIn);
              Object.assign(hw, { dueAt: at(now, dueDay, 17), lateUntil: hw.allowLate ? at(now, dueDay + 3, 17) : null });
            }
          }
        }
        if (p.plan === "overdue-closed") Object.assign(hw, { allowLate: false, lateUntil: null });
        if (p.plan === "overdue-open") Object.assign(hw, { allowLate: true, lateUntil: at(now, schoolDay(now, 3), 17) });
        if (p.plan === "returned") Object.assign(hw, { submissionType: "photo" as const, maxMarks: hw.maxMarks ?? 10 });
        const me = input.demo!.studentId;
        const rand = rngFor(`hw-${hw.id}-${me}`);
        if (p.plan === "checked") submissions.push(submission(hw, me, "checked", rand));
        if (p.plan === "checked-late") submissions.push({ ...submission(hw, me, "checked", rand, 1) });
        if (p.plan === "returned") submissions.push(submission(hw, me, "returned", rand));
        if (p.plan === "submitted") submissions.push(submission(hw, me, "submitted", rand));
        if (p.plan === "late") submissions.push(submission(hw, me, "late", rand, 1));
        classmates(hw, sec.studentIds.filter((id) => id !== me));
        // The demo student's own copy: their mark, the teacher's words, their note and pages.
        const mine = submissions.find((x) => x.homeworkId === hw.id && x.studentId === me);
        if (mine && story && hw.subjectId === story.subjectId) {
          if (story.mark !== undefined && mine.status === "checked") mine.marks = story.mark;
          if (story.feedback) mine.feedback = story.feedback;
          if (story.note) mine.note = story.note;
          if (hw.submissionType === "photo") {
            const pages = story.pages ?? genericPages(hw.title);
            mine.files = pages.map((pg, i) => pageFile(`${hw.id}-p${i + 1}`, pg));
            if (mine.status === "checked") mine.annotatedPages = pages.map((pg, i) => pageFile(`${hw.id}-p${i + 1}`, pg, true));
          }
          // Checked the afternoon after it was due.
          if (mine.status === "checked") mine.checkedAt = at(new Date(hw.dueAt), 1, 16, 12);
          // Sent back with a new due date: it was handed in and checked before that.
          if (story.dueIn !== undefined && mine.status === "returned") Object.assign(mine, { submittedAt: at(now, p.due - 1, 19), checkedAt: at(now, p.due + 1, 15) });
        }
      });
      // Every title appears once: a repeat (or a story title) takes the subject's next unused task.
      const mineHw = homework.filter((h) => h.sectionIds[0] === sec.id);
      const used = new Set(Object.values(STORY).map((x) => x.title));
      mineHw.forEach((h, k) => {
        if (STORY[k]) return;
        if (used.has(h.title)) {
          const list = TASKS[h.subjectId] ?? FALLBACK;
          // Same way of handing in, since the demo submissions are already made for it.
          const alt = list.find((t) => !used.has(t.title) && t.type === h.submissionType);
          if (alt) Object.assign(h, { title: alt.title, instructions: alt.instructions });
          else h.title = `${h.title} · week ${[...used].filter((t) => t.startsWith(h.title)).length + 1}`;
        }
        used.add(h.title);
      });
      // Due today: one is a photo, so the camera flow is there to try.
      const today = homework.filter((h) => h.sectionIds[0] === sec.id && isoDay(new Date(h.dueAt)) === isoDay(now));
      if (today[0]) Object.assign(today[0], { submissionType: "photo" as const, maxMarks: today[0].maxMarks ?? 10 });
      continue;
    }
    // Every other class: six pieces over two weeks and the next few days.
    [
      [-12, -10],
      [-9, -7],
      [-6, -4],
      [-4, -2],
      [-1, 1],
      [0, 3],
    ].forEach(([day, due], k) => {
      const hw = make(sec, k + sec.grade, day, due);
      if (hw) classmates(hw, sec.studentIds);
    });
  }
  return { homework, submissions };
}
