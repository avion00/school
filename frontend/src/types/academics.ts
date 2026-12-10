/**
 * Academic master data: classes, sections, subjects, curriculum, optional
 * subject choices, syllabus and houses. Every record belongs to a school and
 * (through the store it lives in) to an academic year.
 */

export type LevelGroup = "pre-primary" | "basic-lower" | "basic-upper" | "secondary" | "higher-secondary";
export type RecordStatus = "active" | "archived";
export type ShiftId = "morning" | "day";

interface Owned {
  schoolId?: string;
}

export interface AcademicClass extends Owned {
  id: string;
  /** "Class 8", "Nursery" */
  name: string;
  /** Nursery −2, LKG −1, UKG 0, then the class number. Used for order and promotion. */
  level: number;
  levelGroup: LevelGroup;
  hasStreams: boolean;
  /** Takes daily attendance, a timetable and exams. */
  dailyOps: boolean;
  status: RecordStatus;
  order: number;
}

export interface Stream extends Owned {
  id: string;
  classId: string;
  name: string;
  code: string;
}

export interface Section extends Owned {
  id: string;
  classId: string;
  streamId: string | null;
  name: string;
  capacity: number;
  roomId: string | null;
  shift: ShiftId;
  status: RecordStatus;
  order: number;
}

export type SubjectType = "compulsory" | "optional" | "extra-curricular" | "non-graded";

export interface Subject extends Owned {
  id: string;
  code: string;
  name: string;
  /** Everyday name used in grids ("Math"). */
  shortName: string;
  nameNe?: string;
  type: SubjectType;
  components: { theory: boolean; practical: boolean };
  colorIndex: number;
  departmentId: string | null;
  creditHoursDefault?: number;
  linkedFeeCategoryId?: string | null;
  status: RecordStatus;
}

export interface CurriculumEntry extends Owned {
  id: string;
  classId: string;
  streamId: string | null;
  subjectId: string;
  required: boolean;
  optionalGroupId: string | null;
  periodsPerWeek: number;
  theoryFM: number;
  practicalFM: number;
  theoryPM: number;
  practicalPM: number;
  creditHours?: number;
  examDurationMinutes?: number;
  order: number;
}

export type AllocationRule = "student-choice" | "merit" | "first-come";

export interface OptionalGroup extends Owned {
  id: string;
  classId: string;
  streamId: string | null;
  name: string;
  chooseCount: number;
  subjectIds: string[];
  /** The subject whose timetable periods carry the parallel block. */
  primarySubjectId: string;
  capacityPerSubject: number | null;
  allocationRule: AllocationRule;
  choiceWindow: { opensAt: string; closesAt: string } | null;
  locked: boolean;
}

export type ChoiceStatus = "requested" | "allocated" | "waitlisted" | "changed";

export interface StudentSubjectChoice extends Owned {
  id: string;
  studentId: string;
  groupId: string;
  subjectId: string;
  preferenceRank?: number;
  status: ChoiceStatus;
  allocatedAt: string | null;
  locked: boolean;
}

export interface SyllabusChapter extends Owned {
  id: string;
  classId: string;
  subjectId: string;
  unitNo: number;
  /** Unit name ("Algebra"); exam blueprints are built per unit. */
  unit: string;
  unitKey: string;
  number: number;
  title: string;
  topics: string[];
  periodsPlanned: number;
  /** 0-based term index. */
  term: number;
  /** "2025-07" */
  targetMonth: string;
  weightagePercent: number;
  status: "active" | "removed";
  order: number;
}

export type ProgressStatus = "not-started" | "in-progress" | "completed";

export interface SyllabusProgress extends Owned {
  id: string;
  sectionId: string;
  subjectId: string;
  chapterId: string;
  status: ProgressStatus;
  startedOn?: string;
  completedOn?: string;
  periodsUsed?: number;
  note?: string;
  updatedBy: string;
  updatedAt: string;
}

export type HouseColor = "series-1" | "series-2" | "series-3" | "series-4" | "series-5";

export interface House extends Owned {
  id: string;
  name: string;
  colorToken: HouseColor;
  motto?: string;
  houseMasterIds: string[];
  captainIds: string[];
  viceCaptainIds: string[];
}

export interface HouseMembership extends Owned {
  studentId: string;
  houseId: string;
  assignedBy: "auto" | "manual";
}

export interface HousePointEntry extends Owned {
  id: string;
  houseId: string;
  points: number;
  reason: string;
  eventId: string | null;
  awardedBy: string;
  date: string;
}

/** Everything one academic year holds. */
export interface AcademicYearData {
  classes: AcademicClass[];
  streams: Stream[];
  sections: Section[];
  subjects: Subject[];
  curriculum: CurriculumEntry[];
  groups: OptionalGroup[];
  choices: StudentSubjectChoice[];
  chapters: SyllabusChapter[];
  progress: SyllabusProgress[];
  houses: House[];
  members: HouseMembership[];
  points: HousePointEntry[];
}

/* ── Engine results ───────────────────────────────────────────────────── */

export type IssueGroup = "Teachers" | "Curriculum" | "Rooms" | "Capacity" | "Optional subjects" | "Syllabus";
export type IssueSeverity = "error" | "warning";

export interface AcademicIssue {
  id: string;
  group: IssueGroup;
  severity: IssueSeverity;
  text: string;
  /** Where to fix it. */
  to: string;
  classId?: string;
  sectionId?: string;
}

export interface Impact {
  blocked: boolean;
  /** Plain-language consequences (or the reasons it is blocked). */
  lines: string[];
}

export type SyllabusState = "behind" | "on-track" | "ahead";
