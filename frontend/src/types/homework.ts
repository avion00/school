/**
 * Homework and assignments: what a teacher sets for a class, and each
 * student's submission. Shared by the student app now and the teacher side later.
 */

export type SubmissionType = "photo" | "file" | "text" | "none";
export type HomeworkStatus = "published" | "closed";
export type SubmissionStatus = "not-submitted" | "submitted" | "late" | "checked" | "returned";

export interface HomeworkFile {
  id: string;
  name: string;
  /** "image/jpeg", "application/pdf", … */
  type: string;
  size: number;
  /** A data: or blob: URL in the mock storage; a signed URL from the server later. */
  url: string | null;
}

export interface Homework {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  classId: string;
  sectionIds: string[];
  subjectId: string;
  teacherId: string | null;
  title: string;
  instructions: string;
  attachments: HomeworkFile[];
  chapterId: string | null;
  /** ISO timestamps. */
  assignedAt: string;
  dueAt: string;
  submissionType: SubmissionType;
  maxMarks: number | null;
  allowLate: boolean;
  /** Late work is taken until this time (ISO); null = until the teacher closes it. */
  lateUntil: string | null;
  status: HomeworkStatus;
}

export interface Submission {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  homeworkId: string;
  studentId: string;
  status: SubmissionStatus;
  text: string | null;
  /** What was handed in. For photo homework these are the pages, in order. */
  files: HomeworkFile[];
  /** The student's optional note to the teacher. */
  note?: string | null;
  /** The teacher's marked-up copies of the pages (ticks, corrections), same order as `files`. */
  annotatedPages?: HomeworkFile[];
  submittedAt: string | null;
  marks: number | null;
  feedback: string | null;
  checkedAt: string | null;
  checkedBy: string | null;
  /** Times it was sent (resubmissions included). */
  attempts: number;
}

/** What a student sends. `clientId` makes a repeated send (offline retry, double tap) count once. */
export interface SubmitInput {
  clientId: string;
  text?: string | null;
  files?: HomeworkFile[];
  note?: string | null;
}

/* ── Views ────────────────────────────────────────────────────────────── */

/** Where a homework stands for one student, worked out from the dates and the submission. */
export type HomeworkState =
  | "to-do"
  | "due-today"
  | "overdue"
  /** Past due, late work still taken. */
  | "late-open"
  /** Past due and past the late window. */
  | "closed"
  | "submitted"
  | "late"
  | "checked"
  | "returned";

export interface MyHomework {
  homework: Homework;
  submission: Submission | null;
  state: HomeworkState;
  subject: { id: string; name: string; short: string; colorIndex: number };
  teacher: { id: string; name: string; photoUrl: string | null } | null;
  chapter: { id: string; title: string; number: number } | null;
  /** May send (or send again) now. */
  canSubmit: boolean;
  /** May take it back (before the due time, not yet checked). */
  canUnsubmit: boolean;
  /** The class's average mark, shown only once the student's own work is checked. */
  classAverage: number | null;
}

export interface HomeworkSummary {
  toDo: number;
  dueToday: number;
  overdue: number;
}

/** One student's homework record (admin Student Profile). */
export interface StudentHomeworkStats {
  assigned: number;
  submitted: number;
  late: number;
  checked: number;
  missing: number;
  /** % of homework that was due and was handed in (late included). */
  submittedPct: number;
  latePct: number;
  /** Average mark (%) of checked work with marks. */
  avgMarkPct: number | null;
}
