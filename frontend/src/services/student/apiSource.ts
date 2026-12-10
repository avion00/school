/**
 * Student data source backed by the Django API. Reuses the existing mappers
 * and endpoints in api/students.ts. Where the backend has no data for a field
 * (e.g. attendance % per list row), the field is null and the UI shows "—".
 */
import { uploadFile } from "@/api/files";
import { del, get, post, type Schemas } from "@/api/http";
import { fetchPage, type ListParams } from "@/api/paged";
import {
  changeStudentStatus,
  exportStudentsCsv,
  fetchAcademicOptions,
  fileUrl,
  fromGender,
  mapStudent,
  saveStudent,
  toRoll,
  type ExamResult,
  type GuardianInput,
  type StudentDocumentRecord,
  type StudentPayload,
} from "@/api/students";
import type { Student, StudentStats as ApiStudentStats } from "@/api/types/students";
import { normalizeDate, normalizeGender, normalizePhone, matchClass } from "@/lib/studentImport";
import type {
  FeeRecord,
  Guardian,
  GuardianRelation,
  IdCardData,
  ImportResult,
  ResultRecord,
  StudentActivity,
  StudentInput,
  StudentListQuery,
  StudentOverview,
  StudentProfile,
  StudentResults,
  StudentRow,
  StudentSortKey,
} from "@/types/student";

import type { StudentDataSource } from "./source";
import { formatDate } from "@/lib/format";

type ApiStudent = Schemas["Student"];
type ApiStudentList = Schemas["StudentList"];

/** The API speaks rupees (possibly as strings); the app keeps integer paisa. */
const paisa = (rupees: number) => Math.round(Number(rupees) * 100);

interface Overview {
  student: ApiStudent;
  attendance: { total: number; by_status: Record<string, number>; present_pct: number | null };
  fees: { billed: number; paid: number; outstanding: number } | null;
  results: ExamResult[];
  history: { id: string; kind: string; effective_date: string; reason: string; to_status: string; to_class_level_name: string | null; created_at: string }[];
}

const ORDERING: Partial<Record<StudentSortKey, string>> = {
  name: "first_name,last_name",
  className: "class_level__order",
  roll: "roll_number",
  admissionDate: "created_at",
};

const RELATIONS: GuardianRelation[] = ["father", "mother", "guardian", "other"];

const splitName = (full: string) => {
  const [first, ...rest] = full.trim().split(/\s+/);
  return { firstName: first ?? "", lastName: rest.join(" ") };
};

function toRow(s: Student, extra: Partial<StudentRow> = {}): StudentRow {
  return {
    id: s.id, admissionNo: s.admissionNo, ...splitName(s.name), name: s.name, gender: s.gender, dateOfBirth: s.dateOfBirth,
    academicYearId: "", academicYear: "", classId: s.classId, className: s.className, sectionId: s.sectionId, section: s.section,
    roll: s.roll, guardianName: s.parentName, guardianPhone: "", phone: s.mobile, email: s.email, attendancePct: null,
    feeStatus: null, status: s.status, photoUrl: s.photoUrl, admissionDate: "", ...extra,
  };
}

function toProfile(s: ApiStudent): StudentProfile {
  const base = mapStudent(s);
  const guardians: Guardian[] = s.guardians.map((g) => ({
    relation: (RELATIONS.includes(g.relation as GuardianRelation) ? g.relation : "other") as GuardianRelation,
    name: g.full_name, phone: g.phone, email: g.email, occupation: g.occupation, isPrimary: !!g.is_primary,
  }));
  const primary = guardians.find((g) => g.isPrimary) ?? guardians[0];
  return {
    ...toRow(base, {
      firstName: s.first_name, lastName: s.last_name, academicYearId: s.academic_year, academicYear: s.academic_year_name,
      guardianPhone: primary?.phone ?? "", admissionDate: s.admission_date ?? "",
    }),
    bloodGroup: s.blood_group ?? "", religion: s.religion ?? "", nationality: s.nationality ?? "",
    currentAddress: s.address ?? "", permanentAddress: s.permanent_address ?? "", previousSchool: s.previous_school ?? "",
    guardians, emergencyContactName: s.emergency_contact_name ?? "", emergencyContactPhone: s.emergency_contact_phone ?? "",
    updatedAt: "", updatedBy: "",
  };
}

async function toPayload(input: StudentInput): Promise<{ payload: StudentPayload; guardians: GuardianInput[] }> {
  const photo = input.photo?.file ? await uploadFile(input.photo.file) : null;
  return {
    payload: {
      first_name: input.firstName, last_name: input.lastName, date_of_birth: input.dateOfBirth || null, gender: fromGender(input.gender),
      blood_group: input.bloodGroup, religion: input.religion, nationality: input.nationality, phone: input.phone, email: input.email,
      address: input.currentAddress, permanent_address: input.permanentAddress, academic_year: input.academicYearId,
      class_level: input.classId, section: input.sectionId || null, roll_number: input.roll === null ? "" : String(input.roll),
      admission_date: input.admissionDate || null, previous_school: input.previousSchool,
      emergency_contact_name: input.emergencyContactName, emergency_contact_phone: input.emergencyContactPhone,
      ...(photo ? { photo_id: photo.id } : {}),
    },
    guardians: input.guardians.map((g) => ({ relation: g.relation, full_name: g.name, phone: g.phone, email: g.email, occupation: g.occupation, is_primary: g.isPrimary })),
  };
}

async function uploadDocuments(id: string, docs: StudentInput["documents"]) {
  for (const d of docs) {
    if (!d.file) continue;
    const stored = await uploadFile(d.file);
    await post(`/students/${id}/documents/`, { kind: d.kind, file_id: stored.id });
  }
}

function listParams(q: StudentListQuery): ListParams {
  const tabStatus = q.tab === "active" ? "active" : q.tab === "inactive" ? "inactive" : undefined;
  const sort = q.sort && ORDERING[q.sort.key];
  return {
    search: q.search || undefined,
    class_level: q.classId,
    section: q.sectionId,
    gender: q.gender ? fromGender(q.gender) : undefined,
    status: q.status ?? tabStatus,
    ordering: q.tab === "new" ? "-created_at" : sort ? sort.split(",").map((f) => (q.sort!.dir === "desc" ? `-${f}` : f)).join(",") : undefined,
    page: q.page,
    page_size: q.pageSize,
  };
}

const overviewOf = (id: string) => get<Overview>(`/students/${id}/overview/`);

function mapResults(results: ExamResult[]): StudentResults {
  const terms: ResultRecord[] = results
    .filter((r) => r.percentage !== null)
    .reverse()
    .map((r) => ({
      examId: r.exam_id, term: r.exam, percentage: r.percentage ?? 0, gpa: r.gpa ?? 0, rank: r.rank,
      result: r.result === "pass" ? "pass" : "fail",
      subjects: r.subjects.map((s) => ({ subject: s.subject, fullMarks: s.full_marks, marks: s.marks_obtained ?? 0, grade: s.grade ?? "—" })),
    }));
  const latest = terms[terms.length - 1];
  const prev = terms[terms.length - 2];
  return {
    terms,
    latest: latest?.percentage ?? null,
    change: latest && prev ? Math.round((latest.percentage - prev.percentage) * 10) / 10 : null,
    rank: latest?.rank ?? null,
  };
}

async function genderCount(gender: "male" | "female") {
  return (await fetchPage<ApiStudentList, Student>("/students/", { gender, page_size: 1 }, mapStudent)).count;
}

export const apiSource: StudentDataSource = {
  getAcademicOptions: fetchAcademicOptions,

  async getOverview(scope, classId) {
    const status = scope === "all" ? undefined : scope === "active" ? "active" : "inactive";
    const today = new Date().toISOString().slice(0, 10);
    const [stats, recent, summary, classReport] = await Promise.all([
      get<ApiStudentStats>("/students/stats/"),
      fetchPage<ApiStudentList, ApiStudentList>("/students/", { status, class_level: classId, ordering: "-created_at", page_size: 4 }, (r) => r),
      get<{ attendance_today_pct: number | null; fee_collected_this_month: number | null; outstanding_dues: number | null; recent_activity: { action: string; object_type: string; created_at: string }[] | null }>("/dashboard/summary/").catch(() => null),
      get<{ rows: { class_level_name: string; rate: number | null }[] }>("/attendance/class-report/", { date_from: today, date_to: today }).catch(() => ({ rows: [] })),
    ]);
    const byClass = new Map<string, number[]>();
    classReport.rows.forEach((r) => r.rate !== null && byClass.set(r.class_level_name, [...(byClass.get(r.class_level_name) ?? []), r.rate]));
    const total = status ? (stats.by_status[status as keyof typeof stats.by_status] ?? 0) : stats.total;
    const overview: StudentOverview = {
      total, totalChangePct: null, totalTrend: [], newAdmissions: recent.count, newAdmissionsChangePct: null, newAdmissionsTrend: [],
      newStudents: recent.rows.map((s) => ({ id: s.id, name: s.full_name, photoUrl: fileUrl(s.photo) })),
      attendanceRate: summary?.attendance_today_pct ?? null, attendanceChangePct: null, topStudent: null,
      classStrength: stats.by_class
        .filter((c) => byClass.has(c.name ?? ""))
        .map((c) => ({ classId: c.class_level, className: c.name ?? "", pct: Math.round(byClass.get(c.name ?? "")!.reduce((a, b) => a + b, 0) / byClass.get(c.name ?? "")!.length) })),
      activity: (summary?.recent_activity ?? []).slice(0, 4).map((a, i): StudentActivity => ({
        id: `act-${i}`, kind: "profile", title: a.action.replace(/[._]/g, " "), detail: a.object_type, at: a.created_at,
      })),
      admissions: recent.rows.map((s) => ({ id: s.id, name: s.full_name, className: s.class_level_name, date: "", status: "admitted" })),
      fees: { collected: paisa(summary?.fee_collected_this_month ?? 0), pending: paisa(summary?.outstanding_dues ?? 0), overdue: 0 },
    };
    return overview;
  },

  async getStats() {
    const [stats, boys, girls] = await Promise.all([get<ApiStudentStats>("/students/stats/"), genderCount("male"), genderCount("female")]);
    const active = stats.by_status.active ?? 0;
    return { total: stats.total, totalChangePct: null, boys, girls, newThisMonth: null, newChangePct: null, inactive: stats.total - active, inactiveChangePct: null };
  },

  async getStudents(q) {
    if (q.ids?.length) {
      const rows = await Promise.all(q.ids.map((id) => get<ApiStudent>(`/students/${id}/`).then(toProfile).catch(() => null)));
      const found = rows.filter((r): r is StudentProfile => !!r);
      return { rows: found, total: found.length, counts: { all: found.length, active: null, inactive: null, new: null } };
    }
    const [pageData, stats] = await Promise.all([
      fetchPage<ApiStudentList, StudentRow>("/students/", listParams(q), (r) => toRow(mapStudent(r), { academicYearId: r.academic_year, academicYear: r.academic_year_name })),
      get<ApiStudentStats>("/students/stats/").catch(() => null),
    ]);
    const active = stats?.by_status.active ?? null;
    return {
      rows: pageData.rows,
      total: pageData.count,
      counts: { all: stats?.total ?? null, active, inactive: stats && active !== null ? stats.total - active : null, new: null },
    };
  },

  getStudent: (id) => get<ApiStudent>(`/students/${id}/`).then(toProfile),

  async createStudent(input) {
    const { payload, guardians } = await toPayload(input);
    const saved = await saveStudent(undefined, payload, guardians);
    await uploadDocuments(saved.id, input.documents);
    return toProfile(saved);
  },

  async updateStudent(id, input) {
    const { payload, guardians } = await toPayload(input);
    const saved = await saveStudent(id, payload, guardians);
    await uploadDocuments(id, input.documents);
    return toProfile(saved);
  },

  deleteStudent: (id) => del(`/students/${id}/`).then(() => undefined),
  deactivateStudent: (id, reason) => changeStudentStatus(id, "inactive", reason).then(() => undefined),

  async getAttendance(id) {
    const [ov, report] = await Promise.all([
      overviewOf(id),
      get<{ months: { month: string; present: number; absent: number }[] }>("/attendance/student-report/", { student: id }).catch(() => ({ months: [] })),
    ]);
    return {
      percent: ov.attendance.present_pct ?? 0,
      months: report.months.map((m) => ({
        month: m.month, label: formatDate(`${m.month}-01`, { style: "month" }),
        present: m.present, absent: m.absent, leave: 0,
        percent: m.present + m.absent ? Math.round((m.present / (m.present + m.absent)) * 1000) / 10 : null,
      })),
      records: [],
    };
  },

  getResults: (id) => overviewOf(id).then((ov) => mapResults(ov.results)),

  async getFees(id) {
    const [ov, ledger] = await Promise.all([
      overviewOf(id),
      get<{ entries: { date: string; type: string; reference: string; description: string; credit: number; debit?: number }[] }>("/fees/ledger/", { student: id }).catch(() => ({ entries: [] })),
    ]);
    if (!ov.fees) return null;
    return {
      billed: paisa(ov.fees.billed), paid: paisa(ov.fees.paid), due: paisa(ov.fees.outstanding), nextDueDate: null,
      ledger: ledger.entries.map((e, i): FeeRecord => ({
        id: `${e.reference}-${i}`, date: e.date, description: e.description, type: e.type === "payment" ? "payment" : "invoice",
        amount: paisa(e.type === "payment" ? e.credit : e.debit ?? 0), receiptNo: e.type === "payment" ? e.reference : undefined,
      })),
    };
  },

  async getDocuments(id) {
    const docs = await get<StudentDocumentRecord[]>(`/students/${id}/documents/`);
    return docs.map((d) => ({ id: d.id, kind: d.kind_label, fileName: d.file.original_name, size: d.file.size, uploadedAt: d.created_at, verified: !!d.verified_at, url: fileUrl(d.file) }));
  },

  async getActivity(id) {
    const ov = await overviewOf(id);
    return ov.history.map((h): StudentActivity => ({
      id: h.id,
      kind: h.kind === "promotion" ? "promotion" : "status",
      title: h.kind === "promotion" ? `Promoted to ${h.to_class_level_name ?? "new class"}` : `Status changed to ${h.to_status}`,
      detail: h.reason,
      at: h.created_at,
    }));
  },

  // The backend assigns admission numbers on save.
  getNextAdmissionNo: async () => "",

  async importStudents(rows, target, onProgress): Promise<ImportResult> {
    const options = await fetchAcademicOptions();
    const classNames = options.classes.map((c) => c.name);
    const result: ImportResult = { imported: 0, skipped: 0, failed: [] };
    for (const [i, row] of rows.entries()) {
      const v = row.values;
      const cls = v.className ? options.classes.find((c) => c.name === matchClass(v.className, classNames)) : null;
      const classId = cls?.id ?? target.classId;
      const section = options.sections.find((s) => s.classId === classId && (v.section ? s.name.toLowerCase() === v.section.toLowerCase() : s.id === target.sectionId));
      const { firstName, lastName } = splitName(v.name);
      const phone = normalizePhone(v.phone) ?? v.phone;
      try {
        await apiSource.createStudent({
          firstName, lastName, dateOfBirth: normalizeDate(v.dateOfBirth) ?? "", gender: normalizeGender(v.gender) ?? "Other",
          bloodGroup: v.bloodGroup, religion: "", nationality: "Nepali", phone, email: v.email, currentAddress: v.address,
          permanentAddress: v.address, photo: null, academicYearId: target.yearId, classId, sectionId: section?.id ?? "", roll: null,
          admissionDate: new Date().toISOString().slice(0, 10), previousSchool: "",
          guardians: [{ relation: "guardian", name: v.guardianName, phone, email: "", occupation: "", isPrimary: true }],
          emergencyContactName: v.guardianName, emergencyContactPhone: phone, documents: [],
        });
        result.imported++;
      } catch (e) {
        result.failed.push({ rowNo: row.rowNo, message: e instanceof Error ? e.message : "Could not save" });
      }
      onProgress(i + 1);
    }
    return result;
  },

  async getPromotionCandidates(scope) {
    const list = await fetchPage<ApiStudentList, ApiStudentList>(
      "/students/",
      { academic_year: scope.yearId, class_level: scope.classId, section: scope.sectionId || undefined, status: "active", ordering: "roll_number", page_size: 500 },
      (r) => r,
    );
    // Final results and attendance need one request per student; left empty here, so no default is suggested.
    return list.rows.map((s) => ({ id: s.id, name: s.full_name, roll: toRoll(s.roll_number), photoUrl: fileUrl(s.photo), finalPct: null, result: null, attendancePct: null }));
  },

  async promoteStudents({ from, to, actions }) {
    const ids = (a: string) => Object.entries(actions).filter(([, x]) => x === a).map(([id]) => id);
    const promote = ids("promote");
    const retain = ids("retain");
    const leave = ids("leave");
    if (promote.length) {
      await post("/students/promote/", { students: promote, to_academic_year: to.yearId, to_class_level: to.classId, to_section: to.sectionId || null, reason: "Annual promotion" });
    }
    if (retain.length) {
      await post("/students/promote/", { students: retain, to_academic_year: to.yearId, to_class_level: from.classId, to_section: from.sectionId || null, reason: "Retained (repeat year)" });
    }
    for (const id of leave) await changeStudentStatus(id, "left", "Left after promotion review");
    return { promoted: promote.length, retained: retain.length, left: leave.length };
  },

  async getIdCardData(ids) {
    const profiles = await Promise.all(ids.map((id) => get<ApiStudent>(`/students/${id}/`).then(toProfile)));
    return profiles.map((s): IdCardData => ({
      id: s.id, name: s.name, className: s.className, section: s.section, roll: s.roll, admissionNo: s.admissionNo,
      dateOfBirth: s.dateOfBirth, bloodGroup: s.bloodGroup, phone: s.phone, emergencyPhone: s.emergencyContactPhone,
      address: s.currentAddress, photoUrl: s.photoUrl,
    }));
  },

  exportStudents: (q) => {
    const params = Object.fromEntries(
      Object.entries(listParams({ ...q, page: 1, pageSize: 1 })).filter(([k, v]) => v !== undefined && k !== "page" && k !== "page_size"),
    ) as Record<string, string>;
    return exportStudentsCsv(params);
  },
};

