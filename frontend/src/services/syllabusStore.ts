/**
 * Syllabus progress: the one set of numbers behind the Syllabus pages, class
 * overviews, the teacher profile and reports. Imports only the academic store.
 */
import { actualPercent, expectedPercent, syllabusState } from "@/lib/academics/syllabus";
import { currentSchoolId } from "@/lib/tenancy/context";
import { stampTenant } from "@/lib/tenancy/guard";
import { academicData, academicsToday, activeClasses, operationalSections, SEED_YEAR_ID, shortOf, touchAcademics } from "@/services/academicsStore";
import type { AcademicYearData, ProgressStatus, SyllabusChapter, SyllabusProgress, SyllabusState } from "@/types/academics";

/** The demo's history is written once per store, the first time anyone looks. */
const seeded = new WeakSet<AcademicYearData>();

const hash = (text: string) => [...text].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
const dayBefore = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

export function chaptersOf(classId: string, subjectId: string, yearId?: string): SyllabusChapter[] {
  return academicData(yearId)
    .chapters.filter((c) => c.classId === classId && c.subjectId === subjectId && c.status === "active")
    .sort((a, b) => a.unitNo - b.unitNo || a.order - b.order);
}

function seedProgress(data: AcademicYearData, yearId: string) {
  if (seeded.has(data)) return;
  seeded.add(data);
  if (yearId !== SEED_YEAR_ID || data.progress.length) return;
  const today = academicsToday();
  const rows: SyllabusProgress[] = [];
  for (const section of operationalSections()) {
    const subjects = new Set(data.chapters.filter((c) => c.classId === section.classId).map((c) => c.subjectId));
    for (const subjectId of subjects) {
      const chapters = chaptersOf(section.classId, subjectId, yearId);
      const h = hash(`${section.id}|${subjectId}`);
      // Class 9 Mathematics is the one running late; everything else is on or near plan.
      const offset = section.classId === "c9" && subjectId === "math" ? -(18 + (h % 5)) : (h % 9) - 3;
      const target = Math.min(100, Math.max(0, expectedPercent(chapters, today) + offset));
      const total = chapters.reduce((n, c) => n + (c.weightagePercent || 1), 0);
      let covered = 0;
      let i = 0;
      const add = (c: SyllabusChapter, status: ProgressStatus, daysAgo: number) => {
        const date = dayBefore(today, daysAgo);
        rows.push({
          id: `prg-${section.id}-${c.id}`,
          sectionId: section.id,
          subjectId,
          chapterId: c.id,
          status,
          startedOn: dayBefore(date, 12),
          completedOn: status === "completed" ? date : undefined,
          periodsUsed: status === "completed" ? c.periodsPlanned : Math.ceil(c.periodsPlanned / 2),
          updatedBy: "",
          updatedAt: `${date}T15:00:00`,
        });
      };
      for (; i < chapters.length; i++) {
        const share = ((chapters[i].weightagePercent || 1) / total) * 100;
        if (covered + share / 2 > target) break;
        covered += share;
        add(chapters[i], "completed", 2 + (h % 7) + (chapters.length - i) * 6);
      }
      // The next chapter has been opened when half of it brings us closer to the target.
      const next = chapters[i];
      if (next && target - covered >= ((next.weightagePercent || 1) / total) * 25) add(next, "in-progress", 1 + (h % 5));
    }
  }
  stampTenant(rows, currentSchoolId());
  data.progress = rows;
}

export function progressData(yearId?: string): AcademicYearData {
  const data = academicData(yearId);
  seedProgress(data, yearId ?? SEED_YEAR_ID);
  return data;
}

export interface SectionSyllabus {
  sectionId: string;
  subjectId: string;
  chapters: SyllabusChapter[];
  done: number;
  total: number;
  actual: number;
  expected: number;
  state: SyllabusState;
  lastUpdated: string | null;
  rows: Map<string, SyllabusProgress>;
}

/** One section's position in one subject; null when no chapters are planned. */
export function sectionSyllabus(sectionId: string, subjectId: string, yearId?: string): SectionSyllabus | null {
  const data = progressData(yearId);
  const section = data.sections.find((s) => s.id === sectionId);
  if (!section) return null;
  const chapters = chaptersOf(section.classId, subjectId, yearId);
  if (!chapters.length) return null;
  const rows = new Map(data.progress.filter((p) => p.sectionId === sectionId && p.subjectId === subjectId).map((p) => [p.chapterId, p]));
  const status = (id: string) => rows.get(id)?.status ?? "not-started";
  const actual = Math.round(actualPercent(chapters, status));
  const expected = Math.round(expectedPercent(chapters, academicsToday()));
  const updates = [...rows.values()].map((p) => p.updatedAt).sort();
  return {
    sectionId,
    subjectId,
    chapters,
    done: chapters.filter((c) => status(c.id) === "completed").length,
    total: chapters.length,
    actual,
    expected,
    state: syllabusState(actual, expected),
    lastUpdated: updates[updates.length - 1] ?? null,
    rows,
  };
}

export function writeProgress(sectionId: string, subjectId: string, chapterId: string, status: ProgressStatus, by: string, note?: string) {
  const data = progressData();
  const today = academicsToday();
  const existing = data.progress.find((p) => p.sectionId === sectionId && p.chapterId === chapterId);
  const chapter = data.chapters.find((c) => c.id === chapterId);
  const next: SyllabusProgress = {
    ...(existing ?? { id: `prg-${sectionId}-${chapterId}`, sectionId, subjectId, chapterId }),
    status,
    startedOn: status === "not-started" ? undefined : (existing?.startedOn ?? today),
    completedOn: status === "completed" ? (existing?.completedOn ?? today) : undefined,
    periodsUsed: status === "completed" ? (existing?.status === "completed" ? existing.periodsUsed : chapter?.periodsPlanned) : existing?.periodsUsed,
    note: note ?? existing?.note,
    updatedBy: by,
    updatedAt: `${today}T${new Date().toTimeString().slice(0, 8)}`,
  };
  stampTenant([next], currentSchoolId());
  if (existing) data.progress[data.progress.indexOf(existing)] = next;
  else data.progress.push(next);
  touchAcademics();
}

/** Every operational section and subject that has chapters. */
export function allSyllabus(yearId?: string): SectionSyllabus[] {
  const data = progressData(yearId);
  const classes = new Set(activeClasses().map((c) => c.id));
  return operationalSections()
    .filter((s) => classes.has(s.classId))
    .flatMap((s) =>
      [...new Set(data.chapters.filter((c) => c.classId === s.classId && c.status === "active").map((c) => c.subjectId))].flatMap((subjectId) => {
        const row = sectionSyllabus(s.id, subjectId, yearId);
        return row ? [row] : [];
      }),
    );
}

export const behindSections = () =>
  allSyllabus()
    .filter((r) => r.state === "behind")
    .map((r) => {
      const section = academicData().sections.find((s) => s.id === r.sectionId)!;
      return { ...r, classId: section.classId, short: shortOf(section) };
    });
