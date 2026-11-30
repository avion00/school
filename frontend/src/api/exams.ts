/**
 * Exams (backend): the teacher portal's schedule and marks-entry pages. The
 * staff Examinations module uses the mock exam store (services/examService).
 *
 * The backend splits an exam (term, type, status, lock/publish) from its papers
 * (`exam-subjects`: one subject for one class). The schedule pages list papers,
 * each carrying its exam's details.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { del, get, getAll, post, type Schemas } from "./http";
import type {
  Exam, ExamRoom, ExamSchedule, ExamStatus, ExamType, GradeBand, GradeScale,
  MarksRow, MarksSheet, ScheduleClash,
} from "./types/exams";

type ApiExam = Schemas["Exam"];
type ApiPaper = Schemas["ExamSubject"];
type ApiScale = Schemas["GradeScale"];
type ApiBand = Schemas["GradeBand"];

export const TYPE_LABEL: Record<string, ExamType> = {
  class_test: "Class Test", unit_test: "Unit Test", mid_term: "Mid Term", final_term: "Final Term",
  practical: "Practical Exam", board: "Board Exam", mock: "Mock Test",
};

const num = (v: string | number | null | undefined): number => (v === null || v === undefined || v === "" ? 0 : Number(v));
const optNum = (v: string | number | null | undefined): number | null => (v === null || v === undefined || v === "" ? null : Number(v));
const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : "");

function minutesBetween(start: string, end: string): number {
  if (!start || !end) return 0;
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  return eh * 60 + em - (sh * 60 + sm);
}

export function mapExam(e: ApiExam): Exam {
  const status: ExamStatus = e.is_published ? "published" : ((e.status ?? "draft") as ExamStatus);
  return {
    id: e.id, code: e.code, name: e.name, term: e.term ?? "", examType: TYPE_LABEL[e.exam_type ?? "final_term"] ?? "Final Term",
    status, academicYear: e.academic_year_name, academicYearId: e.academic_year,
    gradeScaleId: e.grade_scale ?? null, startDate: e.start_date ?? null, endDate: e.end_date ?? null,
    instructions: e.instructions ?? "", isLocked: e.is_locked, isPublished: e.is_published,
    publishedAt: e.published_at ?? null,
  };
}

export function mapPaper(p: ApiPaper, exam: Exam | undefined, rooms: Map<string, Schemas["ExamRoom"]>): ExamSchedule {
  const start = hhmm(p.start_time), end = hhmm(p.end_time);
  return {
    id: p.id, examRecordId: p.exam, examId: exam?.code ?? "", examName: p.exam_name, term: exam?.term ?? "",
    academicYear: exam?.academicYear ?? "", examType: exam?.examType ?? "Final Term",
    subject: p.subject_name, subjectId: p.subject, className: p.class_level_name, classLevelId: p.class_level,
    date: p.exam_date ?? "", startTime: start, endTime: end, duration: Math.max(0, minutesBetween(start, end)),
    reportingTime: hhmm(p.reporting_time), room: p.room_name ?? "", roomId: p.room ?? null,
    seatCapacity: p.room ? rooms.get(p.room)?.capacity ?? null : null,
    invigilator: p.invigilator_name ?? "", invigilatorId: p.invigilator ?? null,
    assistantInvigilator: p.assistant_invigilator_name ?? "", assistantInvigilatorId: p.assistant_invigilator ?? null,
    fullMarks: num(p.full_marks), passMarks: num(p.pass_marks), theoryMarks: num(p.theory_marks),
    practicalMarks: num(p.practical_marks), internalMarks: num(p.internal_marks),
    status: exam?.status ?? "draft", marksEntered: p.marks_entered ?? 0, isLocked: exam?.isLocked ?? false,
    resultPublished: exam?.isPublished ?? false, instructions: p.instructions ?? "", notes: p.notes ?? "",
  };
}

export function mapBand(b: ApiBand): GradeBand {
  return {
    id: b.id, scaleId: b.scale, gradeName: b.grade, gradePoint: num(b.gpa),
    percentFrom: num(b.min_percent), percentUpto: num(b.max_percent),
    resultStatus: b.is_pass === false ? "Fail" : "Pass", comment: b.comment ?? "", colorLabel: b.color ?? "",
  };
}

export function mapScale(s: ApiScale): GradeScale {
  return {
    id: s.id, name: s.name,
    bands: s.bands.map(mapBand).sort((a, b) => b.percentFrom - a.percentFrom),
  };
}

// ── exams & papers ───────────────────────────────────────────────────────────

async function fetchSchedule() {
  const [exams, papers, rooms] = await Promise.all([
    getAll<ApiExam>("/exams/exams/").then((r) => r.map(mapExam)),
    getAll<ApiPaper>("/exams/exam-subjects/"),
    getAll<Schemas["ExamRoom"]>("/exams/rooms/"),
  ]);
  const byExam = new Map(exams.map((e) => [e.id, e]));
  const byRoom = new Map(rooms.map((r) => [r.id, r]));
  const schedule = papers.map((p) => mapPaper(p, byExam.get(p.exam), byRoom))
    .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999") || a.startTime.localeCompare(b.startTime));
  // Clashes only matter while an exam is still being planned (draft/scheduled).
  const planning = exams.filter((e) => e.status === "draft" || e.status === "scheduled");
  const clashes: ScheduleClash[] = (await Promise.all(planning.map((e) =>
    get<{ conflicts: { exam_subject: string; clash: { exam_subject: string; exam: string; subject: string; start_time: string; end_time: string; reason: string } }[] }>(
      "/exams/exam-subjects/conflicts/", { exam: e.id }),
  ))).flatMap((r) => r.conflicts.map((c) => ({
    paperId: c.exam_subject, otherPaperId: c.clash.exam_subject, exam: c.clash.exam, subject: c.clash.subject,
    time: `${hhmm(c.clash.start_time)}–${hhmm(c.clash.end_time)}`, reason: c.clash.reason,
  })));
  return { exams, schedule, clashes, rooms: rooms.map(mapRoom) };
}

export function mapRoom(r: Schemas["ExamRoom"]): ExamRoom {
  return {
    id: r.id, roomName: r.name, capacity: r.capacity ?? 0, building: r.building ?? "",
    floor: r.floor ?? "", facilities: r.facilities ?? "",
  };
}

export function useExamSchedule() {
  return useQuery({ queryKey: ["exams", "schedule"], queryFn: fetchSchedule, staleTime: 30_000 });
}

export function useDeletePaper() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => del(`/exams/exam-subjects/${id}/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["exams"] }),
  });
}

// ── grade scales ─────────────────────────────────────────────────────────────

export function useGradeScales() {
  return useQuery({
    queryKey: ["exams", "grade-scales"],
    queryFn: async () => (await getAll<ApiScale>("/exams/grade-scales/")).map(mapScale),
    staleTime: 5 * 60_000,
  });
}

/** Grade for a percentage on a scale (used to preview marks before saving). */
export function gradeFor(scale: GradeScale | undefined, pct: number): GradeBand | undefined {
  return scale?.bands.find((b) => pct >= b.percentFrom && pct <= b.percentUpto + 0.009);
}

// ── marks ────────────────────────────────────────────────────────────────────

interface ApiSheet {
  exam_subject: ApiPaper;
  locked: boolean;
  components: Record<string, number>;
  rows: {
    student: string; name: string; roll_number: string; admission_number: string; registration_number: string;
    section_name: string | null; mark: Schemas["Mark"] | null;
  }[];
}

export function useMarksSheet(paperId: string | undefined) {
  return useQuery({
    queryKey: ["exams", "marks", paperId],
    queryFn: async (): Promise<MarksSheet> => {
      const s = await get<ApiSheet>("/exams/marks/sheet/", { exam_subject: paperId });
      return {
        paper: mapPaper(s.exam_subject, undefined, new Map()),
        locked: s.locked,
        components: s.components,
        rows: s.rows.map((r): MarksRow => ({
          studentId: r.student, studentName: r.name, admissionNo: r.admission_number,
          registrationNo: r.registration_number, roll: r.roll_number ?? "", section: r.section_name ?? "",
          marksObtained: optNum(r.mark?.marks_obtained), theoryMarks: optNum(r.mark?.theory_marks),
          practicalMarks: optNum(r.mark?.practical_marks), internalMarks: optNum(r.mark?.internal_marks),
          remarks: r.mark?.remarks ?? "", isAbsent: !!r.mark?.is_absent,
        })),
      };
    },
    enabled: !!paperId,
  });
}

export function useSaveMarks() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { paperId: string; rows: MarksRow[]; components: string[] }) =>
      post<{ saved: number; created: number }>("/exams/marks/bulk/", {
        exam_subject: v.paperId,
        records: v.rows.map((r) => r.isAbsent
          ? { student: r.studentId, is_absent: true, remarks: r.remarks }
          : v.components.length
            ? {
              student: r.studentId, remarks: r.remarks,
              ...Object.fromEntries(v.components.map((c) => [`${c}_marks`, r[`${c}Marks` as "theoryMarks"]])),
            }
            : { student: r.studentId, marks_obtained: r.marksObtained, remarks: r.remarks }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["exams"] }),
  });
}
