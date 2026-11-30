/** Display maps and small helpers shared by the exam pages. */
import { formatDate, formatDateRange, formatDateTime } from "@/lib/format";
import { BookOpenCheck, CalendarDays, FileText, PenLine, ShieldCheck, Trophy, Users, type LucideIcon } from "lucide-react";

import type { StepDef } from "@/components/ui/Stepper";
import type { ExamChipTone, GradeChipTone } from "@/components/ui/StatusChip";
import type { ExamStatus, GradeBand, LifecycleStage, PaperStatus, ReportTemplate, StageId, SubjectRefLite } from "@/types/exam";
import type { LessonView, Slot } from "@/types/timetable";

export const EXAM_STATUS: Record<ExamStatus, { label: string; tone: ExamChipTone }> = {
  draft: { label: "Draft", tone: "exam-draft" },
  planned: { label: "Planned", tone: "exam-draft" },
  "in-preparation": { label: "In Preparation", tone: "exam-pending-review" },
  "in-progress": { label: "In Progress", tone: "exam-in-progress" },
  marking: { label: "Marking", tone: "exam-in-progress" },
  "results-published": { label: "Results Published", tone: "exam-published" },
  archived: { label: "Archived", tone: "exam-locked" },
};

export const PAPER_STATUS: Record<PaperStatus, { label: string; tone: ExamChipTone }> = {
  "not-started": { label: "Not Started", tone: "exam-draft" },
  drafting: { label: "Drafting", tone: "exam-in-progress" },
  submitted: { label: "In Review", tone: "exam-pending-review" },
  redo: { label: "Redo Requested", tone: "exam-redo" },
  approved: { label: "Approved", tone: "exam-approved" },
};

export const STAGE_ICON: Record<StageId, LucideIcon> = {
  setup: CalendarDays,
  papers: FileText,
  routine: CalendarDays,
  seating: Users,
  conduct: BookOpenCheck,
  marks: PenLine,
  verification: ShieldCheck,
  results: Trophy,
};

/** Lifecycle stages → Stepper "lifecycle" steps. */
export const stageSteps = (stages: LifecycleStage[]): StepDef[] => stages.map((s) => ({ id: s.id, label: s.label, icon: STAGE_ICON[s.id], meta: s.count, status: s.status }));

export const STAGE_ACTION: Partial<Record<StageId, string>> = {
  setup: "Finish setup",
  papers: "Review papers",
  routine: "Open routine",
  seating: "Assign invigilators",
  conduct: "Open routine",
  marks: "Check marks",
  verification: "Approve marks",
  results: "Publish results",
};

/** Grade name → chip tone (letter and descriptive schemes). */
export function gradeTone(grade: string, bands?: GradeBand[]): GradeChipTone {
  const band = bands?.find((b) => b.grade === grade);
  if (band) return band.tone;
  const map: Record<string, GradeChipTone> = { "A+": "grade-a-plus", A: "grade-a", "B+": "grade-b-plus", B: "grade-b", "C+": "grade-c-plus", C: "grade-c", D: "grade-d", NG: "grade-ng" };
  return map[grade] ?? "grade-ng";
}

/** "8–18 Dec", "28 Nov – 4 Dec", with the year when asked. */
export const formatRange = (from: string, to: string, withYear = false) => formatDateRange(from, to, { withYear });

/** "28 Nov" */
export const formatDay = (iso: string) => formatDate(iso, { style: "dayMonth" });
export const weekdayName = (iso: string) => formatDate(iso, { style: "weekday" });
/** "Mon, 8 Dec" */
export const formatWeekday = (iso: string) => formatDate(iso, { style: "weekdayDay" });
/** "24 Nov, 4:30 PM" (exam-calendar timestamps). */
export const formatStamp = (iso: string) => formatDateTime(iso, { style: "dayMonth" });

/** Minutes as "3h", "1h 30m" or "45m". */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}

/** Reads "3h", "1.5h", "1h 30m", "90m" or plain minutes ("90"); null when it isn't a duration. */
export function parseDuration(text: string): number | null {
  const match = /^\s*(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+)\s*m?)?\s*$/i.exec(text);
  if (!match || (!match[1] && !match[2])) return null;
  return Math.round(Number(match[1] ?? 0) * 60 + Number(match[2] ?? 0));
}

/** "Classes 1–10" / "Classes 6, 8" from class ids. */
export function classesLabel(classIds: string[]): string {
  const grades = classIds.map((c) => Number(c.slice(1))).sort((a, b) => a - b);
  if (!grades.length) return "No classes";
  const contiguous = grades.every((g, i) => i === 0 || g === grades[i - 1] + 1);
  if (grades.length === 1) return `Class ${grades[0]}`;
  return contiguous ? `Classes ${grades[0]}–${grades[grades.length - 1]}` : `Classes ${grades.join(", ")}`;
}

export const countdown = (days: number | null) => (days === null ? null : days === 0 ? "starts today" : days === 1 ? "starts tomorrow" : `starts in ${days} days`);

/** An exam paper (or test) shown as a timetable lesson block. */
export function asLesson(input: { id: string; subject: SubjectRefLite; rowKey: string; colKey: string; label: string }): LessonView {
  return {
    id: input.id,
    versionId: "exam",
    classId: input.colKey,
    sectionId: input.colKey,
    day: 0,
    slotId: input.colKey,
    subjectId: input.subject.id,
    teacherId: null,
    roomId: null,
    subject: { ...input.subject, department: "", periodsPerWeek: 0 },
    teacher: null,
    room: null,
    section: { id: input.colKey, classId: input.colKey, className: input.label, section: "", short: input.label, grade: 0 },
  };
}

/** Classes / dates as TimetableGrid columns. */
export const asColumn = (id: string, name: string, order: number): Slot => ({ id, name, start: "", end: "", type: "class", order });

/** Colours of the shares of the final result, in order: First, Second, Final, Class Tests. */
const WEIGHT_STYLES = [
  { color: "hsl(var(--color-primary))", dot: "bg-primary", soft: "bg-primary-soft" },
  { color: "hsl(var(--color-info))", dot: "bg-info", soft: "bg-info-soft" },
  { color: "hsl(var(--color-violet))", dot: "bg-accent-violet", soft: "bg-accent-violet-soft" },
  { color: "hsl(var(--color-orange))", dot: "bg-accent-orange", soft: "bg-accent-orange-soft" },
] as const;
export const weightStyle = (i: number) => WEIGHT_STYLES[i % WEIGHT_STYLES.length];

/** Report card templates, in picker order. */
export const REPORT_TEMPLATES: { id: ReportTemplate; label: string }[] = [
  { id: "classic", label: "Classic" },
  { id: "modern", label: "Modern" },
  { id: "minimal", label: "Minimal" },
];
