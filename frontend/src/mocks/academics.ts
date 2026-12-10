/**
 * Seeded academic master data. The Teacher, Student, Timetable and Exam seeds
 * derive their classes, sections and subjects from here, so every module starts
 * from the same structure. Pure: it depends only on the school's seed profile.
 */
import { levelGroupOf, levelOfClassId, classIdFor, classNameFor } from "@/lib/academics/levels";
import { passMarks } from "@/lib/academics/templates";
import { hashSeed } from "@/lib/exams/random";
import { stampTenant } from "@/lib/tenancy/guard";
import { seedProfile } from "@/mocks/schools";
import type {
  AcademicClass,
  AcademicYearData,
  CurriculumEntry,
  House,
  HouseColor,
  OptionalGroup,
  Section,
  Stream,
  Subject,
  SubjectType,
  SyllabusChapter,
} from "@/types/academics";

/* ── Subjects ─────────────────────────────────────────────────────────── */

const subject = (id: string, code: string, name: string, shortName: string, nameNe: string, departmentId: string, colorIndex: number, practical = true, type: SubjectType = "compulsory", linkedFeeCategoryId: string | null = null): Subject =>
  ({ id, code, name, shortName, nameNe, type, components: { theory: true, practical }, colorIndex, departmentId, linkedFeeCategoryId, status: "active" });

const BASE_SUBJECTS: Subject[] = [
  subject("math", "MATH", "Mathematics", "Math", "गणित", "mathematics", 1, false),
  subject("science", "SCI", "Science", "Science", "विज्ञान", "science", 2),
  subject("english", "ENG", "English", "English", "अंग्रेजी", "english", 3),
  subject("nepali", "NEP", "Nepali", "Nepali", "नेपाली", "nepali", 4),
  subject("social", "SOC", "Social Studies", "Social", "सामाजिक अध्ययन", "social", 5),
  subject("computer", "COMP", "Computer", "Computer", "कम्प्युटर", "computer", 6, true, "compulsory", "computer"),
  subject("hpe", "HPE", "Health & PE", "Health & PE", "स्वास्थ्य तथा शारीरिक शिक्षा", "others", 7, true, "non-graded"),
  subject("optmath", "OPTM", "Optional Math", "Opt. Math", "ऐच्छिक गणित", "mathematics", 9, false, "optional"),
  subject("moral", "MOR", "Moral Education & Arts", "Moral & Arts", "नैतिक शिक्षा तथा कला", "others", 8, true, "non-graded"),
];

const STREAM_SUBJECTS: Subject[] = [
  subject("physics", "PHY", "Physics", "Physics", "भौतिक विज्ञान", "science", 2),
  subject("chemistry", "CHEM", "Chemistry", "Chemistry", "रसायन विज्ञान", "science", 8),
  subject("biology", "BIO", "Biology", "Biology", "जीव विज्ञान", "science", 10),
  subject("accounting", "ACC", "Accounting", "Accounting", "लेखा", "others", 4),
  subject("economics", "ECO", "Economics", "Economics", "अर्थशास्त्र", "social", 5),
  subject("business", "BUS", "Business Studies", "Business", "व्यवसाय अध्ययन", "others", 6),
];

/** The subjects every Class 1–10 section is assigned a teacher for, in matrix order. */
export const CORE_SUBJECT_IDS = ["math", "science", "english", "nepali", "social", "computer", "hpe"] as const;
const CORE_PERIODS: Record<string, number> = { math: 6, science: 6, english: 6, nepali: 5, social: 5, computer: 4, hpe: 4 };

/* ── Structure ────────────────────────────────────────────────────────── */

interface Shape {
  levels: number[];
  streams: boolean;
}

function shape(): Shape {
  const school = seedProfile();
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (school.pinned) return { levels: range(-2, 10), streams: false };
  if (school.empty) return { levels: range(1, 10), streams: false };
  if (school.tag === "h") return { levels: range(1, 12), streams: true };
  return { levels: range(1, 8), streams: false };
}

export const OPTIONAL_GROUP_CLASSES = [9, 10];
export const optionalGroupId = (classId: string) => `grp-${classId}-opt2`;

/** Marks of a subject in a class (matches the existing exam setups). */
export function marksFor(level: number, subjectId: string): { theoryFM: number; practicalFM: number } {
  if (subjectId === "hpe" || subjectId === "moral") return { theoryFM: 0, practicalFM: 0 };
  if (level <= 3) return { theoryFM: 50, practicalFM: 0 };
  if (subjectId === "math" || subjectId === "optmath") return { theoryFM: 100, practicalFM: 0 };
  if (subjectId === "computer") return { theoryFM: 50, practicalFM: 50 };
  return { theoryFM: 75, practicalFM: 25 };
}

export function curriculumEntry(classId: string, subjectId: string, periodsPerWeek: number, order: number, extra: Partial<CurriculumEntry> = {}): CurriculumEntry {
  const level = levelOfClassId(classId);
  const { theoryFM, practicalFM } = marksFor(level, subjectId);
  const streamId = extra.streamId ?? null;
  return {
    id: `cur-${classId}-${streamId ?? "all"}-${subjectId}`,
    classId,
    streamId,
    subjectId,
    required: true,
    optionalGroupId: null,
    periodsPerWeek,
    theoryFM,
    practicalFM,
    theoryPM: theoryFM ? passMarks(theoryFM) : 0,
    practicalPM: practicalFM ? passMarks(practicalFM) : 0,
    examDurationMinutes: level <= 3 ? 90 : 180,
    order,
    ...extra,
  };
}

/* ── Syllabus ─────────────────────────────────────────────────────────── */

/** Unit → [share of marks, chapter titles]. The units are the exam blueprint. */
type Units = [string, number, string[]][];

const SYLLABUS: Record<string, Units> = {
  math: [["Algebra", 28, ["Factorisation", "Linear equations", "Quadratic equations"]], ["Geometry", 24, ["Triangles and quadrilaterals", "Circle theorems", "Mensuration"]], ["Statistics", 16, ["Data and graphs", "Mean, median and mode"]], ["Trigonometry", 20, ["Trigonometric ratios", "Heights and distances"]], ["Probability", 12, ["Simple probability", "Combined events"]]],
  optmath: [["Algebra", 36, ["Functions", "Polynomials", "Sequence and series"]], ["Coordinate geometry", 24, ["Straight lines", "Circle"]], ["Trigonometry", 24, ["Compound angles", "Trigonometric equations"]], ["Vectors", 16, ["Vector operations", "Transformations"]]],
  science: [["Physics", 30, ["Force and motion", "Heat and light", "Electricity"]], ["Chemistry", 30, ["Elements and compounds", "Chemical reactions", "Acids and bases"]], ["Biology", 25, ["Cells and tissues", "Life processes", "Heredity"]], ["Environment", 15, ["Ecosystem", "Natural resources"]]],
  english: [["Reading", 30, ["Comprehension passages", "Notices and messages", "Poetry reading"]], ["Writing", 30, ["Letters", "Essays", "Stories"]], ["Grammar", 25, ["Tenses", "Voice and narration"]], ["Literature", 15, ["Short stories", "Poems"]]],
  nepali: [["पठन", 30, ["गद्य पठन", "पद्य पठन", "अनुच्छेद बोध"]], ["लेखन", 30, ["चिठी लेखन", "निबन्ध लेखन", "सारांश"]], ["व्याकरण", 25, ["पदवर्ग", "काल र पक्ष"]], ["साहित्य", 15, ["कथा", "कविता"]]],
  social: [["History", 25, ["Ancient Nepal", "Modern Nepal"]], ["Geography", 25, ["Land and climate", "Map work"]], ["Civics", 25, ["Constitution", "Rights and duties"]], ["Economics", 25, ["Work and income", "Development"]]],
  computer: [["Fundamentals", 25, ["Computer system", "Operating system"]], ["Programming", 35, ["Program logic", "Variables and loops", "Functions"]], ["Networks", 20, ["Networking basics", "Internet safety"]], ["Office Tools", 20, ["Word processing", "Spreadsheets"]]],
};

export const unitKeyOf = (subjectId: string, unit: string) =>
  `${subjectId}-${unit.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || hashSeed(unit).toString(36)}`;

/** Chapters are planned from April to February of the year starting in `startYear`. */
export function seedChapters(classId: string, subjectId: string, periodsPerWeek: number, startYear: number): SyllabusChapter[] {
  const units = SYLLABUS[subjectId];
  if (!units) return [];
  const flat = units.flatMap(([unit, share, titles], u) =>
    titles.map((title, i) => ({ unit, unitNo: u + 1, title, weight: Math.floor(share / titles.length) + (i < share % titles.length ? 1 : 0) })),
  );
  let before = 0;
  return flat.map((c, i) => {
    const middle = before + c.weight / 2;
    before += c.weight;
    // 11 teaching months: April (month 4) to February.
    const month = 4 + Math.min(10, Math.floor((middle / 100) * 11));
    const calendarMonth = ((month - 1) % 12) + 1;
    return {
      id: `ch-${classId}-${subjectId}-${i + 1}`,
      classId,
      subjectId,
      unitNo: c.unitNo,
      unit: c.unit,
      unitKey: unitKeyOf(subjectId, c.unit),
      number: i + 1,
      title: c.title,
      topics: ["Key ideas", "Worked examples", "Practice"],
      periodsPlanned: Math.max(2, Math.round((periodsPerWeek * 30 * c.weight) / 100)),
      term: month <= 7 ? 0 : month <= 11 ? 1 : 2,
      targetMonth: `${month > 12 ? startYear + 1 : startYear}-${String(calendarMonth).padStart(2, "0")}`,
      weightagePercent: c.weight,
      status: "active",
      order: i + 1,
    };
  });
}

/* ── Houses ───────────────────────────────────────────────────────────── */

const HOUSES: [string, HouseColor, string][] = [
  ["Everest", "series-1", "Aim higher"],
  ["Annapurna", "series-2", "Grow together"],
  ["Makalu", "series-3", "Stand firm"],
  ["Kanchenjunga", "series-4", "Shine bright"],
];

/* ── Seed ─────────────────────────────────────────────────────────────── */

const seeds = new Map<string, AcademicYearData>();

/** The school's structure as it starts (without choices, progress or points). */
export function academicSeed(): AcademicYearData {
  const school = seedProfile();
  const cached = seeds.get(school.schoolId);
  if (cached) return cached;
  const { levels, streams: hasStreams } = shape();

  const classes: AcademicClass[] = levels.map((level, i) => ({
    id: classIdFor(level),
    name: classNameFor(level),
    level,
    levelGroup: levelGroupOf(level),
    hasStreams: hasStreams && level >= 11,
    // Pre-primary and the new 11–12 classes have no students on the daily registers yet.
    dailyOps: level >= 1 && level <= 10,
    status: "active",
    order: i + 1,
  }));

  const streams: Stream[] = classes
    .filter((c) => c.hasStreams)
    .flatMap((c) => [
      { id: `str-${c.id}-sci`, classId: c.id, name: "Science", code: "SCI" },
      { id: `str-${c.id}-mgt`, classId: c.id, name: "Management", code: "MGT" },
    ]);

  const capacity = school.students > 0 && school.students / (levels.length * school.sectionLetters.length) < 30 ? 30 : 45;
  const sections: Section[] = classes.flatMap((c) => {
    const letters = c.level < 1 ? ["A", "B"] : c.hasStreams ? ["A", "B"] : school.sectionLetters;
    return letters.map((name, i) => ({
      id: `${c.id}-${name}`,
      classId: c.id,
      streamId: c.hasStreams ? streams.filter((s) => s.classId === c.id)[i].id : null,
      name,
      capacity: c.level < 1 ? 25 : c.hasStreams ? 40 : capacity,
      roomId: c.dailyOps ? `room-${c.id}-${name}` : null,
      shift: c.level <= 5 ? ("morning" as const) : ("day" as const),
      status: "active" as const,
      order: i + 1,
    }));
  });

  const groups: OptionalGroup[] = classes
    .filter((c) => OPTIONAL_GROUP_CLASSES.includes(c.level))
    .map((c) => ({
      id: optionalGroupId(c.id),
      classId: c.id,
      streamId: null,
      name: "Optional II",
      chooseCount: 1,
      subjectIds: ["computer", "optmath"],
      primarySubjectId: "computer",
      capacityPerSubject: 90,
      allocationRule: "student-choice",
      choiceWindow: null,
      locked: c.level === 10,
    }));

  const curriculum: CurriculumEntry[] = classes.flatMap((c) => {
    if (c.level < 1) {
      return (["english", "nepali", "math", "moral", "hpe"] as const).map((s, i) => curriculumEntry(c.id, s, s === "moral" || s === "hpe" ? 4 : 6, i + 1));
    }
    if (c.hasStreams) {
      return streams
        .filter((s) => s.classId === c.id)
        .flatMap((s) => {
          const list: [string, number, number][] =
            s.name === "Science"
              ? [["english", 5, 4], ["nepali", 4, 3], ["math", 7, 5], ["physics", 7, 5], ["chemistry", 7, 5], ["biology", 6, 5]]
              : [["english", 5, 4], ["nepali", 4, 3], ["social", 4, 4], ["accounting", 8, 5], ["economics", 7, 5], ["business", 7, 5]];
          return list.map(([id, periods, creditHours], i) => curriculumEntry(c.id, id, periods, i + 1, { streamId: s.id, creditHours, theoryFM: 75, practicalFM: 25, theoryPM: 27, practicalPM: 9 }));
        });
    }
    const groupId = OPTIONAL_GROUP_CLASSES.includes(c.level) ? optionalGroupId(c.id) : null;
    const entries = CORE_SUBJECT_IDS.map((s, i) => curriculumEntry(c.id, s, CORE_PERIODS[s], i + 1, s === "computer" && groupId ? { required: false, optionalGroupId: groupId } : {}));
    if (groupId) entries.push(curriculumEntry(c.id, "optmath", CORE_PERIODS.computer, entries.length + 1, { required: false, optionalGroupId: groupId }));
    return entries;
  });

  const used = new Set(curriculum.map((e) => e.subjectId));
  const subjects = [...BASE_SUBJECTS, ...STREAM_SUBJECTS.filter((s) => used.has(s.id))].map((s) => ({ ...s }));

  const startYear = 2025;
  const chapters = school.empty
    ? []
    : curriculum.filter((e) => levelOfClassId(e.classId) >= 6 && levelOfClassId(e.classId) <= 10).flatMap((e) => seedChapters(e.classId, e.subjectId, e.periodsPerWeek, startYear));

  // Everest runs without houses.
  const houses: House[] =
    school.empty || school.tag === "e"
      ? []
      : HOUSES.map(([name, colorToken, motto]) => ({ id: `house-${name.toLowerCase()}`, name, colorToken, motto, houseMasterIds: [], captainIds: [], viceCaptainIds: [] }));

  const data: AcademicYearData = { classes, streams, sections, subjects, curriculum, groups, choices: [], chapters, progress: [], houses, members: [], points: [] };
  for (const rows of Object.values(data)) stampTenant<object>(rows, school.schoolId);
  seeds.set(school.schoolId, data);
  return data;
}

/**
 * The optional subject a seeded student already studies. Students admitted
 * later have no choice until one is recorded.
 */
export function seededChoice(studentId: string, subjectIds: string[]): string | null {
  if (!/^(ros-|stu-[a-z]*\d{4}$)/.test(studentId)) return null;
  return hashSeed(`choice:${studentId}`) % 100 < 62 ? subjectIds[0] : subjectIds[1] ?? subjectIds[0];
}
